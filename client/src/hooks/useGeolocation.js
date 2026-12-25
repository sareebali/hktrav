import { useCallback, useEffect, useState } from 'react'
import { allow } from '../lib/liveLocation.js'

const TIMEOUT = 10000

export function useGeolocation({ enabled = true } = {}) {
  const [state, setState] = useState({ coords: null, error: null, loading: enabled })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let done = false
    const finish = (next) => {
      done = true
      clearTimeout(timer)
      setState({ coords: null, error: null, loading: false, ...next })
    }
    // The built-in timeout does not run while the permission prompt is open.
    const timer = setTimeout(() => !done && finish({ error: new Error('timeout') }), TIMEOUT)
    if (!navigator.geolocation) {
      finish({ error: new Error('unsupported') })
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        finish({ coords: { lat: coords.latitude, lng: coords.longitude } })
        // Being given a location means it is allowed, so the maps can follow you without asking.
        allow()
      },
      (error) => finish({ error }),
      { enableHighAccuracy: true, timeout: TIMEOUT, maximumAge: 30000 },
    )
    return () => {
      done = true
      clearTimeout(timer)
    }
  }, [enabled, attempt])

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, error: null, loading: true }))
    setAttempt((n) => n + 1)
  }, [])

  return { ...state, refresh }
}
