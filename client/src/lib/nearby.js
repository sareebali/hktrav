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

export function sortCards(cards, etasByKey, mode) {
  const next = (card) => {
    const eta = etasByKey.get(targetKey(card))?.find((e) => e.eta)
    return eta ? Date.parse(eta.eta) : Number.MAX_SAFE_INTEGER
  }
  return [...cards].sort(
    (a, b) =>
      (mode === 'soonest' ? next(a) - next(b) : 0) || a.stop.distance - b.stop.distance,
  )
}
