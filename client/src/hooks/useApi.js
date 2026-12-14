import { useEffect, useState } from 'react'
import { apiGet } from '../api/client.js'

export function useApi(path) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ key: null, data: null, error: null })
  const key = path && `${attempt}:${path}`

  useEffect(() => {
    if (!path) return
    let stale = false
    apiGet(path).then(
      (data) => !stale && setState({ key, data, error: null }),
      (error) => !stale && setState({ key, data: null, error }),
    )
    return () => {
      stale = true
    }
  }, [path, key])

  const current = state.key === key
  return {
    data: path && current ? state.data : null,
    error: path && current ? state.error : null,
    loading: Boolean(path) && !current,
    retry: () => setAttempt((n) => n + 1),
  }
}
