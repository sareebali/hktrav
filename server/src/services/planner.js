import { haversine } from '../lib/geo.js'
import { notCtbDuplicate, variantColumns } from '../lib/variant.js'

const TRANSFER_RADIUS = 100
const WALK_PER_MINUTE = 80
const RIDE_PER_MINUTE = 300
const CELL = 0.002
const RELOAD_AFTER = 6 * 3600 * 1000

const variantKey = (v) => `${v.co}|${v.route}|${v.bound}|${v.serviceType}`
const stopKey = (s) => `${s.co}|${s.stopId}`
const metresBetween = (a, b) => haversine(a.lat, a.lng, b.lat, b.lng)
const cell = (lat, lng) => [Math.floor(lat / CELL), Math.floor(lng / CELL)]

export function buildPlanner(rows, variants) {
  const info = new Map(variants.map((v) => [variantKey(v), v]))
  const lines = Map.groupBy(rows.filter((r) => info.has(variantKey(r))), variantKey)
  const calls = new Map()
  const points = new Map()
  const grid = new Map()

  for (const [key, stops] of lines) {
    stops.sort((a, b) => a.seq - b.seq)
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

  function leg(key, from, to) {
    const stops = lines.get(key)
    const { co, route, bound, serviceType, destination, operator } = info.get(key)
    let metres = 0
    for (let i = from; i < to; i++) metres += metresBetween(stops[i], stops[i + 1])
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
      path: stops.slice(from, to + 1).map((s) => [s.lat, s.lng]),
      stops: to - from,
      fare: stops[from].fare ?? null,
      minutes: Math.round(metres / RIDE_PER_MINUTE + (to - from) * 0.3),
    }
  }

  function journey(legs, walk) {
    const riding = legs.reduce((sum, l) => sum + l.minutes, 0)
    const fares = legs.map((l) => l.fare)
    return {
      legs,
      walkMetres: Math.round(walk),
      stopCount: legs.reduce((sum, l) => sum + l.stops, 0),
      fare: fares.includes(null) ? null : Math.round(fares.reduce((a, b) => a + b) * 10) / 10,
      minutes: Math.round(riding + walk / WALK_PER_MINUTE + 5 * (legs.length - 1)),
    }
  }

  function direct(starts, ends) {
    const found = new Map()
    for (const [key, boardings] of starts) {
      let best
      for (const o of boardings) {
        for (const d of ends.get(key) ?? []) {
          if (o.i < d.i && (!best || o.walk + d.walk < best.walk)) {
            best = { from: o.i, to: d.i, walk: o.walk + d.walk }
          }
        }
      }
      if (best) found.set(key, journey([leg(key, best.from, best.to)], best.walk))
    }
    return found
  }

  function transfers(starts, ends, skip) {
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
              const walk = start.walk + hop + next.walk
              const cost =
                walk / WALK_PER_MINUTE + (ridden - start.ridden) / RIDE_PER_MINUTE + (t - start.i) * 0.3
              const pair = `${first}>${next.key}`
              const onwardCost = cost + (next.to - next.i) * 0.3
              if (!best.has(pair) || onwardCost < best.get(pair).cost) {
                best.set(pair, { cost: onwardCost, from: start.i, t, next, walk })
                changes.set(pair, [first, next.key])
              }
            }
          }
        }
        const boarding = boardings.find((o) => o.i === t)
        if (boarding && (!start || boarding.walk < start.walk)) {
          start = { i: t, walk: boarding.walk, ridden }
        }
      }
    }

    return [...best].map(([pair, { from, t, next, walk }]) => {
      const [first, second] = changes.get(pair)
      return journey([leg(first, from, t), leg(second, next.i, next.to)], walk)
    })
  }

  const orders = {
    time: () => 0,
    fare: (a, b) => (a.fare ?? Infinity) - (b.fare ?? Infinity) || 0,
    stops: (a, b) => a.stopCount - b.stopCount,
  }

  return {
    plan({ from, to, walkRadius = 400, sort = 'time' }) {
      const starts = reachable(near(from, walkRadius))
      const ends = reachable(near(to, walkRadius))
      const straight = direct(starts, ends)
      let journeys = [...straight.values()]
      if (journeys.length < 3) journeys = journeys.concat(transfers(starts, ends, straight))
      return journeys
        .sort((a, b) => orders[sort](a, b) || a.minutes - b.minutes)
        .slice(0, 10)
    },
  }
}

// Special departures are left out: they may not run when the rider wants to travel.
export async function readPlanner(db) {
  const [variants] = await db.query(
    `SELECT ${variantColumns} FROM routes r WHERE r.service_type = 1 AND ${notCtbDuplicate}`,
  )
  const [rows] = await db.query(
    `SELECT rs.co, rs.route, rs.bound, rs.service_type AS serviceType, rs.seq,
       rs.stop_id AS stopId, s.name_en AS name, s.lat, s.lng, rs.fare,
       rs.partner_stop_id AS partnerStopId, rs.partner_bound AS partnerBound
     FROM route_stops rs JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE rs.service_type = 1 AND s.lat IS NOT NULL`,
  )
  return buildPlanner(rows, variants)
}

// The network is read on first use and kept, since a serverless instance has no timers.
export function loadPlanner(db) {
  let loading
  let at = 0
  return () => {
    if (!loading || Date.now() - at > RELOAD_AFTER) {
      at = Date.now()
      loading = readPlanner(db).catch((err) => {
        loading = undefined
        throw err
      })
    }
    return loading
  }
}
