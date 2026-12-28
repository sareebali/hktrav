// One GPS watch shared by every map, so moving between pages neither asks again nor restarts it.
const LINGER = 5000
const COMPASS_FRESH = 2000
const MOVING = 0.5

let state = { coords: null, heading: null, error: null }
const listeners = new Set()
let watch = null
let allowed = false
let compassAt = 0
let fromCourse = false
let askedCompass = false
let linger

function publish(next) {
  state = { ...state, ...next }
  for (const listener of listeners) listener(state)
}

const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0

const rad = Math.PI / 180

// Where the phone points, flat or held up: the top edge and the back together, laid flat on the
// ground. alpha alone is only right while the phone lies flat, and drifts once it is tilted.
function facing({ alpha, beta = 0, gamma = 0 }) {
  const [sa, ca] = [Math.sin(alpha * rad), Math.cos(alpha * rad)]
  const [sb, cb] = [Math.sin(beta * rad), Math.cos(beta * rad)]
  const [sg, cg] = [Math.sin(gamma * rad), Math.cos(gamma * rad)]
  const east = -cb * sa - cg * sa * sb - ca * sg
  const north = cb * ca + cg * ca * sb - sa * sg
  return Math.atan2(east, north) / rad
}

function onTurn(event) {
  let heading
  if (event.webkitCompassHeading != null) heading = event.webkitCompassHeading
  // Only absolute readings know where north is.
  else if (event.absolute && event.alpha != null) heading = facing(event)
  else return
  compassAt = Date.now()
  fromCourse = false
  publish({ heading: (((heading + screenAngle()) % 360) + 360) % 360 })
}

// iPhones only hand over the compass from inside a tap, so when watching starts by itself the
// first tap on a map asks, where your location is in front of you.
function askCompass(event) {
  if (askedCompass || (event && !event.target.closest?.('.map'))) return
  askedCompass = true
  document.removeEventListener('touchend', askCompass, true)
  document.removeEventListener('click', askCompass, true)
  window.DeviceOrientationEvent?.requestPermission?.().catch(() => {})
}

function onFix({ coords }) {
  const next = {
    coords: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy },
    error: null,
  }
  // Without a compass, the direction of travel is the best guess, but only while moving.
  const moving = coords.speed > MOVING && Number.isFinite(coords.heading)
  if (moving && Date.now() - compassAt > COMPASS_FRESH) {
    next.heading = coords.heading
    fromCourse = true
  } else if (!moving && fromCourse) {
    next.heading = null
    fromCourse = false
  }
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
  if (!askedCompass && window.DeviceOrientationEvent?.requestPermission) {
    document.addEventListener('touchend', askCompass, true)
    document.addEventListener('click', askCompass, true)
  }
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

export function start() {
  askCompass()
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
