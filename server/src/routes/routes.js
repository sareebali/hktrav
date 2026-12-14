import { Router } from 'express'
import { compareVariants, variantColumns } from '../lib/variant.js'

const router = Router()
export default router

router.get('/', async (req, res) => {
  const [rows] = await req.app.locals.db.query(`SELECT ${variantColumns} FROM routes r`)
  res.set('Cache-Control', 'public, max-age=3600').json(rows.sort(compareVariants))
})

router.param('co', (req, res, next, co) => {
  req.params.co = co.toUpperCase()
  if (!['KMB', 'CTB'].includes(req.params.co)) {
    return res.status(400).json({ error: 'Unknown operator' })
  }
  next()
})

router.get('/:co/:route', async (req, res) => {
  const { co } = req.params
  const route = req.params.route.toUpperCase()
  const [rows] = await req.app.locals.db.query(
    `SELECT ${variantColumns} FROM routes r WHERE r.co = ? AND r.route = ?`,
    [co, route],
  )
  if (!rows.length) return res.status(404).json({ error: 'Route not found' })
  res.json({ co, route, variants: rows.sort(compareVariants) })
})

router.get('/:co/:route/:bound/:serviceType', async (req, res) => {
  const { co } = req.params
  const route = req.params.route.toUpperCase()
  const bound = req.params.bound.toUpperCase()
  const serviceType = Number(req.params.serviceType)
  if (!['O', 'I'].includes(bound) || !Number.isInteger(serviceType) || serviceType < 1) {
    return res.status(400).json({ error: 'Invalid direction or service type' })
  }

  const db = req.app.locals.db
  const key = [co, route, bound, serviceType]
  const [[variant]] = await db.query(
    `SELECT ${variantColumns} FROM routes r
     WHERE r.co = ? AND r.route = ? AND r.bound = ? AND r.service_type = ?`,
    key,
  )
  if (!variant) return res.status(404).json({ error: 'Route not found' })

  const [stops] = await db.query(
    `SELECT rs.seq, rs.stop_id AS stopId, s.name_en AS name, s.lat, s.lng, rs.fare
     FROM route_stops rs LEFT JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE rs.co = ? AND rs.route = ? AND rs.bound = ? AND rs.service_type = ?
     ORDER BY rs.seq`,
    key,
  )
  res.json({ ...variant, stops })
})
