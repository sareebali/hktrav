const TTL = 24 * 3600 * 1000
const MAX = 500
const LIMIT = 8
const SAME_PLACE = 80
const HONG_KONG = '113.82,22.15,114.44,22.57'
// Stops and station exits are not where people say they are going.
const SKIP = new Set(['bus_stop', 'subway_entrance', 'platform', 'stop_position'])
const cache = new Map()

const english = (text) =>
  text
    ?.replace(/[⺀-鿿豈-﫿＀-￯]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const metres = (a, b) => {
  const y = (a.lat - b.lat) * 111320
  const x = (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(x, y)
}

function toAddress({ Address }) {
  const { EngPremisesAddress: eng = {}, GeospatialInformation: geo } = Address.PremisesAddress
  const { EngStreet: street, EngEstate: estate, EngDistrict: district } = eng
  const road = [street?.BuildingNoFrom, street?.StreetName].filter(Boolean).join(' ')
  const name = eng.BuildingName || estate?.EstateName || road
  const address = [road !== name && road, district?.DcDistrict].filter(Boolean).join(', ')
  return { name, address, lat: Number(geo.Latitude), lng: Number(geo.Longitude), kind: 'address' }
}

// Landmarks come from Photon, a search over OpenStreetMap run by Komoot.
function toLandmark({ properties: p, geometry }) {
  const [lng, lat] = geometry.coordinates
  const address = [english(p.street), english(p.district)].filter(Boolean).join(', ')
  return { name: english(p.name), address, lat, lng, kind: p.osm_value }
}

async function landmarks(text, near) {
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : ''
  const res = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=${LIMIT}&lang=en&bbox=${HONG_KONG}${bias}`,
    { signal: AbortSignal.timeout(4000) },
  )
  if (!res.ok) throw new Error(`landmark lookup ${res.status}`)
  return ((await res.json()).features ?? [])
    .filter(({ properties: p }) => p.state === 'Hong Kong' || p.city === 'Hong Kong')
    .filter(({ properties: p }) => !SKIP.has(p.osm_value))
    .map(toLandmark)
    .slice(0, LIMIT - 2)
}

async function addresses(text) {
  const res = await fetch(`https://www.als.gov.hk/lookup?q=${encodeURIComponent(text)}&n=10`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  })
  if (!res.ok) throw new Error(`address lookup ${res.status}`)
  return ((await res.json()).SuggestedAddress ?? []).map(toAddress)
}

export async function findPlaces(text, near) {
  const key = `${text.toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.places

  const found = await Promise.allSettled([landmarks(text, near), addresses(text)])
  if (found.every((f) => f.status === 'rejected')) throw found[0].reason
  const places = []
  for (const place of found.flatMap((f) => f.value ?? [])) {
    if (!place.name || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) continue
    const same = (p) =>
      p.name.toLowerCase() === place.name.toLowerCase() && metres(p, place) < SAME_PLACE
    if (!places.some(same)) places.push(place)
  }
  places.splice(LIMIT)
  // A reply missing one service is not worth keeping for a day.
  if (found.some((f) => f.status === 'rejected')) return places

  cache.delete(key)
  cache.set(key, { at: Date.now(), places })
  if (cache.size > MAX) cache.delete(cache.keys().next().value)
  return places
}
