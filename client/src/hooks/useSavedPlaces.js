import { useState } from 'react'
import { load, save as store } from '../lib/storage.js'

const KEY = 'places:v1'

export function useSavedPlaces() {
  const [places, setPlaces] = useState(() => load(KEY, [], Array.isArray))

  const update = (next) => {
    store(KEY, next)
    setPlaces(next)
  }

  return {
    places,
    save: (place) => update([...places.filter((p) => p.label !== place.label), place]),
    remove: (label) => update(places.filter((p) => p.label !== label)),
  }
}
