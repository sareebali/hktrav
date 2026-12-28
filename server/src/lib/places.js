import { landmarkName } from './areas.js'
import { inSimplified } from './chinese.js'
import { CJK, english } from './english.js'

const TTL = 24 * 3600 * 1000
const MAX = 500
const LIMIT = 8
const OURS = 6
const SAME_PLACE = 150
const ELSEWHERE = 1000
const HONG_KONG = '113.82,22.15,114.44,22.57'
// Stops and station exits are not where people say they are going, unless nothing else is.
const SKIP = new Set(['bus_stop', 'subway_entrance', 'platform', 'stop_position'])
const landmarkCache = new Map()
const addressCache = new Map()

const metres = (a, b) => {
  const y = (a.lat - b.lat) * 111320
  const x = (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(x, y)
}
const like = (text) => text.replace(/[\\%_]/g, '\\$&')

function remember(cache, key, value) {
  cache.delete(key)
  cache.set(key, { at: Date.now(), value })
  if (cache.size > MAX) cache.delete(cache.keys().next().value)
}
const recall = (cache, key) => {
  const hit = cache.get(key)
  return hit && Date.now() - hit.at < TTL ? hit.value : undefined
}

// Overture names carry stray symbols ("@ Ocean Park, HK㊙"); a name starts at its first letter.
const tidyName = (name) =>
  name
    .replace(/[㈀-㏿]/g, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim()

// "Victoria Peak Trail" and "Victoria Peak Trail Hong Kong" are one place.
const sameName = (name) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/hongkong$/, '')

// One of each place, in the order found.
function merge(found) {
  const places = []
  for (const place of found) {
    if (!place.name || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) continue
    // A chain's branches can be close together; a landmark pinned twice is still one landmark.
    const apart = landmarkName(place.name) ? ELSEWHERE : SAME_PLACE
    const same = (p) => sameName(p.name) === sameName(place.name) && metres(p, place) < apart
    if (!places.some(same)) places.push(place)
  }
  return places.slice(0, LIMIT)
}

// Overture's places, imported into our own table. Spaces and punctuation are ignored, so
// "chung king mansion" finds Chungking Mansions.
async function ourPlaces(db, text, near, lang) {
  const chinese = lang !== 'en'
  const squashed = text.toLowerCase().replace(chinese ? /[^a-z0-9⺀-鿿豈-﫿]/g : /[^a-z0-9]/g, '')
  if (!squashed) return []
  const word = like(text.toLowerCase().trim())
  const closest = near ? 'POW(lat - ?, 2) + POW((lng - ?) * 0.92, 2)' : '-confidence'
  // Someone reading Chinese may still type an English name, so both are looked at.
  const match = chinese ? '(squashed_zh LIKE ? OR squashed LIKE ?)' : 'squashed LIKE ?'
  // "The Peak" is what someone typing "peak" means, and a landmark is pinned many times over,
  // where a building that shares its name is pinned once. Pins are counted by English name,
  // which is indexed.
  const column = chinese ? 'squashed_zh' : 'squashed'
  const exact = `${column} IN (?, ?)`
  const [rows] = await db.query(
    `SELECT name, name_zh, kind, address, address_zh, lat, lng,
       (SELECT COUNT(*) FROM places same
         WHERE same.squashed <> '' AND same.squashed = places.squashed) AS copies
     FROM places WHERE ${match}
     ORDER BY ${exact} DESC,
       IF(${exact} AND squashed <> '', copies, 0) DESC,
       ${column} LIKE ? DESC,
       (LOWER(${chinese ? 'COALESCE(name_zh, name)' : 'name'}) LIKE ? OR
        LOWER(${chinese ? 'COALESCE(name_zh, name)' : 'name'}) LIKE ?) DESC, ${closest}
     LIMIT ${OURS}`,
    [
      ...(chinese ? [`%${like(squashed)}%`] : []),
      `%${like(squashed)}%`,
      squashed,
      `the${squashed}`,
      squashed,
      `the${squashed}`,
      `${like(squashed)}%`,
      `${word}%`,
      `% ${word}%`,
      ...(near ? [near.lat, near.lng] : []),
    ],
  )
  return rows.map((r) => ({
    name: tidyName((chinese && r.name_zh) || r.name),
    english: r.name,
    address: addressIn(chinese, r),
    lat: Number(r.lat),
    lng: Number(r.lng),
    kind: r.kind,
    copies: r.copies,
  }))
}

// Under a Chinese name an English address only helps when it is a street, not just "Kowloon".
function addressIn(chinese, r) {
  if (!chinese || !r.name_zh) return r.address ?? ''
  return r.address_zh || (/\d/.test(r.address ?? '') ? r.address : '')
}

// OpenStreetMap writes many Hong Kong names in both languages, "尖沙咀 Tsim Sha Tsui".
function chineseName(text) {
  if (!text || !CJK.test(text)) return text
  const cut = text.search(/(?<=[^\sA-Za-z])\s+[A-Za-z]/)
  return (cut > 0 ? text.slice(0, cut) : text).trim()
}

const words = (name) =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort()
    .join(' ')

// Overture pins some places it could not locate, often in Central. When OpenStreetMap has the
// same name somewhere else and ours is not one branch of a chain, OpenStreetMap's is believed.
// A landmark's name with an area added is not a chain, so that is believed however many there are.
function misplaced(place, osm) {
  if (!place.english) return false
  const bare = landmarkName(place.english)
  if (place.copies !== 1 && !bare) return false
  const ours = [place.english, bare].filter(Boolean).map(words)
  const named = (l) =>
    [l.english, landmarkName(l.english)].some((n) => n && ours.includes(words(n)))
  const same = osm.filter((l) => l.english && named(l))
  return same.length > 0 && same.every((l) => metres(l, place) > ELSEWHERE)
}

// Photon searches OpenStreetMap; it is run by Komoot.
async function photon(text, near, lang) {
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : ''
  // Without a language Photon gives the names as OpenStreetMap writes them, in Chinese and English.
  const wording = lang === 'en' ? '&lang=en' : ''
  const res = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=${LIMIT}${wording}&bbox=${HONG_KONG}${bias}`,
    { signal: AbortSignal.timeout(3000) },
  )
  if (!res.ok) throw new Error(`landmark lookup ${res.status}`)
  const shown = lang === 'en' ? english : chineseName
  return (
    ((await res.json()).features ?? [])
      // Named "香港 Hong Kong" when no language is asked for.
      .filter(({ properties: p }) => [p.state, p.city].some((n) => n?.includes('Hong Kong')))
      .map(({ properties: p, geometry }) => ({
        name: shown(p.name),
        english: english(p.name),
        address: [shown(p.street), shown(p.district)]
          .filter(Boolean)
          .join(lang === 'en' ? ', ' : ' '),
        lat: geometry.coordinates[1],
        lng: geometry.coordinates[0],
        kind: p.osm_value,
      }))
  )
}

async function landmarks(text, near, lang) {
  const spot = near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''
  const key = `${lang}|${text.toLowerCase()}|${spot}`
  const known = recall(landmarkCache, key)
  if (known) return known

  let found = await photon(text, near, lang)
  // Names are often written as one word ("Chungking") and typed as two.
  if (found.length < 3 && /\s/.test(text)) {
    found = found.concat(await photon(text.replace(/\s+/g, ''), near, lang))
  }
  const named = new Set(found.filter((p) => !SKIP.has(p.kind)).map((p) => p.name.toLowerCase()))
  const entrances = new Set()
  found = found.flatMap((p) => {
    if (!SKIP.has(p.kind)) return [p]
    const name = p.name.toLowerCase()
    if (named.has(name) || entrances.has(name)) return []
    entrances.add(name)
    return [{ ...p, kind: 'place' }]
  })
  remember(landmarkCache, key, found)
  return found
}

async function lookupPlaces(db, text, near, lang) {
  const [own, outside] = await Promise.allSettled([
    ourPlaces(db, text, near, lang),
    landmarks(text, near, lang),
  ])
  for (const result of [own, outside]) {
    if (result.status === 'rejected') console.error(result.reason)
  }
  const osm = outside.value ?? []
  const kept = (own.value ?? []).filter((place) => !misplaced(place, osm))
  const places = merge([...kept, ...osm])
  for (const place of places) {
    delete place.copies
    delete place.english
  }
  if (!places.length && [own, outside].some((r) => r.status === 'rejected')) {
    throw new Error('place lookup failed')
  }
  return places
}

function toAddress({ Address }, lang) {
  const {
    EngPremisesAddress: eng = {},
    ChiPremisesAddress: chi,
    GeospatialInformation: geo,
  } = Address.PremisesAddress
  let name, address
  if (lang !== 'en' && chi) {
    const { ChiStreet: street, ChiEstate: estate, ChiDistrict: district } = chi
    const road = street?.StreetName
      ? `${street.StreetName}${street.BuildingNoFrom ?? ''}${street.BuildingNoFrom ? '號' : ''}`
      : ''
    name = chi.BuildingName || estate?.EstateName || road
    address = [road !== name && road, district?.DcDistrict].filter(Boolean).join(' ')
  } else {
    const { EngStreet: street, EngEstate: estate, EngDistrict: district } = eng
    const road = [street?.BuildingNoFrom, street?.StreetName].filter(Boolean).join(' ')
    name = eng.BuildingName || estate?.EstateName || road
    address = [road !== name && road, district?.DcDistrict].filter(Boolean).join(', ')
  }
  return { name, address, lat: Number(geo.Latitude), lng: Number(geo.Longitude), kind: 'address' }
}

// Street addresses from the government's lookup, which is slower, so they are asked for apart.
async function lookupAddresses(text, lang) {
  const key = `${lang}|${text.toLowerCase()}`
  const known = recall(addressCache, key)
  if (known) return known
  const res = await fetch(`https://www.als.gov.hk/lookup?q=${encodeURIComponent(text)}&n=10`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error(`address lookup ${res.status}`)
  const places = merge(((await res.json()).SuggestedAddress ?? []).map((a) => toAddress(a, lang)))
  remember(addressCache, key, places)
  return places
}

// Simplified uses the traditional lookups, which hold the names as written.
export const findPlaces = (db, text, near, lang = 'en') =>
  lang === 'sc'
    ? inSimplified((q) => lookupPlaces(db, q, near, 'tc'), text)
    : lookupPlaces(db, text, near, lang)

export const findAddresses = (text, lang = 'en') =>
  lang === 'sc' ? inSimplified((q) => lookupAddresses(q, 'tc'), text) : lookupAddresses(text, lang)
