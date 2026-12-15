import { Router } from 'express'
import { compareVariants, variantColumns } from '../lib/variant.js'

const router = Router()
export default router

const like = (text) => text.toLowerCase().replace(/[\\%_]/g, '\\$&')

router.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  if (!q) return res.status(400).json({ error: 'Missing search text' })
  const db = req.app.locals.db
  const long = q.length >= 3

  const [byNumber] = await db.query(
    `SELECT ${variantColumns} FROM routes r WHERE LOWER(r.route) LIKE ?`,
    [`${like(q)}%`],
  )
  let routes = byNumber.sort(compareVariants)
  let stops = []

  if (long) {
    const contains = `%${like(q)}%`
    const [byPlace] = await db.query(
      `SELECT ${variantColumns} FROM routes r
       WHERE (LOWER(r.orig_en) LIKE ? OR LOWER(r.dest_en) LIKE ?) AND LOWER(r.route) NOT LIKE ?`,
      [contains, contains, `${like(q)}%`],
    )
    routes = routes.concat(byPlace.sort(compareVariants))

    const [rows] = await db.query(
      `SELECT co, stop_id AS stopId, name_en AS name, lat, lng FROM stops
       WHERE LOWER(name_en) LIKE ? ORDER BY name_en, co, stop_id LIMIT 100`,
      [contains],
    )
    const unique = new Map(
      rows.map((s) => [`${s.name}|${s.lat?.toFixed(4)}|${s.lng?.toFixed(4)}`, s]),
    )
    stops = [...unique.values()].slice(0, 10)
  }

  res.json({ routes: routes.slice(0, 20), stops })
})
