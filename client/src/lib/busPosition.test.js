import { expect, test } from 'vitest'
import { estimateBuses, stopIndexes } from './busPosition.js'

// A straight road north, one point every 100 m.
const north = (m) => 22.3 + m / 111320
const road = Array.from({ length: 31 }, (_, i) => [north(i * 100), 114.17])
const stop = (seq, m) => ({ seq, lat: north(m), lng: 114.17 })
const stops = [stop(1, 0), stop(2, 1000), stop(3, 3000)]
const now = Date.parse('2026-12-27T10:00:00+08:00')
const inMinutes = (n, extra = {}) => ({ eta: new Date(now + n * 60000).toISOString(), ...extra })
const metresNorth = (bus) => Math.round((bus.lat - 22.3) * 111320)

test('places each stop on the road in order, even on a loop back to the start', () => {
  const loop = [...road, ...road.slice(0, -1).reverse()]
  const there = [stop(1, 0), stop(2, 3000), stop(3, 100)]
  expect(stopIndexes(loop, there)).toEqual([0, 30, 59])
})

test('puts the next two tracked buses back along the road by how far off they are', () => {
  const buses = estimateBuses({
    path: road,
    stops,
    seq: 3,
    now,
    etas: [inMinutes(2), inMinutes(5), inMinutes(9)],
  })
  expect(buses.map((b) => b.key)).toEqual(['bus-0', 'bus-1'])
  // City buses average about 300 m a minute, stops included.
  expect(metresNorth(buses[0])).toBe(2400)
  expect(metresNorth(buses[1])).toBe(1500)
  expect(buses[0].bearing).toBeCloseTo(0)
  expect(buses[0].waiting).toBe(false)
})

test('a bus not yet on its way waits at the start of the route', () => {
  const [bus] = estimateBuses({ path: road, stops, seq: 2, now, etas: [inMinutes(20)] })
  expect(metresNorth(bus)).toBe(0)
  expect(bus.waiting).toBe(true)
})

test('a bus due now sits at the stop', () => {
  const [bus] = estimateBuses({ path: road, stops, seq: 2, now, etas: [inMinutes(-1)] })
  expect(metresNorth(bus)).toBe(1000)
})

test('leaves out times from the timetable, which are not a tracked bus', () => {
  const etas = [inMinutes(3, { scheduled: true }), { eta: null, remark: 'Last bus left' }]
  expect(estimateBuses({ path: road, stops, seq: 3, now, etas })).toEqual([])
})

test('faces the way the road runs', () => {
  const east = Array.from({ length: 11 }, (_, i) => [22.3, 114.17 + i * 0.001])
  const there = [
    { seq: 1, lat: 22.3, lng: 114.17 },
    { seq: 2, lat: 22.3, lng: 114.18 },
  ]
  const [bus] = estimateBuses({ path: east, stops: there, seq: 2, now, etas: [inMinutes(1)] })
  expect(bus.bearing).toBeCloseTo(90)
})
