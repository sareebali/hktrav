import { haversine } from '../lib/geo.js'

const distance = (a, b) => haversine(a.lat, a.lng, b.lat, b.lng)

// GTFS lists LWB separately, but the KMB API serves both.
const runs = (agency, co) =>
  agency.split('+').some((a) => a === co || (a === 'LWB' && co === 'KMB'))

export function parseTripId(id) {
  const [routeId, dir, serviceId, start] = id.split('-')
  const hhmm = `${start.slice(0, 2)}:${start.slice(2)}`
  return { routeId, dir: Number(dir), serviceId, hhmm }
}

export function parseFareId(id) {
  const [routeId, dir, originSeq, destSeq] = id.split('-')
  return { routeId, dir: Number(dir), originSeq: Number(originSeq), destSeq: Number(destSeq) }
}

// For each operator stop, the index of the GTFS stop at the same place, keeping route order.
export function alignStops(opStops, gtfsStops, radius = 150) {
  let from = 0
  return opStops.map((stop) => {
    let found = null
    let nearest = radius
    for (let i = from; i < gtfsStops.length; i++) {
      const metres = distance(stop, gtfsStops[i])
      if (metres < nearest) {
        nearest = metres
        found = i
      } else if (found !== null && metres >= radius) break
    }
    if (found !== null) from = found + 1
    return found
  })
}

// Every GTFS entry that fits each operator variant, best first.
export function rankVariants(opVariants, gtfsVariants, minOverlap = 0.9) {
  const byName = Map.groupBy(gtfsVariants, (g) => g.shortName)
  const matches = new Map()
  for (const v of opVariants) {
    const co = v.key.split('|')[0]
    const fits = []
    for (const g of byName.get(v.route) ?? []) {
      if (!runs(g.agency, co)) continue
      const found = alignStops(v.stops, g.stops).filter((i) => i !== null).length
      const overlap = found / v.stops.length
      if (overlap < minOverlap) continue
      const ends = distance(v.stops[0], g.stops[0]) + distance(v.stops.at(-1), g.stops.at(-1))
      fits.push({ id: `${g.routeId}|${g.dir}`, overlap, ends })
    }
    if (!fits.length) continue
    fits.sort((a, b) => b.overlap - a.overlap || a.ends - b.ends)
    // Later entries must share the termini, so a short working can't stand in.
    const near = fits.filter((f) => f.ends <= fits[0].ends + 200)
    matches.set(
      v.key,
      near.map((f) => f.id),
    )
  }
  return matches
}

export function matchVariants(opVariants, gtfsVariants, minOverlap) {
  const ranked = rankVariants(opVariants, gtfsVariants, minOverlap)
  return new Map([...ranked].map(([key, [best]]) => [key, best]))
}

export function faresByOrigin(fareRows) {
  const fares = new Map()
  for (const row of fareRows) {
    const { routeId, dir, originSeq } = parseFareId(row.fare_id)
    const key = `${routeId}|${dir}`
    if (!fares.has(key)) fares.set(key, new Map())
    const byOrigin = fares.get(key)
    byOrigin.set(originSeq, Math.max(Number(row.price), byOrigin.get(originSeq) ?? 0))
  }
  return fares
}
