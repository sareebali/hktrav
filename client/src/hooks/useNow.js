import { useEffect, useState } from 'react'

// Ticks on the clock's own boundaries (:00, :15, :30 for 15 s), so every countdown on a screen
// moves on together, however long ago each one appeared.
export function useNow(intervalMs = 15000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer
    const tick = () => {
      setNow(Date.now())
      timer = setTimeout(tick, intervalMs - (Date.now() % intervalMs))
    }
    timer = setTimeout(tick, intervalMs - (Date.now() % intervalMs))
    return () => clearTimeout(timer)
  }, [intervalMs])
  return now
}
