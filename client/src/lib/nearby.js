import { targetKey, variantKey } from '../api/eta.js'

export function groupByRoute(stops) {
  const cards = new Map()
  for (const { routes, ...stop } of [...stops].sort((a, b) => a.distance - b.distance)) {
    for (const route of routes) {
      const key = variantKey(route)
      if (!cards.has(key)) {
        cards.set(key, { ...route, variantKey: key, stopId: stop.stopId, stop })
      }
    }
  }
  return [...cards.values()]
}

// Times that haven't loaded yet don't count as "no bus", so cards don't jump down while loading.
const idle = (card, etasByKey) => {
  const etas = etasByKey.get(targetKey(card))
  return etas !== undefined && !etas.some((e) => e.eta)
}

export function sortCards(cards, etasByKey, mode, visits = {}) {
  const seen = (card) => visits[card.variantKey] ?? 0
  const next = (card) => {
    const eta = etasByKey.get(targetKey(card))?.find((e) => e.eta)
    return eta ? Date.parse(eta.eta) : Number.MAX_SAFE_INTEGER
  }
  return [...cards].sort(
    (a, b) =>
      idle(a, etasByKey) - idle(b, etasByKey) ||
      seen(b) - seen(a) ||
      (mode === 'soonest' ? next(a) - next(b) : 0) ||
      a.stop.distance - b.stop.distance,
  )
}

// KMB reports one bus under every service type that shares a stop.
export function dropRepeats(cards, etasByKey) {
  const times = (card) =>
    etasByKey
      .get(targetKey(card))
      ?.map((e) => e.eta)
      .filter(Boolean)
      .join()
  const siblings = Map.groupBy(cards, (c) => `${c.co}|${c.route}|${c.bound}|${c.destination}`)

  return cards.filter((card) => {
    const mine = times(card)
    if (mine === undefined) return true
    const group = siblings.get(`${card.co}|${card.route}|${card.bound}|${card.destination}`)
    return !group.some((other) => {
      if (other === card) return false
      const theirs = times(other)
      if (!theirs) return false
      return !mine || (mine === theirs && other.serviceType < card.serviceType)
    })
  })
}

// Where you are is drawn by the map itself, so only a chosen place gets a dot here.
export function nearbyDots(place, stops, hovered = null) {
  const marked = place
    ? [
        {
          key: 'place',
          label: place.name,
          kind: 'end',
          lat: Number(place.lat),
          lng: Number(place.lng),
        },
      ]
    : []
  return [
    ...marked,
    ...[...stops]
      .sort((a, b) => a.distance - b.distance)
      .map((stop) => {
        const key = `${stop.co}|${stop.stopId}`
        return { key, lat: stop.lat, lng: stop.lng, label: stop.name, focused: hovered === key }
      }),
  ]
}
