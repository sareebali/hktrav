import { Router } from 'express'
import { findAddresses, findPlaces } from '../lib/places.js'
import { langOf, named } from '../lib/lang.js'
import { compareVariants, notCtbDuplicate, variantColumns } from '../lib/variant.js'

const router = Router()
export default router

const VIA_PER_STOP = 2
const STOP_NAMES = 15
const PER_NAME = 8
const MAX_STOPS = 30
const TOWARDS = 2

// Stops sharing a name are often on opposite sides of a road, told apart by where buses go.
function stopsNamed(calls) {
  const at = (c) => `${c.stopCo}|${Number(c.lat).toFixed(4)}|${Number(c.lng).toFixed(4)}`
  return [...Map.groupBy(calls, at).values()].slice(0, PER_NAME).map((here) => {
    const { stopCo, stopId, name, lat, lng } = here[0]
    const towards = [...new Set(here.sort(compareVariants).map((c) => c.destination))]
    return { co: stopCo, stopId, name, lat, lng, towards: towards.slice(0, TOWARDS) }
  })
}
const variantKey = (v) => `${v.co}|${v.route}|${v.bound}|${v.serviceType}`

const like = (text) => text.toLowerCase().replace(/[\\%_]/g, '\\$&')

router.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  if (!q) return res.status(400).json({ error: 'Missing search text' })
  const db = req.app.locals.db
  const lang = langOf(req)
  const long = q.length >= 3

  const [byNumber] = await db.query(
    `SELECT ${variantColumns(lang)} FROM routes r WHERE LOWER(r.route) LIKE ? AND ${notCtbDuplicate}`,
    [`${like(q)}%`],
  )
  let routes = byNumber.sort(compareVariants).slice(0, 20)
  let stops = []

  if (long) {
    const contains = `%${like(q)}%`
    const [byPlace] = await db.query(
      `SELECT ${variantColumns(lang)} FROM routes r
       WHERE (LOWER(r.orig_en) LIKE ? OR LOWER(r.dest_en) LIKE ? OR r.orig_tc LIKE ?
         OR r.dest_tc LIKE ? OR r.orig_sc LIKE ? OR r.dest_sc LIKE ?)
         AND LOWER(r.route) NOT LIKE ? AND ${notCtbDuplicate}`,
      [...Array(6).fill(contains), `${like(q)}%`],
    )
    routes = routes.concat(byPlace.sort(compareVariants)).slice(0, 20)

    // Busiest stop names first, so a broad word still reaches the places people ride from.
    const [names] = await db.query(
      `SELECT s.name_en AS nameKey, MIN(${named(lang, 's.name')}) AS name, COUNT(*) AS calls
       FROM stops s
       JOIN route_stops rs ON rs.co = s.co AND rs.stop_id = s.stop_id
       JOIN routes r ON r.co = rs.co AND r.route = rs.route AND r.bound = rs.bound
         AND r.service_type = rs.service_type
       WHERE (LOWER(s.name_en) LIKE ? OR s.name_tc LIKE ? OR s.name_sc LIKE ?)
         AND s.lat IS NOT NULL AND ${notCtbDuplicate}
       GROUP BY s.name_en ORDER BY calls DESC, s.name_en LIMIT ${STOP_NAMES}`,
      [contains, contains, contains],
    )
    if (names.length) {
      const [calls] = await db.query(
        `SELECT s.co AS stopCo, s.stop_id AS stopId, s.name_en AS nameKey, ${named(lang, 's.name')} AS name, s.lat, s.lng,
           ${variantColumns(lang)}
         FROM stops s
         JOIN route_stops rs ON rs.co = s.co AND rs.stop_id = s.stop_id
         JOIN routes r ON r.co = rs.co AND r.route = rs.route AND r.bound = rs.bound
           AND r.service_type = rs.service_type
         WHERE s.name_en IN (?) AND s.lat IS NOT NULL AND ${notCtbDuplicate} ORDER BY s.stop_id`,
        [names.map((n) => n.nameKey)],
      )
      const byName = Map.groupBy(calls, (c) => c.nameKey)
      const seen = new Set(routes.map(variantKey))
      const picked = []
      for (const { nameKey } of names) {
        const here = byName.get(nameKey)
        stops.push(...stopsNamed([...here]))

        const unique = new Map(here.map((c) => [variantKey(c), c]))
        const fresh = [...unique.values()].filter((c) => !seen.has(variantKey(c)))
        for (const c of fresh.sort(compareVariants).slice(0, VIA_PER_STOP)) {
          seen.add(variantKey(c))
          picked.push(c)
        }
      }

      // A route that calls at several matching stops names all of them.
      const callsAt = Map.groupBy(calls, variantKey)
      for (const c of picked) {
        const here = new Set(callsAt.get(variantKey(c)).map((x) => x.nameKey))
        const via = names
          .filter((n) => here.has(n.nameKey))
          .map((n) => n.name)
          .join(', ')
        const { co, route, bound, serviceType, origin, destination, operator } = c
        routes.push({ co, route, bound, serviceType, origin, destination, operator, via })
      }
    }
  }

  res.json({ routes, stops: stops.slice(0, MAX_STOPS) })
})

// Apart from the main search, so a slow outside service never holds back routes and stops.
router.get('/places', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  if (q.length < 2) return res.json({ places: [] })
  const db = req.app.locals.db
  const [[route]] = await db.query('SELECT COUNT(*) AS n FROM routes WHERE LOWER(route) = ?', [
    q.toLowerCase(),
  ])
  if (route.n) return res.json({ places: [] })
  const lat = Number(req.query.lat || NaN)
  const lng = Number(req.query.lng || NaN)
  const near = Math.abs(lat) < 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined
  try {
    res.json({ places: await findPlaces(db, q, near, langOf(req)) })
  } catch (err) {
    console.error(err)
    res.json({ places: [], placesError: true })
  }
})

router.get('/addresses', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  if (q.length < 3) return res.json({ places: [] })
  try {
    res.json({ places: await findAddresses(q, langOf(req)) })
  } catch (err) {
    console.error(err)
    res.json({ places: [], placesError: true })
  }
})
