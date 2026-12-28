import { awayFromLocality, landmarkName, outsideItsArea } from '../lib/areas.js'

// Overture holds many pins people dropped for a landmark from wherever they were: "Ocean Park"
// in Sha Tin, Tsuen Wan and Tai Po. A landmark is in one place, and its own parts ("Ocean Park
// Tower", "海洋公園後門") sit around it, so the pins far from that crowd are wrong. Shops are
// left alone, since a chain has branches everywhere, and so are trails, hills and country parks,
// which really do spread for kilometres.
const LANDMARKS = new Set([
  'amusement_attraction',
  'amusement_park',
  'animal_attraction',
  'aquarium',
  'beach',
  'campground',
  'garden',
  'historic_site',
  'lake',
  'monument',
  'museum',
  'park',
  'public_plaza',
  'science_attraction',
  'stadium_arena',
  'zoo',
])
// Kinds that are one spot, so a name tying them to a small place says where they must be.
const PINNED = new Set([...LANDMARKS, 'buddhist_place_of_worship', 'mountain', 'public_fountain'])
// Overture files country parks under parks, though they cover whole hillsides.
const SPREAD = /country park|郊野公園/i
const CROWD = 1500
const FAR = 3000
const MIN_CROWD = 3

const metres = (a, b) => {
  const x = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(b.lat - a.lat, x) * 111320
}

const squash = (text) => text.toLowerCase().replace(/[^a-z0-9⺀-鿿豈-﫿]/g, '')
// Shorter English is usually what is left once a Chinese name is taken out, like "8號冰室" as "8".
const SHORTEST = 4
const englishKey = (name) => {
  const key = name && squash(landmarkName(name) || name)
  return key && key.length >= SHORTEST && /[a-z]/.test(key) ? key : null
}
const chineseKey = (zh) => zh && squash(zh.replace(/[A-Za-z]/g, '')).replace(/^香港/, '')

// The names one landmark goes by: its English name without areas, and its Chinese name
// without "香港" in front.
function keys({ name, zh }) {
  const found = []
  if (SPREAD.test(name ?? '') || SPREAD.test(zh ?? '')) return found
  const english = englishKey(name)
  if (english) found.push(`en:${english}`)
  const chinese = chineseKey(zh)
  if (chinese && chinese.length > 1) found.push(`zh:${chinese}`)
  return found
}

// The places going by each name. A place with an English and a Chinese name is in both groups,
// and each is judged apart, so one place cannot tie two unrelated names together.
function groups(places) {
  const byKey = new Map()
  for (const place of places) {
    for (const key of keys(place)) byKey.set(key, [...(byKey.get(key) ?? []), place])
  }
  return byKey
}

// Every place by the start of its name, to find a landmark's parts quickly.
function byName(places) {
  const index = places
    .flatMap((p) => [
      [`en:${squash(p.name ?? '')}`, p],
      [`zh:${chineseKey(p.zh) ?? ''}`, p],
    ])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return (prefix) => {
    let low = 0
    let high = index.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (index[mid][0] < prefix) low = mid + 1
      else high = mid
    }
    const found = []
    for (let i = low; i < index.length && index[i][0].startsWith(prefix); i++) {
      if (index[i][0] !== prefix) found.push(index[i][1])
    }
    return found
  }
}

// Besides its own pins, a landmark's parts and its pins under its other name say where it is.
function strays(key, group, { partsOf, byKey }) {
  const members = new Set(group)
  const otherNames = group.flatMap(keys).filter((k) => k !== key)
  const support = [key, ...otherNames].flatMap((k) => [...partsOf(k), ...(byKey.get(k) ?? [])])
  const around = [...group, ...new Set(support.filter((p) => !members.has(p)))]
  const crowd = (p) => around.filter((q) => metres(p, q) <= CROWD).length
  const centre = group.reduce((a, b) => (crowd(b) > crowd(a) ? b : a))
  const size = crowd(centre)
  const own = group.filter((p) => metres(p, centre) <= CROWD).length
  const away = group.filter((p) => metres(p, centre) > FAR)
  // A second crowd half as big elsewhere means the name is shared, not misplaced.
  if (size < MIN_CROWD || own < 2 || away.some((p) => crowd(p) * 2 > size)) return []
  return away
}

const misplaced = (p) =>
  (p.name && outsideItsArea(p.name, p)) ||
  (PINNED.has(p.kind) &&
    ![p.name, p.zh].some((n) => n && SPREAD.test(n)) &&
    [p.name, p.zh].some((n) => n && awayFromLocality(n, p)))

export function dropStrays(places) {
  const placed = places.filter((p) => !misplaced(p))
  const partsOf = byName(placed)
  const landmarks = placed.filter((p) => LANDMARKS.has(p.kind))
  const byKey = groups(landmarks)
  const wrong = new Set(
    [...byKey].flatMap(([key, group]) => strays(key, group, { partsOf, byKey })),
  )
  return placed.filter((p) => !wrong.has(p))
}
