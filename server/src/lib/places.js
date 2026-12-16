const TTL = 24 * 3600 * 1000
const MAX = 500
const cache = new Map()

function toPlace({ Address }) {
  const { EngPremisesAddress: eng = {}, GeospatialInformation: geo } = Address.PremisesAddress
  const { EngStreet: street, EngEstate: estate, EngDistrict: district } = eng
  const road = [street?.BuildingNoFrom, street?.StreetName].filter(Boolean).join(' ')
  const name = eng.BuildingName || estate?.EstateName || road
  const address = [road !== name && road, district?.DcDistrict].filter(Boolean).join(', ')
  return { name, address, lat: Number(geo.Latitude), lng: Number(geo.Longitude) }
}

export async function findPlaces(text) {
  const key = text.toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.places

  const res = await fetch(`https://www.als.gov.hk/lookup?q=${encodeURIComponent(text)}&n=10`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) throw new Error(`address lookup ${res.status}`)
  const places = ((await res.json()).SuggestedAddress ?? [])
    .map(toPlace)
    .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 5)

  cache.delete(key)
  cache.set(key, { at: Date.now(), places })
  if (cache.size > MAX) cache.delete(cache.keys().next().value)
  return places
}
