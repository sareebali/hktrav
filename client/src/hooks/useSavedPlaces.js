import { useState } from 'react'
import { isList, load, save as store } from '../lib/storage.js'

const KEY = 'places:v1'

export function useSavedPlaces() {
  const [places, setPlaces] = useState(() => load(KEY, [], isList))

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
