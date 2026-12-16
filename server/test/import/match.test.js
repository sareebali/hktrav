import { expect, test } from 'vitest'
import { alignStops, faresByOrigin, matchVariants, parseFareId, parseTripId } from '../../src/import/match.js'
import { haversine } from '../../src/lib/geo.js'

const A = { lat: 22.3, lng: 114.17 }
const north = (metres) => ({ lat: A.lat + metres / 111320, lng: A.lng })
const line = (...metres) => metres.map((m, i) => ({ ...north(m), seq: i + 1 }))
const gtfs = (routeId, stops, agency = 'KMB', shortName = '1A') => ({
  routeId,
  shortName,
  dir: 1,
  agency,
  stops,
})
const stops = line(0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500)
const op = { key: 'KMB|1A|O|1', route: '1A', stops }

test('parses a fare id', () => {
  expect(parseFareId('1001-2-1-3')).toEqual({ routeId: '1001', dir: 2, originSeq: 1, destSeq: 3 })
})

test('measures distance in metres', () => {
  const d = haversine(22.345415, 114.19264, 22.34535, 114.19244)
  expect(d).toBeGreaterThan(15)
  expect(d).toBeLessThan(30)
})

test('aligns stops by location, skipping extras and leaving gaps', () => {
  expect(alignStops(line(0, 1000, 5000), line(20, 500, 1020))).toEqual([0, 2, null])
})

test('never aligns backwards', () => {
  expect(alignStops(line(1000, 0), line(0, 1000))).toEqual([1, null])
})

test('picks the candidate that covers the most stops', () => {
  const match = matchVariants([op], [gtfs('1', stops.slice(0, 9)), gtfs('2', stops)])
  expect(match.get(op.key)).toBe('2|1')
})

test('breaks a tie with the closer end points', () => {
  const longer = line(-600, 0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500)
  const match = matchVariants([op], [gtfs('1', longer), gtfs('2', stops)])
  expect(match.get(op.key)).toBe('2|1')
})

test('omits a variant with under 90% of its stops found', () => {
  expect(matchVariants([op], [gtfs('1', stops.slice(0, 8))]).size).toBe(0)
  expect(matchVariants([op], [gtfs('1', stops.slice(0, 9))]).size).toBe(1)
})

test('needs the same route number', () => {
  expect(matchVariants([op], [gtfs('1', stops, 'KMB', '1B')]).size).toBe(0)
})

test('never matches another operator, but does match joint and LWB agencies', () => {
  expect(matchVariants([op], [gtfs('1', stops, 'CTB')]).size).toBe(0)
  expect(matchVariants([op], [gtfs('1', stops, 'LWB')]).size).toBe(1)
  const ctb = { ...op, key: 'CTB|1A|O|1' }
  expect(matchVariants([ctb], [gtfs('1', stops, 'KMB+CTB')]).size).toBe(1)
})

test('keeps the highest fare per boarding section', () => {
  const fares = faresByOrigin([
    { fare_id: '1001-1-1-2', price: '6.7' },
    { fare_id: '1001-1-1-3', price: '6.7' },
    { fare_id: '1001-1-2-3', price: '5.1' },
  ])
  expect(Object.fromEntries(fares.get('1001|1'))).toEqual({ 1: 6.7, 2: 5.1 })
})

test('reads the parts of a trip id', () => {
  expect(parseTripId('1001-1-287-0535')).toEqual({
    routeId: '1001',
    dir: 1,
    serviceId: '287',
    hhmm: '05:35',
  })
})
