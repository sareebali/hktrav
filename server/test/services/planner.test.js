import { expect, test } from 'vitest'
import { buildPlanner } from '../../src/services/planner.js'

const north = (metres) => 22.3 + metres / 111320
const at = (metres) => ({ lat: north(metres), lng: 114.17 })
const places = { s1: 0, s2: 2000, s3: 4000, s3b: 4060, s4: 8000, s5: 6000 }

const variants = []
const rows = []
function line(co, route, stops, fare = 5) {
  const key = { co, route, bound: 'O', serviceType: 1 }
  variants.push({ ...key, destination: stops.at(-1), operator: co })
  stops.forEach((id, i) => {
    const last = i === stops.length - 1
    rows.push({ ...key, seq: i + 1, stopId: id, name: id, ...at(places[id]), fare: last ? null : fare })
  })
}

line('KMB', 'X', ['s1', 's2', 's3'], 6)
line('CTB', 'Y', ['s3', 's4'])
line('KMB', 'Z', ['s4', 's1'], null)
line('CTB', 'W', ['s3b', 's5'], 4)
const planner = buildPlanner(rows, variants)

const plan = (from, to, options) =>
  planner.plan({ from: at(places[from]), to: at(places[to]), ...options })
const chain = (j) => j.legs.map((l) => l.route)

test('finds a direct bus', () => {
  const [journey] = plan('s1', 's3')
  expect(chain(journey)).toEqual(['X'])
  expect(journey).toMatchObject({ stopCount: 2, fare: 6 })
  expect(journey.legs[0]).toMatchObject({
    board: { stopId: 's1', seq: 1 },
    alight: { stopId: 's3', seq: 3 },
    destination: 's3',
    path: [0, 2000, 4000].map((m) => [north(m), 114.17]),
  })
})

test('changes buses where no direct one runs', () => {
  const [journey] = plan('s1', 's4')
  expect(chain(journey)).toEqual(['X', 'Y'])
  expect(journey).toMatchObject({ stopCount: 3, fare: 11 })
  expect(journey.legs[1].board.stopId).toBe('s3')
})

test('allows a short walk between the two buses', () => {
  const [journey] = plan('s1', 's5')
  expect(chain(journey)).toEqual(['X', 'W'])
  expect(journey.legs[1].board.stopId).toBe('s3b')
  expect(journey.walkMetres).toBeGreaterThanOrEqual(55)
})

test('never rides a route backwards', () => {
  for (const journey of plan('s3', 's1')) expect(chain(journey)).not.toContain('X')
})

test('returns nothing when no stop is within walking distance', () => {
  expect(planner.plan({ from: at(-5000), to: at(places.s3) })).toEqual([])
})

test('sorts by fare with unknown fares last, or by stops', () => {
  line('KMB', 'DEAR', ['s1', 's4'], 20)
  line('KMB', 'UNKNOWN', ['s1', 's4'], null)
  const wider = buildPlanner(rows, variants)
  const search = (sort) => wider.plan({ from: at(places.s1), to: at(places.s4), sort })
  expect(search('fare').map(chain)).toEqual([['X', 'Y'], ['DEAR'], ['UNKNOWN']])
  expect(search('stops').map((j) => j.stopCount)).toEqual([1, 1, 3])
})

const hk = (text) => Date.parse(`${text}+08:00`)
const window = (route, day, start, end, co = 'KMB') => ({
  co,
  route,
  bound: 'O',
  serviceType: 1,
  day,
  start,
  end,
})
const timed = (times, when, to = 's3') =>
  buildPlanner(rows, variants, times)
    .plan({ from: at(places.s1), to: at(places[to]), now: hk(when) })
    .map(chain)

// 2026-12-17 is a Thursday.
test('offers a route only while its timetable is running', () => {
  const times = [window('X', 'WD', '07:00', '09:00')]
  expect(timed(times, '2026-12-17T08:00')).toContainEqual(['X'])
  expect(timed(times, '2026-12-17T06:30')).toContainEqual(['X'])
  expect(timed(times, '2026-12-17T01:00')).toEqual([])
  expect(timed(times, '2026-12-17T11:00')).toEqual([])
  expect(timed(times, '2026-12-19T08:00')).toEqual([])
})

test('counts departures after midnight from the day before', () => {
  const times = [window('X', 'WD', '23:00', '25:00')]
  expect(timed(times, '2026-12-18T00:30')).toContainEqual(['X'])
})

test('drops a change onto a bus that has finished for the night', () => {
  const times = [window('Y', 'WD', '07:00', '09:00', 'CTB')]
  expect(timed(times, '2026-12-17T08:00', 's4')).toContainEqual(['X', 'Y'])
  expect(timed(times, '2026-12-17T12:00', 's4')).not.toContainEqual(['X', 'Y'])
})
