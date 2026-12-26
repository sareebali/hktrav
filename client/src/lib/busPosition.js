import { isScheduled } from '../api/eta.js'
import { metres } from './nearestStop.js'

// KMB and Citybus give arrival times, not where the buses are, so a bus is placed back along the
// route by how far it can travel in that time. Hong Kong buses average about 18 km/h, stops included.
const SPEED = 300
const SHOWN = 2
// Once a stop's nearest point is this close, searching further along could only find the
// other side of a loop.
const NEAR = 200
const LOOK_PAST = 1500

const at = ([lat, lng]) => ({ lat, lng })

// Where each stop sits on the path, in order, so a loop's last stop is not found at its first.
export function stopIndexes(path, stops) {
  let from = 0
  return stops.map((stop) => {
    let best = from
    let bestDistance = Infinity
    let past = 0
    for (let i = from; i < path.length; i++) {
      if (i > from) past += metres(at(path[i - 1]), at(path[i]))
      const distance = metres(stop, at(path[i]))
      if (distance < bestDistance) {
        best = i
        bestDistance = distance
        past = 0
      } else if (bestDistance < NEAR && past > LOOK_PAST) break
    }
    from = best
    return best
  })
}

function bearing(a, b) {
  const x = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180)
  return ((Math.atan2(x, b.lat - a.lat) * 180) / Math.PI + 360) % 360
}

function back(path, index, distance) {
  let left = distance
  for (let i = index; i > 0; i--) {
    const to = at(path[i])
    const from = at(path[i - 1])
    const length = metres(from, to)
    if (length >= left) {
      const k = length ? left / length : 0
      return {
        lat: to.lat + (from.lat - to.lat) * k,
        lng: to.lng + (from.lng - to.lng) * k,
        bearing: bearing(from, to),
        waiting: false,
      }
    }
    left -= length
  }
  const start = at(path[0])
  const next = path[1] ? at(path[1]) : start
  return { ...start, bearing: bearing(start, next), waiting: index > 0 || distance > 0 }
}

export function estimateBuses({ path, stops, seq, etas = [], now }) {
  const index = stopIndexes(path, stops)[stops.findIndex((s) => s.seq === seq)]
  if (index === undefined || path.length < 2) return []
  return etas
    .filter((e) => e.eta && !isScheduled(e))
    .slice(0, SHOWN)
    .map((e, n) => {
      const minutes = Math.max((Date.parse(e.eta) - now) / 60000, 0)
      return { key: `bus-${n}`, minutes, ...back(path, index, minutes * SPEED) }
    })
}
