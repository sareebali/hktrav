import { useEffect, useState } from 'react'
import { apiGet } from '../api/client.js'

// Shorter than this, a straight line is the walk.
const SHORT = 30

// Street paths for each walk, filled in as they arrive; null where none is known.
export function useWalks(walks) {
  const key = JSON.stringify(
    walks.map((w) => [w.from.lat, w.from.lng, w.to.lat, w.to.lng, w.metres]),
  )
  const [state, setState] = useState({ key: null, paths: [] })

  useEffect(() => {
    let stale = false
    Promise.all(
      JSON.parse(key).map(([fromLat, fromLng, toLat, toLng, metres]) =>
        metres < SHORT
          ? null
          : apiGet(`/api/walk?${new URLSearchParams({ fromLat, fromLng, toLat, toLng })}`).then(
              (walk) => walk.path,
              () => null,
            ),
      ),
    ).then((paths) => !stale && setState({ key, paths }))
    return () => {
      stale = true
    }
  }, [key])

  return state.key === key ? state.paths : []
}
