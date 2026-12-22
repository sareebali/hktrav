import { variantKey } from '../api/eta.js'
import { useApi } from './useApi.js'

// Saved buses keep the names they had when saved; this gives them in the language chosen now.
export function useLocalNames(items) {
  const stops = [...new Set(items.map((i) => `${i.co}|${i.stopId}`))]
  const routes = [...new Set(items.map(variantKey))]
  const path = items.length
    ? `/api/names?stops=${encodeURIComponent(stops.join())}&routes=${encodeURIComponent(routes.join())}`
    : null
  const { data } = useApi(path)
  if (!data?.routes || !data.stops) return items
  return items.map((i) => ({
    ...i,
    destination: data.routes[variantKey(i)] ?? i.destination,
    stopName: data.stops[`${i.co}|${i.stopId}`] ?? i.stopName,
  }))
}
