import { haversine } from '../lib/geo.js'
import { transaction } from '../db/write.js'
import { fetchJson } from './http.js'

// The Transport Department's franchised bus routes, as published on the CSDI portal.
const LAYER =
  'https://portal.csdi.gov.hk/server/rest/services/common/td_rcd_1638844988873_41214/FeatureServer/0/query'
// The service simplifies each line to within about 3 m, which is plenty for drawing.
const SIMPLIFY = '0.00003'
const PAGE = 500
// How far a line's ends may be from a route's first and last stops.
const NEAR = 800

const round = (n) => Number(n.toFixed(5))

async function fetchShapes(fetch, page) {
  const shapes = []
  for (let offset = 0; ; offset += page) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields: 'ROUTE_NAMEE,COMPANY_CODE',
      maxAllowableOffset: SIMPLIFY,
      outSR: '4326',
      orderByFields: 'OBJECTID',
      resultOffset: offset,
      resultRecordCount: page,
      f: 'geojson',
    })
    const { features } = await fetch(`${LAYER}?${params}`)
    for (const { properties: p, geometry } of features) {
      if (!geometry) continue
      const parts = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
      shapes.push({
        route: p.ROUTE_NAMEE,
        // Long Win runs under KMB here.
        companies: p.COMPANY_CODE.split('+').map((c) => (c === 'LWB' ? 'KMB' : c)),
        path: parts.flat().map(([lng, lat]) => [round(lat), round(lng)]),
      })
    }
    if (features.length < page) return shapes
  }
}

export async function importShapes(pool, fetch = fetchJson, page = PAGE) {
  const shapes = await fetchShapes(fetch, page)
  if (!shapes.length) throw new Error('map service returned no bus routes')
  const byRoute = Map.groupBy(shapes, (s) => s.route)

  const [stops] = await pool.query(
    `SELECT rs.co, rs.route, rs.bound, rs.service_type, s.lat, s.lng
     FROM route_stops rs JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE s.lat IS NOT NULL ORDER BY rs.co, rs.route, rs.bound, rs.service_type, rs.seq`,
  )
  const variants = Map.groupBy(stops, (s) => [s.co, s.route, s.bound, s.service_type].join('|'))

  const rows = []
  for (const calls of variants.values()) {
    const { co, route, bound, service_type } = calls[0]
    const [first, last] = [calls[0], calls.at(-1)]
    let best
    for (const shape of byRoute.get(route) ?? []) {
      if (!shape.companies.includes(co)) continue
      const [start, end] = [shape.path[0], shape.path.at(-1)]
      const off = [
        haversine(first.lat, first.lng, start[0], start[1]),
        haversine(last.lat, last.lng, end[0], end[1]),
      ]
      if (Math.max(...off) > NEAR) continue
      const score = off[0] + off[1]
      if (!best || score < best.score) best = { score, shape }
    }
    if (best) rows.push([co, route, bound, service_type, JSON.stringify(best.shape.path)])
  }

  await transaction(pool, async (conn) => {
    await conn.query('DELETE FROM route_shapes')
    for (let i = 0; i < rows.length; i += 200) {
      await conn.query('INSERT INTO route_shapes (co, route, bound, service_type, path) VALUES ?', [
        rows.slice(i, i + 200),
      ])
    }
  })
  return { shapes: shapes.length, matched: rows.length }
}
