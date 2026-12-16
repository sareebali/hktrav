import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchStopEtas, targetKey } from '../api/eta.js'
import { useOnRefresh } from '../lib/refresh.js'
import { useNow } from './useNow.js'

export function useLiveEtas(targets, { intervalMs = 30000 } = {}) {
  const [state, setState] = useState({ byKey: new Map(), updatedAt: null, error: null })
  const latest = useRef(targets)
  const signature = targets.map(targetKey).join()

  useEffect(() => {
    latest.current = targets
  })

  const refresh = useCallback(async () => {
    const wanted = latest.current
    if (!wanted.length) return
    const stops = Map.groupBy(wanted, (t) => `${t.co}|${t.stopId}`)
    const results = await Promise.allSettled(
      [...stops.values()].map((list) => fetchStopEtas(list[0].co, list[0].stopId, list)),
    )
    const fresh = results.flatMap((r) => (r.status === 'fulfilled' ? [...r.value] : []))
    const failed = fresh.length < new Set(wanted.map(targetKey)).size
    setState((prev) => ({
      byKey: new Map([...prev.byKey, ...fresh]),
      updatedAt: fresh.length ? Date.now() : prev.updatedAt,
      error: failed ? new Error('Live times are unavailable') : null,
    }))
  }, [])

  useOnRefresh(refresh)

  useEffect(() => {
    if (!signature) return
    let timer
    const start = () => {
      clearInterval(timer)
      if (document.visibilityState === 'hidden') return
      refresh()
      timer = setInterval(refresh, intervalMs)
    }
    start()
    document.addEventListener('visibilitychange', start)
    window.addEventListener('online', start)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', start)
      window.removeEventListener('online', start)
    }
  }, [signature, intervalMs, refresh])

  const now = useNow()
  const stale = state.updatedAt !== null && now - state.updatedAt > 90000
  return { ...state, stale, refresh }
}
