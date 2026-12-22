import { Router } from 'express'
import { haversine } from '../lib/geo.js'
import { langOf, named } from '../lib/lang.js'
import { compareVariants, notCtbDuplicate, variantColumns } from '../lib/variant.js'

const router = Router()
export default router

const METRES_PER_DEGREE = 111320

router.get('/nearby', async (req, res) => {
  const lat = Number(req.query.lat || NaN)
  const lng = Number(req.query.lng || NaN)
  if (!(Math.abs(lat) < 90) || !(Math.abs(lng) <= 180)) {
    return res.status(400).json({ error: 'Invalid lat or lng' })
  }
  const radius = Math.min(Math.max(Number(req.query.radius) || 500, 100), 1500)
  const db = req.app.locals.db
  const lang = langOf(req)

  const dLat = radius / METRES_PER_DEGREE
  const dLng = dLat / Math.cos((lat * Math.PI) / 180)
  const [found] = await db.query(
    `SELECT co, stop_id AS stopId, ${named(lang, 'name')} AS name, lat, lng FROM stops
     WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?`,
    [lat - dLat, lat + dLat, lng - dLng, lng + dLng],
  )
  const stops = found
    .map((s) => ({ ...s, distance: Math.round(haversine(lat, lng, s.lat, s.lng)) }))
    .filter((s) => s.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 40)
  if (!stops.length) return res.json([])

  const routes = await routesAt(db, stops, lang)

  res.json(
    stops.flatMap((stop) => {
      const here = routes.get(`${stop.co}|${stop.stopId}`)
      if (!here) return []
      return [{ ...stop, routes: here }]
    }),
  )
})

router.get('/:co/:stopId', async (req, res) => {
  const db = req.app.locals.db
  const lang = langOf(req)
  const [[stop]] = await db.query(
    `SELECT co, stop_id AS stopId, ${named(lang, 'name')} AS name, lat, lng FROM stops
     WHERE co = ? AND stop_id = ?`,
    [req.params.co.toUpperCase(), req.params.stopId],
  )
  if (!stop) return res.status(404).json({ error: 'Stop not found' })
  const routes = await routesAt(db, [stop], lang)
  res.json({ ...stop, routes: routes.get(`${stop.co}|${stop.stopId}`) ?? [] })
})

// A route's final stop is left out: there is nothing to board there.
async function routesAt(db, stops, lang) {
  const [rows] = await db.query(
    `SELECT ${variantColumns(lang)}, rs.seq, rs.stop_id AS stopId,
       rs.partner_stop_id AS partnerStopId, rs.partner_bound AS partnerBound
     FROM route_stops rs
     JOIN routes r ON r.co = rs.co AND r.route = rs.route AND r.bound = rs.bound
       AND r.service_type = rs.service_type
     WHERE (rs.co, rs.stop_id) IN (?) AND ${notCtbDuplicate}
       AND rs.seq < (SELECT MAX(l.seq) FROM route_stops l WHERE l.co = rs.co
         AND l.route = rs.route AND l.bound = rs.bound AND l.service_type = rs.service_type)`,
    [stops.map((s) => [s.co, s.stopId])],
  )
  const list = rows.sort(compareVariants).map((r) => {
    const { co, route, bound, serviceType, destination, operator, seq, stopId } = r
    const { partnerStopId, partnerBound } = r
    const entry = { co, route, bound, serviceType, destination, operator, seq }
    return [`${co}|${stopId}`, { ...entry, partnerStopId, partnerBound }]
  })
  return new Map([...Map.groupBy(list, ([key]) => key)].map(([k, v]) => [k, v.map(([, e]) => e)]))
}
