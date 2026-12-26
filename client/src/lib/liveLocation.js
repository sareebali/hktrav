// One GPS watch shared by every map, so moving between pages neither asks again nor restarts it.
const LINGER = 5000
const COMPASS_FRESH = 2000
const MOVING = 0.5

let state = { coords: null, heading: null, error: null }
const listeners = new Set()
let watch = null
let allowed = false
let compassAt = 0
let linger

function publish(next) {
  state = { ...state, ...next }
  for (const listener of listeners) listener(state)
}

const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0

function onTurn(event) {
  let heading
  if (event.webkitCompassHeading != null) heading = event.webkitCompassHeading
  // Android counts alpha anticlockwise from north, and only absolute readings know where north is.
  else if (event.absolute && event.alpha != null) heading = 360 - event.alpha
  else return
  compassAt = Date.now()
  publish({ heading: (heading + screenAngle()) % 360 })
}

function onFix({ coords }) {
  const next = {
    coords: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy },
    error: null,
  }
  // Without a compass, the direction of travel is the best guess, but only while moving.
  const moving = coords.speed > MOVING && Number.isFinite(coords.heading)
  if (moving && Date.now() - compassAt > COMPASS_FRESH) next.heading = coords.heading
  publish(next)
}

function onError({ code }) {
  if (code !== 1) return
  stop()
  publish({ error: 'denied' })
}

function watchNow() {
  if (watch !== null || !listeners.size) return
  if (!navigator.geolocation?.watchPosition) {
    publish({ error: 'unsupported' })
    return
  }
  watch = navigator.geolocation.watchPosition(onFix, onError, {
    enableHighAccuracy: true,
    maximumAge: 5000,
  })
  window.addEventListener('deviceorientationabsolute', onTurn)
  window.addEventListener('deviceorientation', onTurn)
}

function stop() {
  if (watch === null) return
  navigator.geolocation.clearWatch(watch)
  watch = null
  window.removeEventListener('deviceorientationabsolute', onTurn)
  window.removeEventListener('deviceorientation', onTurn)
}

// Watching only starts by itself when location is already allowed, so opening a map never prompts.
async function checkPermission() {
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    const read = () => status.state === 'granted' && allow()
    status.addEventListener('change', read)
    read()
  } catch {
    // Without the Permissions API, a page being given a location or a tap starts it instead.
  }
}

export function allow() {
  allowed = true
  watchNow()
}

// Runs from a tap: iPhones only hand over the compass from inside one.
export function start() {
  window.DeviceOrientationEvent?.requestPermission?.().catch(() => {})
  if (state.error === 'denied') publish({ error: null })
  allow()
}

export function subscribe(listener) {
  clearTimeout(linger)
  listeners.add(listener)
  if (allowed) watchNow()
  else checkPermission()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) linger = setTimeout(stop, LINGER)
  }
}

export const read = () => state
