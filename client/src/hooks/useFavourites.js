import { useCallback, useEffect, useState } from 'react'
import { isList, load, save } from '../lib/storage.js'

const KEY = 'favourites:v1'
// Early ids had no stop position, so the same stop would be offered for saving again.
const upgrade = (item) =>
  item.seq != null && item.id?.split('|').length === 5
    ? { ...item, id: `${item.id}|${item.seq}` }
    : item

const read = () => {
  const items = load(KEY, [], isList)
    .filter((i) => typeof i.id === 'string' && typeof i.operator === 'string')
    .map(upgrade)
  return [...new Map(items.map((i) => [i.id, i])).values()]
}

export function useFavourites() {
  const [items, setItems] = useState(read)

  useEffect(() => {
    const sync = (e) => e.key === KEY && setItems(read())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const update = useCallback((change) => {
    const next = change(read())
    save(KEY, next)
    setItems(next)
  }, [])

  return {
    items,
    has: (id) => items.some((i) => i.id === id),
    add: (item) => update((list) => (list.some((i) => i.id === item.id) ? list : [...list, item])),
    remove: (id) => update((list) => list.filter((i) => i.id !== id)),
    move: (id, delta) =>
      update((list) => {
        const from = list.findIndex((i) => i.id === id)
        const to = from + delta
        if (from < 0 || to < 0 || to >= list.length) return list
        const next = [...list]
        next.splice(to, 0, ...next.splice(from, 1))
        return next
      }),
  }
}
