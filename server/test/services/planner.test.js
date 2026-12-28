import { expect, test } from 'vitest'
import { buildPlanner } from '../../src/services/planner.js'

const north = (metres) => 22.3 + metres / 111320
const at = (metres) => ({ lat: north(metres), lng: 114.17 })
const places = {
  s1: 0,
  s1b: -150,
  s2: 2000,
  s3: 4000,
  s3b: 4060,
  s4: 8000,
  s5: 6000,
  far: 14000,
  way: 40000,
}

const variants = []
const rows = []
function line(co, route, stops, fare = 5, into = { rows, variants }) {
  const { rows, variants } = into
  const key = { co, route, bound: 'O', serviceType: 1 }
  variants.push({ ...key, destination: stops.at(-1), operator: co })
  stops.forEach((id, i) => {
    const last = i === stops.length - 1
    rows.push({
      ...key,
      seq: i + 1,
      stopId: id,
      name: id,
      ...at(places[id]),
      fare: last ? null : fare,
    })
  })
}

line('KMB', 'X', ['s1', 's2', 's3'], 6)
line('CTB', 'Y', ['s3', 's4'])
line('KMB', 'Z', ['s4', 's1'], null)
line('CTB', 'W', ['s3b', 's5'], 4)
const planner = buildPlanner(rows, variants)

const plan = (from, to, options) =>
  planner.plan({ from: at(places[from]), to: at(places[to]), ...options }).journeys
// A planner with extra lines, leaving the shared network alone.
function wider(...extra) {
  const into = { rows: [...rows], variants: [...variants] }
  for (const [co, route, stops, fare = 5] of extra) line(co, route, stops, fare, into)
  return buildPlanner(into.rows, into.variants)
}
const between = (p, from, to) => p.plan({ from: at(places[from]), to: at(places[to]) }).journeys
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
  expect(planner.plan({ from: at(-5000), to: at(places.s3) })).toEqual({
    walkOnly: null,
    journeys: [],
  })
})

test('offers two buses alongside a slower direct one, fastest first', () => {
  const journeys = between(wider(['KMB', 'DEAR', ['s1', 's4'], 20]), 's1', 's4')
  expect(journeys.map(chain)).toEqual([['DEAR'], ['X', 'Y']])
  expect(journeys[0].minutes).toBeLessThan(journeys[1].minutes)
})

test('drops two buses that take over 20 minutes longer than a direct one', () => {
  const detour = [
    ['KMB', 'U', ['s1', 'far']],
    ['KMB', 'V', ['far', 's4']],
  ]
  expect(between(wider(...detour), 's1', 's4').map(chain)).toContainEqual(['U', 'V'])
  const withDirect = wider(...detour, ['KMB', 'DEAR', ['s1', 's4']])
  expect(between(withDirect, 's1', 's4').map(chain)).not.toContainEqual(['U', 'V'])
})

test('keeps at most 8 journeys and one per chain of routes', () => {
  const many = Array.from({ length: 10 }, (_, i) => ['KMB', `R${i}`, ['s1', 's2', 's3']])
  const journeys = between(wider(...many, ['CTB', 'X', ['s1', 's3']]), 's1', 's3')
  expect(journeys).toHaveLength(8)
  expect(journeys.filter((j) => chain(j).join() === 'X')).toHaveLength(1)
})

test('keeps at most two journeys that share their main ride, so others still show', () => {
  const feeders = Array.from({ length: 6 }, (_, i) => ['KMB', `F${i}`, ['s1', 's2']])
  const journeys = between(wider(...feeders, ['KMB', 'M', ['s2', 's4']]), 's1', 's4')
  const main = (j) => j.legs.reduce((a, b) => (b.minutes > a.minutes ? b : a)).route
  expect(journeys.filter((j) => main(j) === 'M')).toHaveLength(2)
  expect(journeys.map(chain)).toContainEqual(['X', 'Y'])
})

test('keeps at most two journeys that share their first bus too', () => {
  const onward = Array.from({ length: 4 }, (_, i) => ['KMB', `G${i}`, ['s2', 's4']])
  const journeys = between(wider(['KMB', 'H', ['s1', 's2']], ...onward), 's1', 's4')
  expect(journeys.filter((j) => j.legs[0].route === 'H')).toHaveLength(2)
})

test('walks to, between and from the buses', () => {
  const [journey] = plan('s1', 's5')
  expect(journey.steps.map((s) => s.type)).toEqual(['walk', 'bus', 'walk', 'bus', 'walk'])
  const change = journey.steps[2]
  expect(change).toMatchObject({ from: { name: 's3' }, to: { name: 's3b' }, minutes: 1 })
  expect(change.path).toEqual([
    [north(4000), 114.17],
    [north(4060), 114.17],
  ])
  expect(journey.steps[1].leg).toBe(journey.legs[0])
  expect(plan('s1', 's3')[0].steps.map((s) => s.type)).toEqual(['walk', 'bus', 'walk'])
})

test('times a walk at 80 m a minute with a third more for corners', () => {
  const [journey] = planner.plan({ from: at(-300), to: at(places.s3) }).journeys
  expect(journey.steps[0]).toMatchObject({ from: { name: null }, minutes: 5 })
  expect(Math.round(journey.steps[0].metres)).toBe(300)
})

test('adds up walks, rides and 5 minutes for each change', () => {
  for (const journey of plan('s1', 's5')) {
    const steps = journey.steps.reduce((sum, s) => sum + (s.minutes ?? s.leg.minutes), 0)
    expect(journey.minutes).toBe(steps + 5 * (journey.legs.length - 1))
  }
})

test('says to walk when the two ends are close', () => {
  const near = planner.plan({ from: at(0), to: at(250) })
  expect(near.journeys).toEqual([])
  expect(Math.round(near.walkOnly.metres)).toBe(250)
  expect(near.walkOnly.minutes).toBe(4)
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
    .journeys.map(chain)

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

test('draws a ride along the route itself when its shape is known', () => {
  const bend = [north(1000), 114.18]
  const shapes = [
    {
      co: 'KMB',
      route: 'X',
      bound: 'O',
      serviceType: 1,
      path: [at(0), bend, at(4000)].map((p) => (p.lat ? [p.lat, p.lng] : p)),
    },
  ]
  const [journey] = buildPlanner(rows, variants, [], shapes).plan({
    from: at(places.s1),
    to: at(places.s3),
  }).journeys
  expect(journey.legs[0].path).toEqual([[north(0), 114.17], bend, [north(4000), 114.17]])
  const [other] = plan('s1', 's3')
  expect(other.legs[0].path).toEqual([0, 2000, 4000].map((m) => [north(m), 114.17]))
})

test('a public holiday runs the Sunday timetable', () => {
  const times = [window('X', 'WD', '07:00', '09:00'), window('Z', 'SUN', '07:00', '09:00')]
  const holiday = new Set(['2026-12-17'])
  const when = hk('2026-12-17T08:00')
  const on = (days) =>
    buildPlanner(rows, variants, times, [], days)
      .plan({ from: at(places.s1), to: at(places.s3), now: when })
      .journeys.map(chain)
  expect(on(new Set())).toContainEqual(['X'])
  expect(on(holiday)).toEqual([])
})

test('an express route that skips most stops is ridden faster than a local one', () => {
  const local = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k']
  const spots = Object.fromEntries(local.map((id, i) => [id, i * 300]))
  Object.assign(places, spots)
  const crawl = wider(['KMB', 'LOCAL', local])
  const fast = wider(['KMB', 'EXPRESS', ['a', 'k']])
  const minutes = (p) =>
    between(p, 'a', 'k').find((j) => chain(j)[0] === (p === fast ? 'EXPRESS' : 'LOCAL')).minutes
  expect(minutes(fast)).toBeLessThan(minutes(crawl))
  const [journey] = between(wider(['KMB', 'RAIL', ['s1', 's4']]), 's1', 's4')
  expect(journey.legs[0].minutes).toBeLessThan(30)
})

test('does not change buses for a ride shorter than a walk', () => {
  Object.assign(places, { p1: 50000, p2: 54000, p3: 54700 })
  // The destination is 700 m past where the first bus stops, beyond walking reach.
  const hop = wider(['KMB', 'P', ['p1', 'p2']], ['CTB', 'Q', ['p2', 'p3']])
  expect(between(hop, 'p1', 'p3').map(chain)).toEqual([])
  places.p4 = 56000
  const real = wider(['KMB', 'P', ['p1', 'p2']], ['CTB', 'Q', ['p2', 'p4']])
  expect(between(real, 'p1', 'p4').map(chain)).toEqual([['P', 'Q']])
})

test('does not change buses by first riding away from the destination', () => {
  Object.assign(places, { t1: 70000, t2: 79000, t3: 64000 })
  const away = wider(['KMB', 'N', ['t1', 't2']], ['CTB', 'M', ['t2', 't3']])
  expect(between(away, 't1', 't3').map(chain)).toEqual([])
})

test('puts the cheapest journey first when asked', () => {
  const p = wider(['KMB', 'DEAR', ['s1', 's4'], 20])
  const cheapest = p.plan({ from: at(places.s1), to: at(places.s4), sort: 'cheapest' }).journeys
  expect(cheapest.map(chain)).toEqual([['X', 'Y'], ['DEAR']])
})

test('puts the journey with fewest changes first when asked, even if slower', () => {
  const p = wider(['KMB', 'SLOW', ['s1', 'far', 's4']])
  const ends = { from: at(places.s1), to: at(places.s4) }
  expect(p.plan(ends).journeys.map(chain)[0]).toEqual(['X', 'Y'])
  expect(p.plan({ ...ends, sort: 'direct' }).journeys.map(chain)[0]).toEqual(['SLOW'])
})

test('a journey with an unknown fare comes after the priced ones', () => {
  const p = wider(['KMB', 'FREE?', ['s1', 's4'], null], ['KMB', 'DEAR', ['s1', 's4'], 20])
  const cheapest = p.plan({ from: at(places.s1), to: at(places.s4), sort: 'cheapest' }).journeys
  expect(cheapest.map(chain).at(-1)).toEqual(['FREE?'])
})

test('the cheapest order still leaves out a much slower trip', () => {
  // With no direct bus, the quickest pair of buses is what a slow one is measured against.
  const p = wider(['KMB', 'LOOP', ['s1', 'way', 's3'], 1])
  const cheapest = p.plan({ from: at(places.s1), to: at(places.s4), sort: 'cheapest' }).journeys
  expect(cheapest.map(chain)).not.toContainEqual(['LOOP', 'Y'])
  expect(cheapest.map(chain)).toContainEqual(['X', 'Y'])
})

test('most direct ranks by time before walking among trips with as many changes', () => {
  const p = wider(['KMB', 'NEAR', ['s1', 'far', 's4']], ['KMB', 'QUICK', ['s1b', 's4']])
  const ends = { from: at(places.s1), to: at(places.s4) }
  expect(
    p
      .plan({ ...ends, sort: 'direct' })
      .journeys.map(chain)
      .slice(0, 2),
  ).toEqual([['QUICK'], ['NEAR']])
})
