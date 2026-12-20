import { Router } from 'express'
import { haversine } from '../lib/geo.js'

const router = Router()
export default router

// The Lands Department's pedestrian network, which knows footbridges and subways.
const SOLVE = 'https://mapapi.hkmapservice.gov.hk/PedRoute/NAServer/route/solve'
const RECOMMENDED = '3'
// Walks in a trip are a few hundred metres; anything longer is a mistake, not a walk.
const LONGEST = 2000
const TTL = 7 * 24 * 3600 * 1000
const MAX = 2000
const cache = new Map()

function point(lat, lng) {
  const p = { lat: Number(lat || NaN), lng: Number(lng || NaN) }
  return Math.abs(p.lat) < 90 && Math.abs(p.lng) <= 180 ? p : null
}

const stop = (name, p) => ({
  attributes: { Name: name },
  geometry: { spatialReference: { latestWkid: 4326 }, x: p.lng, y: p.lat, z: 0 },
})

async function solve(from, to) {
  const params = new URLSearchParams({
    stops: JSON.stringify({ features: [stop('From', from), stop('To', to)] }),
    travelMode: RECOMMENDED,
    directionsLanguage: 'en',
    directionsLengthUnits: 'esriNAUMeters',
    outSR: '4326',
    f: 'json',
  })
  const res = await fetch(`${SOLVE}?${params}`, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`walking routes ${res.status}`)
  const [route] = (await res.json()).routes?.features ?? []
  if (!route) throw new Error('walking routes found no way')
  return {
    path: route.geometry.paths.flat().map(([lng, lat]) => [lat, lng]),
    metres: Math.round(route.attributes.Total_Length),
  }
}

router.get('/', async (req, res) => {
  const from = point(req.query.fromLat, req.query.fromLng)
  const to = point(req.query.toLat, req.query.toLng)
  if (!from || !to) return res.status(400).json({ error: 'Invalid walk' })
  if (haversine(from.lat, from.lng, to.lat, to.lng) > LONGEST) return res.json({ path: null })

  const key = [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(5)).join()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return res.json(hit.walk)
  try {
    const walk = await solve(from, to)
    cache.delete(key)
    cache.set(key, { at: Date.now(), walk })
    if (cache.size > MAX) cache.delete(cache.keys().next().value)
    res.json(walk)
  } catch (err) {
    console.error(err)
    res.json({ path: null })
  }
})
