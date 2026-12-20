// How far a stop may sit from the drawn route, in metres, and still be on it.
const NEAR = 60
const METRES_PER_DEGREE = 111320

// Metres from a point to the segment a-b, on a flat map, which is close enough at this scale.
function away(p, a, b) {
  const k = Math.cos((p.lat * Math.PI) / 180)
  const [ax, ay, bx, by, px, py] = [a[1] * k, a[0], b[1] * k, b[0], p.lng * k, p.lat]
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy
  const t = length ? Math.min(Math.max(((px - ax) * dx + (py - ay) * dy) / length, 0), 1) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * METRES_PER_DEGREE
}

// The first segment from `start` the point is on. A loop passes its first stop twice, and the
// first pass is the one a rider boards at.
function segment(path, point, start) {
  for (let i = start; i < path.length - 1; i++) {
    if (away(point, path[i], path[i + 1]) <= NEAR) return i
  }
  return -1
}

// The route's own line from one stop to the next one ridden to, or null when the stops are not
// on it.
export function between(path, from, to) {
  const first = segment(path, from, 0)
  if (first < 0) return null
  const last = segment(path, to, first)
  if (last < 0) return null
  return [[from.lat, from.lng], ...path.slice(first + 1, last + 1), [to.lat, to.lng]]
}
