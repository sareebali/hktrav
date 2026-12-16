import { Router } from 'express'

const router = Router()
export default router

function point(lat, lng) {
  const p = { lat: Number(lat || NaN), lng: Number(lng || NaN) }
  return Math.abs(p.lat) < 90 && Math.abs(p.lng) <= 180 ? p : null
}

router.get('/', async (req, res) => {
  const { fromLat, fromLng, toLat, toLng, sort = 'time' } = req.query
  const from = point(fromLat, fromLng)
  const to = point(toLat, toLng)
  if (!from || !to || !['time', 'fare', 'stops'].includes(sort)) {
    return res.status(400).json({ error: 'Invalid journey request' })
  }
  const planner = await req.app.locals.planner()
  res.json({ journeys: planner.plan({ from, to, sort }) })
})
