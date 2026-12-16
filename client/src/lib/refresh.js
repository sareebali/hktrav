import { useEffect, useRef } from 'react'

const EVENT = 'app:refresh'

export function requestRefresh() {
  const jobs = []
  window.dispatchEvent(new CustomEvent(EVENT, { detail: jobs }))
  return Promise.allSettled(jobs)
}

export function useOnRefresh(run) {
  const latest = useRef(run)

  useEffect(() => {
    latest.current = run
  })

  useEffect(() => {
    const listen = (e) => e.detail.push(latest.current())
    window.addEventListener(EVENT, listen)
    return () => window.removeEventListener(EVENT, listen)
  }, [])
}
