import { useEffect, useState } from 'react'
import { apiGet } from '../api/client.js'
import { isList, load, save } from '../lib/storage.js'

const KEY = 'routes:v3'
const DAY = 24 * 60 * 60 * 1000

export function useRouteList() {
  const [cache, setCache] = useState(() => load(KEY, null, (c) => isList(c.routes)))

  useEffect(() => {
    if (cache && Date.now() - cache.at < DAY) return
    apiGet('/api/routes').then(
      (routes) => {
        const next = { at: Date.now(), routes }
        save(KEY, next)
        setCache(next)
      },
      // Server search still works without the local list.
      () => {},
    )
  }, [cache])

  return cache?.routes ?? []
}
