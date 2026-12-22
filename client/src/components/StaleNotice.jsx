import { formatClock } from '../api/eta.js'
import { useNow } from '../hooks/useNow.js'
import { t } from '../i18n/index.js'

export default function StaleNotice({ live }) {
  const now = useNow()
  if (!live.updatedAt || (!live.error && !live.stale)) return null
  return (
    <p className="stale" role="alert">
      {live.error
        ? t('eta.updateFailed', { time: formatClock(live.updatedAt) })
        : t('eta.updatedAgo', { n: Math.floor((now - live.updatedAt) / 60000) })}
    </p>
  )
}
