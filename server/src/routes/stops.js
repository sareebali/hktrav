import { Router } from 'express'
import { haversine } from '../lib/geo.js'
import { compareVariants, variantColumns } from '../lib/variant.js'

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

  const dLat = radius / METRES_PER_DEGREE
  const dLng = dLat / Math.cos((lat * Math.PI) / 180)
  const [found] = await db.query(
    `SELECT co, stop_id AS stopId, name_en AS name, lat, lng FROM stops
     WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?`,
    [lat - dLat, lat + dLat, lng - dLng, lng + dLng],
  )
  const stops = found
    .map((s) => ({ ...s, distance: Math.round(haversine(lat, lng, s.lat, s.lng)) }))
    .filter((s) => s.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 40)
  if (!stops.length) return res.json([])

  // A route's final stop is left out: there is nothing to board there.
  const [rows] = await db.query(
    `SELECT ${variantColumns}, rs.seq, rs.stop_id AS stopId
     FROM route_stops rs
     JOIN routes r ON r.co = rs.co AND r.route = rs.route AND r.bound = rs.bound
       AND r.service_type = rs.service_type
     WHERE (rs.co, rs.stop_id) IN (?)
       AND rs.seq < (SELECT MAX(l.seq) FROM route_stops l WHERE l.co = rs.co
         AND l.route = rs.route AND l.bound = rs.bound AND l.service_type = rs.service_type)`,
    [stops.map((s) => [s.co, s.stopId])],
  )
  const routes = Map.groupBy(rows.sort(compareVariants), (r) => `${r.co}|${r.stopId}`)

  res.json(
    stops.flatMap((stop) => {
      const here = routes.get(`${stop.co}|${stop.stopId}`)
      if (!here) return []
      const list = here.map(({ co, route, bound, serviceType, destination, operator, seq }) => {
        return { co, route, bound, serviceType, destination, operator, seq }
      })
      return [{ ...stop, routes: list }]
    }),
  )
})
