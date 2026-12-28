import { haversine } from '../lib/geo.js'
import { between } from '../lib/shape.js'
import { readHolidays } from '../lib/holidays.js'
import { notCtbDuplicate, variantColumns } from '../lib/variant.js'

const TRANSFER_RADIUS = 100
const WALK_PER_MINUTE = 80
// Streets rarely run straight to the stop.
const DETOUR = 1.3
const CHANGE = 5
const MAX_JOURNEYS = 8
// Journeys that differ only in a short hop on or off the same bus crowd out real alternatives.
const PER_ROUTE = 2
const WALK_ONLY = 300
// A change is only worth showing when it is not much slower than going direct.
const SLOWER_TRANSFER = 20
// Metres a bus covers in a minute, by how far apart its stops are: express routes skip most
// stops and run on faster roads.
const PACE = [
  [1000, 700],
  [500, 400],
  [0, 300],
]
// A second bus that goes less far than this is no better than walking.
const SHORT_RIDE = 800
// Riding further from the destination than this, to change, is going the wrong way.
const BACKTRACK = 300
const CELL = 0.002
// A journey whose fare is not known can't be called cheap, so it goes after the priced ones.
const priced = (j) => j.fare ?? Infinity
const ORDERS = {
  fastest: (a, b) => a.minutes - b.minutes,
  direct: (a, b) => a.legs.length - b.legs.length || a.minutes - b.minutes,
  cheapest: (a, b) => priced(a) - priced(b) || a.minutes - b.minutes,
}
const RELOAD_AFTER = 6 * 3600 * 1000
// Without the holiday calendar a holiday is planned as a working day, so it is asked for again soon.
const RETRY_HOLIDAYS = 10 * 60 * 1000
// How long a rider will wait for the next departure, in minutes.
const WAIT = 60

// Hong Kong keeps one offset all year.
function hongKong(time) {
  const at = new Date(time + 8 * 3600 * 1000)
  return { day: at.getUTCDay(), minute: at.getUTCHours() * 60 + at.getUTCMinutes(), at }
}
// Public holidays run the Sunday timetable.
function dayType(at, back, holidays) {
  const date = new Date(at.getTime() - back * 86400000)
  if (holidays.has(date.toISOString().slice(0, 10))) return 'SUN'
  return ['SUN', 'WD', 'WD', 'WD', 'WD', 'WD', 'SAT'][date.getUTCDay()]
}
const inMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

const variantKey = (v) => `${v.co}|${v.route}|${v.bound}|${v.serviceType}`
const stopKey = (s) => `${s.co}|${s.stopId}`
const metresBetween = (a, b) => haversine(a.lat, a.lng, b.lat, b.lng)
const cell = (lat, lng) => [Math.floor(lat / CELL), Math.floor(lng / CELL)]
const walkMinutes = (metres) => (metres * DETOUR) / WALK_PER_MINUTE

export function buildPlanner(rows, variants, timetables = [], shapes = [], holidays = new Set()) {
  const hours = Map.groupBy(timetables, variantKey)
  const drawn = new Map(shapes.map((s) => [variantKey(s), s.path]))
  const info = new Map(variants.map((v) => [variantKey(v), v]))
  const lines = Map.groupBy(
    rows.filter((r) => info.has(variantKey(r))),
    variantKey,
  )
  const calls = new Map()
  const points = new Map()
  const grid = new Map()

  const pace = new Map()
  for (const [key, stops] of lines) {
    stops.sort((a, b) => a.seq - b.seq)
    const length = stops.slice(1).reduce((sum, s, i) => sum + metresBetween(stops[i], s), 0)
    const spacing = length / Math.max(stops.length - 1, 1)
    pace.set(key, PACE.find(([over]) => spacing >= over)[1])
    stops.forEach((s, i) => {
      const id = stopKey(s)
      if (!calls.has(id)) {
        calls.set(id, [])
        points.set(id, s)
        const at = cell(s.lat, s.lng).join()
        if (!grid.has(at)) grid.set(at, [])
        grid.get(at).push(id)
      }
      calls.get(id).push({ key, i })
    })
  }

  // Whether a bus is due at this position within the wait. A route with no timetable is
  // taken to be running, since nothing says otherwise.
  function runs(key, i, when) {
    const windows = hours.get(key)
    if (!windows) return true
    const stops = lines.get(key)
    let metres = 0
    for (let j = 0; j < i; j++) metres += metresBetween(stops[j], stops[j + 1])
    // Timetables give departures from the first stop.
    const offset = metres / pace.get(key) + i * 0.3
    const { minute, at } = hongKong(when)
    // Times past 24:00 belong to the day before.
    return [0, 1].some((back) => {
      const now = minute + back * 1440
      const type = dayType(at, back, holidays)
      return windows.some(
        (w) =>
          w.day === type &&
          now >= inMinutes(w.start) + offset - WAIT &&
          now <= inMinutes(w.end ?? w.start) + offset,
      )
    })
  }

  // Stops within reach of a point, with the walk to each.
  function near(point, radius) {
    const [y, x] = cell(point.lat, point.lng)
    const reach = Math.ceil(radius / 200)
    const found = new Map()
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        for (const id of grid.get([y + dy, x + dx].join()) ?? []) {
          const metres = metresBetween(point, points.get(id))
          if (metres <= radius) found.set(id, metres)
        }
      }
    }
    return found
  }

  // Per variant, the positions on it that are within walking distance, with the walk to each.
  function reachable(stops) {
    const byVariant = new Map()
    for (const [id, walk] of stops) {
      for (const { key, i } of calls.get(id)) {
        if (!byVariant.has(key)) byVariant.set(key, [])
        byVariant.get(key).push({ i, walk })
      }
    }
    return byVariant
  }

  function along(key, from, to) {
    const stops = lines.get(key)
    let metres = 0
    for (let i = from; i < to; i++) metres += metresBetween(stops[i], stops[i + 1])
    return metres
  }

  function leg(key, from, to) {
    const stops = lines.get(key)
    const { co, route, bound, serviceType, destination, operator } = info.get(key)
    const metres = along(key, from, to)
    const point = (s) => ({
      stopId: s.stopId,
      name: s.name,
      seq: s.seq,
      lat: s.lat,
      lng: s.lng,
      partnerStopId: s.partnerStopId ?? null,
      partnerBound: s.partnerBound ?? null,
    })
    return {
      co,
      route,
      bound,
      serviceType,
      destination,
      operator,
      board: point(stops[from]),
      alight: point(stops[to]),
      path:
        (drawn.has(key) ? between(drawn.get(key), stops[from], stops[to]) : null) ??
        stops.slice(from, to + 1).map((s) => [s.lat, s.lng]),
      stops: to - from,
      fare: stops[from].fare ?? null,
      minutes: Math.round(metres / pace.get(key) + (to - from) * 0.3),
    }
  }

  // Walks are the metres before, between and after the buses.
  function journey(legs, walks, ends) {
    const place = (p, name) => ({ lat: p.lat, lng: p.lng, name })
    const points = [
      place(ends.from, null),
      ...legs.flatMap((l) => [place(l.board, l.board.name), place(l.alight, l.alight.name)]),
      place(ends.to, null),
    ]
    const steps = walks.flatMap((metres, i) => {
      const [from, to] = points.slice(i * 2, i * 2 + 2)
      const walk = {
        type: 'walk',
        from,
        to,
        metres,
        minutes: Math.round(walkMinutes(metres)),
        path: [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
      }
      return legs[i] ? [walk, { type: 'bus', leg: legs[i] }] : [walk]
    })
    const fares = legs.map((l) => l.fare)
    return {
      legs,
      steps,
      walkMetres: Math.round(walks.reduce((a, b) => a + b)),
      stopCount: legs.reduce((sum, l) => sum + l.stops, 0),
      fare: fares.includes(null) ? null : Math.round(fares.reduce((a, b) => a + b) * 10) / 10,
      minutes:
        steps.reduce((sum, s) => sum + (s.minutes ?? s.leg.minutes), 0) +
        CHANGE * (legs.length - 1),
    }
  }

  function direct(starts, ends, now, points) {
    const found = new Map()
    for (const [key, boardings] of starts) {
      let best
      for (const o of boardings) {
        if (!runs(key, o.i, now)) continue
        for (const d of ends.get(key) ?? []) {
          if (o.i < d.i && (!best || o.walk + d.walk < best.walk)) {
            best = { from: o.i, to: d.i, walk: o.walk + d.walk, walks: [o.walk, d.walk] }
          }
        }
      }
      if (best) found.set(key, journey([leg(key, best.from, best.to)], best.walks, points))
    }
    return found
  }

  function transfers(starts, ends, skip, now, points) {
    // Where a second bus can be boarded to reach the destination.
    const onward = new Map()
    for (const [key, alightings] of ends) {
      if (skip.has(key)) continue
      const stops = lines.get(key)
      const last = Math.max(...alightings.map((d) => d.i))
      for (let i = 0; i < last; i++) {
        const after = alightings.filter((d) => d.i > i)
        const d = after.reduce((a, b) => (b.walk < a.walk ? b : a))
        const id = stopKey(stops[i])
        if (!onward.has(id)) onward.set(id, [])
        onward.get(id).push({ key, i, to: d.i, walk: d.walk })
      }
    }

    const changes = new Map()
    const nearby = new Map()
    const best = new Map()
    for (const [first, boardings] of starts) {
      if (skip.has(first)) continue
      const stops = lines.get(first)
      const route = info.get(first).route
      let start
      let ridden = 0
      for (let t = 0; t < stops.length; t++) {
        if (t) ridden += metresBetween(stops[t - 1], stops[t])
        if (start) {
          const id = stopKey(stops[t])
          if (!nearby.has(id)) nearby.set(id, near(stops[t], TRANSFER_RADIUS))
          for (const [change, hop] of nearby.get(id)) {
            for (const next of onward.get(change) ?? []) {
              if (info.get(next.key).route === route) continue
              // Riding away from the destination, or a second bus no further than a walk, is
              // not worth a change.
              const towards = (s) => metresBetween(s, points.to)
              if (towards(stops[t]) > towards(stops[start.i]) + BACKTRACK) continue
              if (along(next.key, next.i, next.to) < SHORT_RIDE) continue
              const walk = start.walk + hop + next.walk
              const speed = pace.get(first)
              const cost = walkMinutes(walk) + (ridden - start.ridden) / speed + (t - start.i) * 0.3
              const pair = `${first}>${next.key}`
              const onwardCost = cost + (next.to - next.i) * 0.3
              const reached =
                now + ((ridden - start.ridden) / speed + (t - start.i) * 0.3 + CHANGE) * 60000
              if (!runs(next.key, next.i, reached)) continue
              if (!best.has(pair) || onwardCost < best.get(pair).cost) {
                best.set(pair, {
                  cost: onwardCost,
                  from: start.i,
                  t,
                  next,
                  walks: [start.walk, hop, next.walk],
                })
                changes.set(pair, [first, next.key])
              }
            }
          }
        }
        const boarding = boardings.find((o) => o.i === t)
        if (boarding && (!start || boarding.walk < start.walk) && runs(first, t, now)) {
          start = { i: t, walk: boarding.walk, ridden }
        }
      }
    }

    return [...best].map(([pair, { from, t, next, walks }]) => {
      const [first, second] = changes.get(pair)
      return journey([leg(first, from, t), leg(second, next.i, next.to)], walks, points)
    })
  }

  return {
    plan({ from, to, walkRadius = 400, now = Date.now(), sort }) {
      const apart = metresBetween(from, to)
      if (apart <= WALK_ONLY) {
        return {
          walkOnly: { metres: apart, minutes: Math.round(walkMinutes(apart)) },
          journeys: [],
        }
      }
      const points = { from, to }
      const starts = reachable(near(from, walkRadius))
      const ends = reachable(near(to, walkRadius))
      const straight = direct(starts, ends, now, points)
      const pairs = transfers(starts, ends, straight, now, points)
      // With no direct bus the quickest pair of buses is the yardstick, or nothing is left out.
      const fastest = Math.min(...[...straight.values(), ...pairs].map((j) => j.minutes))
      const changing = pairs.filter((j) => j.minutes <= fastest + SLOWER_TRANSFER)
      const seen = new Set()
      const uses = new Map()
      const journeys = [...straight.values(), ...changing]
        .sort(Object.hasOwn(ORDERS, sort) ? ORDERS[sort] : ORDERS.fastest)
        .filter((j) => {
          const chain = j.legs.map((l) => l.route).join('>')
          if (seen.has(chain)) return false
          seen.add(chain)
          const routes = j.legs.map((l) => `${l.co}|${l.route}`)
          if (routes.some((r) => (uses.get(r) ?? 0) >= PER_ROUTE)) return false
          for (const r of routes) uses.set(r, (uses.get(r) ?? 0) + 1)
          return true
        })
        .slice(0, MAX_JOURNEYS)
      return { walkOnly: null, journeys }
    },
  }
}

// Special departures are left out: they may not run when the rider wants to travel.
export async function readPlanner(db, holidays = readHolidays) {
  const [variants] = await db.query(
    `SELECT ${variantColumns()} FROM routes r WHERE r.service_type = 1 AND ${notCtbDuplicate}`,
  )
  const [rows] = await db.query(
    `SELECT rs.co, rs.route, rs.bound, rs.service_type AS serviceType, rs.seq,
       rs.stop_id AS stopId, s.name_en AS name, s.lat, s.lng, rs.fare,
       rs.partner_stop_id AS partnerStopId, rs.partner_bound AS partnerBound
     FROM route_stops rs JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE rs.service_type = 1 AND s.lat IS NOT NULL`,
  )
  const [timetables] = await db.query(
    `SELECT co, route, bound, service_type AS serviceType, day_type AS day,
       start_time AS start, end_time AS end
     FROM timetables WHERE service_type = 1`,
  )
  const [shapes] = await db.query(
    `SELECT co, route, bound, service_type AS serviceType, path FROM route_shapes
     WHERE service_type = 1`,
  )
  let missing = false
  const days = await holidays().catch((err) => {
    console.error(err)
    missing = true
    return new Set()
  })
  const planner = buildPlanner(
    rows,
    variants,
    timetables,
    shapes.map((s) => ({ ...s, path: JSON.parse(s.path) })),
    days,
  )
  return { ...planner, holidaysMissing: missing }
}

// The network is read on first use and kept, since a serverless instance has no timers.
export function loadPlanner(db, holidays) {
  let loading
  let at = 0
  let every = RELOAD_AFTER
  return () => {
    if (!loading || Date.now() - at > every) {
      at = Date.now()
      every = RELOAD_AFTER
      loading = readPlanner(db, holidays)
        .then((planner) => {
          if (planner.holidaysMissing) every = RETRY_HOLIDAYS
          return planner
        })
        .catch((err) => {
          loading = undefined
          throw err
        })
    }
    return loading
  }
}
