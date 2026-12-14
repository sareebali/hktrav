import { useState } from 'react'

const KEY = 'recent:v1'

export function useRecentSearches() {
  const [items, setItems] = useState(() => JSON.parse(localStorage.getItem(KEY)) ?? [])

  const save = (next) => {
    localStorage.setItem(KEY, JSON.stringify(next))
    setItems(next)
  }
  const add = (item) => save([item, ...items.filter((i) => i.key !== item.key)].slice(0, 8))

  return { items, add, clear: () => save([]) }
}
