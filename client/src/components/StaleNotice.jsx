import { formatClock } from '../api/eta.js'
import { useNow } from '../hooks/useNow.js'

export default function StaleNotice({ live }) {
  const now = useNow()
  if (!live.updatedAt || (!live.error && !live.stale)) return null
  return (
    <p className="stale" role="alert">
      {live.error
        ? `Couldn’t update. Times from ${formatClock(live.updatedAt)}.`
        : `Updated ${Math.floor((now - live.updatedAt) / 60000)} min ago`}
    </p>
  )
}
