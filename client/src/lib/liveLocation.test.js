import { afterEach, beforeEach, expect, test, vi } from 'vitest'

let live
let gps
let permission

function fix(lat, lng, extra = {}) {
  gps.success({
    coords: { latitude: lat, longitude: lng, accuracy: 12, heading: null, speed: 0, ...extra },
  })
}
const turn = ({ type, ...props }) => window.dispatchEvent(Object.assign(new Event(type), props))
const settle = () => new Promise((r) => setTimeout(r))

beforeEach(async () => {
  vi.resetModules()
  gps = { watching: 0, cleared: 0 }
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      watchPosition(success, failure) {
        gps.watching++
        Object.assign(gps, { success, failure })
        return 7
      },
      clearWatch: () => gps.cleared++,
    },
  })
  permission = { state: 'granted', addEventListener: vi.fn() }
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: async () => permission },
  })
  live = await import('./liveLocation.js')
})
afterEach(() => {
  vi.useRealTimers()
  delete window.DeviceOrientationEvent
})

test('follows you once a map is open and location is already allowed', async () => {
  const seen = vi.fn()
  live.subscribe(seen)
  await settle()
  fix(22.3, 114.17)
  expect(live.read().coords).toEqual({ lat: 22.3, lng: 114.17, accuracy: 12 })
  fix(22.31, 114.18)
  expect(live.read().coords.lat).toBe(22.31)
  expect(seen).toHaveBeenCalledTimes(2)
  expect(gps.watching).toBe(1)
})

test('does not ask for location by itself, only when you tap', async () => {
  permission.state = 'prompt'
  live.subscribe(() => {})
  await settle()
  expect(gps.watching).toBe(0)
  live.start()
  expect(gps.watching).toBe(1)
})

test('starts once a page has been given your location', async () => {
  permission.state = 'prompt'
  live.subscribe(() => {})
  await settle()
  live.allow()
  expect(gps.watching).toBe(1)
})

test('stops the GPS a little after the last map closes', async () => {
  vi.useFakeTimers()
  const leave = live.subscribe(() => {})
  await vi.runAllTimersAsync()
  leave()
  const again = live.subscribe(() => {})
  await vi.runAllTimersAsync()
  expect(gps.cleared).toBe(0)
  again()
  await vi.advanceTimersByTimeAsync(10000)
  expect(gps.cleared).toBe(1)
})

test('reads the compass on iPhones and on Android', async () => {
  live.subscribe(() => {})
  await settle()
  turn({ type: 'deviceorientation', webkitCompassHeading: 80 })
  expect(live.read().heading).toBe(80)
  // Android counts alpha anticlockwise from north.
  turn({ type: 'deviceorientationabsolute', absolute: true, alpha: 90 })
  expect(live.read().heading).toBe(270)
})

test('reads the way you face when the phone is held up', async () => {
  live.subscribe(() => {})
  await settle()
  // Held upright facing east, Android can report alpha 300 with gamma -30 instead of alpha 270.
  turn({ type: 'deviceorientationabsolute', absolute: true, alpha: 300, beta: 90, gamma: -30 })
  expect(live.read().heading).toBeCloseTo(90)
  turn({ type: 'deviceorientationabsolute', absolute: true, alpha: 270, beta: 45, gamma: 0 })
  expect(live.read().heading).toBeCloseTo(90)
})

test('ignores a compass that is not tied to north', async () => {
  live.subscribe(() => {})
  await settle()
  turn({ type: 'deviceorientation', absolute: false, alpha: 90 })
  expect(live.read().heading).toBeNull()
})

test('uses the direction of travel when there is no compass', async () => {
  live.subscribe(() => {})
  await settle()
  fix(22.3, 114.17, { heading: 45, speed: 1.4 })
  expect(live.read().heading).toBe(45)
  // Once you stop, the old direction of travel says nothing about where you face.
  fix(22.3, 114.17, { heading: 90, speed: 0 })
  expect(live.read().heading).toBeNull()
})

test('keeps the compass when you stop moving', async () => {
  live.subscribe(() => {})
  await settle()
  turn({ type: 'deviceorientation', webkitCompassHeading: 80 })
  fix(22.3, 114.17, { heading: 90, speed: 0 })
  expect(live.read().heading).toBe(80)
})

test('asks an iPhone for the compass when you tap', async () => {
  const requestPermission = vi.fn(async () => 'granted')
  window.DeviceOrientationEvent = { requestPermission }
  permission.state = 'prompt'
  live.start()
  expect(requestPermission).toHaveBeenCalled()
})

test('asks an iPhone for the compass on the first tap on a map when location started by itself', async () => {
  const requestPermission = vi.fn(async () => 'granted')
  window.DeviceOrientationEvent = { requestPermission }
  live.subscribe(() => {})
  await settle()
  // A tap on a list next to the map says nothing about wanting the compass.
  document.body.dispatchEvent(new Event('touchend', { bubbles: true }))
  expect(requestPermission).not.toHaveBeenCalled()
  const map = document.createElement('div')
  map.className = 'map'
  map.append(document.createElement('canvas'))
  document.body.append(map)
  map.firstChild.dispatchEvent(new Event('touchend', { bubbles: true }))
  map.firstChild.dispatchEvent(new Event('click', { bubbles: true }))
  expect(requestPermission).toHaveBeenCalledTimes(1)
  map.remove()
})

test('says when location is turned off', async () => {
  live.subscribe(() => {})
  await settle()
  gps.failure({ code: 1 })
  expect(live.read().error).toBe('denied')
  expect(gps.cleared).toBe(1)
})
