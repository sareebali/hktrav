import { Router } from 'express'

const router = Router()
const AHEAD = 8 * 24 * 3600 * 1000
export default router

function point(lat, lng) {
  const p = { lat: Number(lat || NaN), lng: Number(lng || NaN) }
  return Math.abs(p.lat) < 90 && Math.abs(p.lng) <= 180 ? p : null
}

router.get('/', async (req, res) => {
  const { fromLat, fromLng, toLat, toLng, at } = req.query
  const from = point(fromLat, fromLng)
  const to = point(toLat, toLng)
  const now = Date.now()
  const when = at === undefined ? now : Number(at)
  // Timetables repeat, so an earlier time today is as good to plan for as a later one.
  const sensible = Math.abs(when - now) <= AHEAD
  if (!from || !to || !sensible) {
    return res.status(400).json({ error: 'Invalid journey request' })
  }
  const planner = await req.app.locals.planner()
  res.json(planner.plan({ from, to, now: when }))
})
