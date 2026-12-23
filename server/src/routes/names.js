import { Router } from 'express'
import { langOf, named } from '../lib/lang.js'

const router = Router()
export default router

const MAX = 60

// Names of stops and routes someone saved earlier, in the language asked for.
// stops=KMB|ID,CTB|ID and routes=KMB|1A|O|1,CTB|1|I|1
const list = (text, parts) =>
  String(text ?? '')
    .split(',')
    .map((item) => item.split('|'))
    .filter((item) => item.length === parts && item.every(Boolean))
    .slice(0, MAX)

router.get('/', async (req, res) => {
  const db = req.app.locals.db
  const lang = langOf(req)
  const stops = list(req.query.stops, 2)
  const routes = list(req.query.routes, 4)
    .map(([co, route, bound, service]) => [co, route, bound, Number(service)])
    .filter((route) => Number.isInteger(route[3]))
  const found = { stops: {}, routes: {} }

  if (stops.length) {
    const [rows] = await db.query(
      `SELECT co, stop_id AS stopId, ${named(lang, 'name')} AS name FROM stops
       WHERE (co, stop_id) IN (?)`,
      [stops],
    )
    for (const r of rows) found.stops[`${r.co}|${r.stopId}`] = r.name
  }
  if (routes.length) {
    const [rows] = await db.query(
      `SELECT co, route, bound, service_type AS serviceType, ${named(lang, 'dest')} AS destination
       FROM routes WHERE (co, route, bound, service_type) IN (?)`,
      [routes],
    )
    for (const r of rows) {
      found.routes[`${r.co}|${r.route}|${r.bound}|${r.serviceType}`] = r.destination
    }
  }
  res.json(found)
})
