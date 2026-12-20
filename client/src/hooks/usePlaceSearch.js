import { useEffect, useState } from 'react'
import { useApi } from './useApi.js'

const PAUSE = 250
const SAME_PLACE = 0.0008

// Places by name, then street addresses, which come from a slower service and are not waited for.
export function usePlaceSearch(text, near) {
  const q = text.trim()
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q), PAUSE)
    return () => clearTimeout(timer)
  }, [q])

  const typed = encodeURIComponent(query)
  const bias = near ? `&lat=${near.lat}&lng=${near.lng}` : ''
  const places = useApi(query.length >= 2 ? `/api/search/places?q=${typed}${bias}` : null)
  const streets = useApi(query.length >= 3 ? `/api/search/addresses?q=${typed}` : null)
  const current = query === q

  const found = current ? (places.data?.places ?? []) : []
  for (const address of current ? (streets.data?.places ?? []) : []) {
    const same = (p) =>
      p.name.toLowerCase() === address.name.toLowerCase() &&
      Math.abs(p.lat - address.lat) + Math.abs(p.lng - address.lng) < SAME_PLACE
    if (!found.some(same)) found.push(address)
  }
  const failed = (lookup) => Boolean(lookup.error || lookup.data?.placesError)
  return {
    places: found,
    waiting: q.length >= 2 && (!current || places.loading),
    failed: current && failed(places) && (query.length < 3 || failed(streets)),
  }
}

// "fast_food_restaurant" reads as "Fast food restaurant".
export const describe = (kind) =>
  kind && kind !== 'address' && kind !== 'place'
    ? kind[0].toUpperCase() + kind.slice(1).replace(/_/g, ' ')
    : ''
