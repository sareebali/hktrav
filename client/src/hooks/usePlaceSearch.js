import { useEffect, useState } from 'react'
import { useApi } from './useApi.js'
import { kindName } from '../i18n/index.js'

const PAUSE = 250
const SAME_PLACE = 0.0008
// Words that name a kind of place rather than the place, so a match without them still counts.
const GENERIC = new Set([
  ...['the', 'of', 'and', 'hk', 'hong', 'kong'],
  ...['building', 'bldg', 'tower', 'centre', 'center', 'house', 'block'],
  ...['road', 'rd', 'street', 'st'],
])
const squash = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '')

// The search services match loosely: "hkust shaw building" also brings back Runme Shaw Building
// at HKU. Once a place has every word typed, places missing one are left out.
function rank(places, text) {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !GENERIC.has(w))
  if (!words.length) return places
  const scored = places.map((place) => {
    const about = squash(`${place.name} ${place.address}`)
    return { place, score: words.filter((w) => about.includes(w)).length }
  })
  const best = Math.max(0, ...scored.map((s) => s.score))
  return scored
    .filter((s) => best < words.length || s.score === best)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.place)
}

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
    places: rank(found, query),
    waiting: q.length >= 2 && (!current || places.loading),
    failed: current && failed(places) && (query.length < 3 || failed(streets)),
  }
}

// "fast_food_restaurant" reads as "Fast food restaurant", or its Chinese name.
export const describe = (kind) => {
  if (!kind || kind === 'address' || kind === 'place') return ''
  return kindName(kind) ?? kind[0].toUpperCase() + kind.slice(1).replace(/_/g, ' ')
}
