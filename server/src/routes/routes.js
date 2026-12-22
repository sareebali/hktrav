import { Router } from 'express'
import { langOf, named } from '../lib/lang.js'
import { compareVariants, notCtbDuplicate, variantColumns } from '../lib/variant.js'

const router = Router()
export default router

router.get('/', async (req, res) => {
  const [rows] = await req.app.locals.db.query(
    `SELECT ${variantColumns(langOf(req))} FROM routes r WHERE ${notCtbDuplicate}`,
  )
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
    `SELECT ${variantColumns(langOf(req))} FROM routes r WHERE r.co = ? AND r.route = ?`,
    [co, route],
  )
  if (!rows.length) return res.status(404).json({ error: 'Route not found' })
  res.json({ co, route, variants: rows.sort(compareVariants) })
})

function variantKey(req, res) {
  const route = req.params.route.toUpperCase()
  const bound = req.params.bound.toUpperCase()
  const serviceType = Number(req.params.serviceType)
  if (!['O', 'I'].includes(bound) || !Number.isInteger(serviceType) || serviceType < 1) {
    res.status(400).json({ error: 'Invalid direction or service type' })
    return null
  }
  return [req.params.co, route, bound, serviceType]
}

const findVariant = async (db, key, lang) => {
  const [[variant]] = await db.query(
    `SELECT ${variantColumns(lang)} FROM routes r
     WHERE r.co = ? AND r.route = ? AND r.bound = ? AND r.service_type = ?`,
    key,
  )
  return variant
}

router.get('/:co/:route/:bound/:serviceType', async (req, res) => {
  const key = variantKey(req, res)
  if (!key) return
  const db = req.app.locals.db
  const lang = langOf(req)
  const variant = await findVariant(db, key, lang)
  if (!variant) return res.status(404).json({ error: 'Route not found' })

  const [stops] = await db.query(
    `SELECT rs.seq, rs.stop_id AS stopId, ${named(lang, 's.name')} AS name, s.lat, s.lng, rs.fare,
       rs.partner_stop_id AS partnerStopId, rs.partner_bound AS partnerBound
     FROM route_stops rs LEFT JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     WHERE rs.co = ? AND rs.route = ? AND rs.bound = ? AND rs.service_type = ?
     ORDER BY rs.seq`,
    key,
  )
  const [[drawn]] = await db.query(
    `SELECT path FROM route_shapes WHERE co = ? AND route = ? AND bound = ? AND service_type = ?`,
    key,
  )
  res.json({ ...variant, stops, shape: drawn ? JSON.parse(drawn.path) : null })
})

router.get('/:co/:route/:bound/:serviceType/timetable', async (req, res) => {
  const key = variantKey(req, res)
  if (!key) return
  const db = req.app.locals.db
  if (!(await findVariant(db, key, 'en'))) return res.status(404).json({ error: 'Route not found' })

  const [rows] = await db.query(
    `SELECT day_type AS day, start_time AS start, end_time AS end, headway_min AS headwayMin
     FROM timetables WHERE co = ? AND route = ? AND bound = ? AND service_type = ?
     ORDER BY start_time`,
    key,
  )
  const days = { WD: [], SAT: [], SUN: [] }
  for (const { day, ...time } of rows) days[day].push(time)
  res.json(days)
})
