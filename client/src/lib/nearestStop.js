const LIMIT = 1500

// Flat-earth distance is plenty accurate within a kilometre or two.
export function metres(a, b) {
  const x = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(b.lat - a.lat, x) * 111320
}

export function nearestStop(stops, coords) {
  if (!coords) return null
  let seq = null
  let best = LIMIT
  for (const stop of stops) {
    if (stop.lat === null) continue
    const distance = metres(coords, stop)
    if (distance <= best) {
      best = distance
      seq = stop.seq
    }
  }
  return seq
}
