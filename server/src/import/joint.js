import { transaction } from '../db/write.js'
import { haversine } from '../lib/geo.js'
import { alignStops } from './match.js'

const distance = (a, b) => haversine(a.lat, a.lng, b.lat, b.lng)

// Joint routes are run by both operators, so each KMB stop needs the Citybus stop beside it.
export async function mapJointStops(pool) {
  const [rows] = await pool.query(
    `SELECT rs.co, rs.route, rs.bound, rs.service_type, rs.seq, rs.stop_id, s.lat, s.lng
     FROM route_stops rs
     JOIN routes r ON r.co = rs.co AND r.route = rs.route AND r.bound = rs.bound
       AND r.service_type = rs.service_type
     LEFT JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE r.operator LIKE '%+CTB'
        OR (rs.co = 'CTB' AND rs.route IN (SELECT route FROM routes WHERE operator LIKE '%+CTB'))
     ORDER BY rs.co, rs.route, rs.bound, rs.service_type, rs.seq`,
  )
  const byVariant = Map.groupBy(rows, (r) => `${r.co}|${r.route}|${r.bound}|${r.service_type}`)
  const variants = [...byVariant.values()]
  const citybus = Map.groupBy(
    variants.filter((v) => v[0].co === 'CTB'),
    (v) => v[0].route,
  )

  const updates = []
  let unmapped = 0
  // Special departures are not run jointly, so they would only borrow the regular Citybus times.
  for (const stops of variants.filter((v) => v[0].co === 'KMB' && v[0].service_type === 1)) {
    const [{ route }] = stops
    const directions = citybus.get(route) ?? []
    // A loop in one KMB direction is often a way out and a way back at Citybus.
    const loop = !variants.some(
      (v) => v[0].co === 'KMB' && v[0].route === route && v[0].bound !== stops[0].bound,
    )
    const joined =
      loop && directions.length === 2
        ? [directions.flat(), directions.toReversed().flat()]
        : []

    let best = { found: 0, aligned: [] }
    for (const other of [...directions, ...joined]) {
      const aligned = alignStops(stops, other)
      const found = aligned.filter((i) => i !== null).length
      const ends = distance(stops[0], other[0]) + distance(stops.at(-1), other.at(-1))
      if (found > best.found || (found && found === best.found && ends < best.ends)) {
        best = { found, ends, aligned, other }
      }
    }
    unmapped += stops.length - best.found
    stops.forEach((s, i) => {
      const partner = best.other?.[best.aligned[i]]
      if (!partner) return
      const key = [s.co, s.route, s.bound, s.service_type, s.seq, s.stop_id]
      updates.push([...key, partner.stop_id, partner.bound])
    })
  }

  await transaction(pool, async (conn) => {
    await conn.query('UPDATE route_stops SET partner_stop_id = NULL, partner_bound = NULL')
    for (let i = 0; i < updates.length; i += 1000) {
      await conn.query(
        `INSERT INTO route_stops
           (co, route, bound, service_type, seq, stop_id, partner_stop_id, partner_bound)
         VALUES ? ON DUPLICATE KEY UPDATE
           partner_stop_id = VALUES(partner_stop_id), partner_bound = VALUES(partner_bound)`,
        [updates.slice(i, i + 1000)],
      )
    }
  })
  return { mapped: updates.length, unmapped }
}
