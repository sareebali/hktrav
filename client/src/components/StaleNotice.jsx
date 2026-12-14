import { formatClock } from '../api/eta.js'

export default function StaleNotice({ live }) {
  if (!live.error || !live.updatedAt) return null
  return (
    <p className="stale" role="alert">
      Couldn’t update. Times from {formatClock(live.updatedAt)}.
    </p>
  )
}
