// Areas people tack on to a place's name: "Ocean Park, HK", "Cheung Sha Beach, Lantau Island".
const AREA =
  '(hong\\s*kong( island)?|hk( island)?|kowloon|new territories|lantau( islands?)?|causeway bay|central|wan chai|tsim sha tsui|tst|mong kok)'
const ONLY_AREAS = new RegExp(`^${AREA}(\\s+${AREA})*$`)
const TRAILING_AREAS = new RegExp(`(\\s*[-–—|]?\\s+${AREA})+$`)

// Rough outlines of the areas big enough that a pin outside one is plainly wrong.
const BOXES = [
  { name: /\blantau\b/, lat: [22.19, 22.36], lng: [113.82, 114.06] },
  { name: /\b(hk|hong\s*kong) island\b/, lat: [22.19, 22.295], lng: [114.11, 114.27] },
  { name: /\bkowloon\b/, lat: [22.28, 22.36], lng: [114.13, 114.24] },
]

const lower = (name) =>
  name
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim()

// The landmark a name points at once the areas are taken off it, or false when it names no area.
// "Ocean Park, HK Island" is Ocean Park; "Brew Bar, Shop 3" is a shop's own name.
export function landmarkName(name) {
  const full = lower(name)
  const [head, ...rest] = full.split(',')
  const tail = rest.join(',').trim()
  const base = tail && ONLY_AREAS.test(tail) ? head.trim() : full
  const bare = base.replace(TRAILING_AREAS, '').trim()
  return bare !== full && bare
}

// True when a name says it is in an area and the pin is nowhere near it.
export function outsideItsArea(name, { lat, lng }) {
  const full = lower(name)
  const tail = full.split(',').slice(1).join(',')
  const end = full.match(TRAILING_AREAS)?.[0] ?? ''
  const said = `${tail} ${end}`
  const box = BOXES.find((b) => b.name.test(said))
  if (!box) return false
  return lat < box.lat[0] || lat > box.lat[1] || lng < box.lng[0] || lng > box.lng[1]
}

// Small places a landmark's name ties it to, drawn wide enough for everything that goes by the
// name: Ngong Ping 360 starts down in Tung Chung. Only names that mean one place are here; there
// are other Ngong Pings in Sai Kung and Ma On Shan, so Lantau's is known by its Buddha, its
// monastery, its village or its cable car.
const LOCALITIES = [
  { name: /\bshek[\s-]?o\b|石澳/i, lat: [22.2, 22.26], lng: [114.225, 114.27] },
  { name: /repulse bay|淺水灣|浅水湾/i, lat: [22.225, 22.255], lng: [114.18, 114.21] },
  {
    name: /big buddha|tian tan buddha|po lin|ngong ping (360|village)|天壇大佛|天坛大佛|寶蓮|宝莲|昂坪(360|市集|村)/i,
    lat: [22.245, 22.295],
    lng: [113.895, 113.95],
  },
]

// True when a name ties a place to a small part of Hong Kong and the pin is outside it.
// A street named after a place runs a long way from it.
const STREET = /\b(road|rd|street|st|drive)\b|道|路|街/i

export function awayFromLocality(name, { lat, lng }) {
  if (STREET.test(name)) return false
  const box = LOCALITIES.find((b) => b.name.test(name))
  if (!box) return false
  return lat < box.lat[0] || lat > box.lat[1] || lng < box.lng[0] || lng > box.lng[1]
}
