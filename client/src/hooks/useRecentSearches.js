import { useState } from 'react'
import { isList, load, save } from '../lib/storage.js'

const KEY = 'recent:v1'

export function useRecentSearches() {
  const [items, setItems] = useState(() => load(KEY, [], isList))

  const update = (next) => {
    save(KEY, next)
    setItems(next)
  }
  const add = (item) => update([item, ...items.filter((i) => i.key !== item.key)].slice(0, 8))

  return {
    items,
    add,
    remove: (key) => update(items.filter((i) => i.key !== key)),
    clear: () => update([]),
  }
}
