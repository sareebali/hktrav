import { useEffect } from 'react'
import { requestRefresh } from './refresh.js'

const PULL = 90

export function usePullToRefresh() {
  useEffect(() => {
    let start = null
    const down = (e) => {
      // A drag on the map pans it instead.
      const onMap = e.target.closest?.('.map')
      // On wide screens the list scrolls inside <main>, not the window.
      const scrolled = window.scrollY > 0 || e.target.closest?.('main')?.scrollTop > 0
      start = scrolled || onMap ? null : e.touches[0].clientY
    }
    const up = (e) => {
      if (start !== null && e.changedTouches[0].clientY - start > PULL) requestRefresh()
      start = null
    }
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up)
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
    }
  }, [])
}
