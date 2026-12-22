import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiGet } from '../api/client.js'
import { useOnRefresh } from '../lib/refresh.js'
import { useSeenNotice } from '../lib/seenNotices.js'
import { t } from '../i18n/index.js'

const EVERY = 5 * 60 * 1000

// Keeps the last list while checking again, so the dot doesn't blink.
function useNewestNotice() {
  const [newest, setNewest] = useState(null)
  const check = useCallback(
    () =>
      apiGet('/api/notices').then(
        (list) => setNewest(list[0]?.time ?? null),
        () => {},
      ),
    [],
  )
  useOnRefresh(check)
  useEffect(() => {
    check()
    const timer = setInterval(check, EVERY)
    return () => clearInterval(timer)
  }, [check])
  return newest
}

export default function NoticesBell() {
  const newest = useNewestNotice()
  const seen = useSeenNotice()
  const unread = Boolean(newest) && Date.parse(newest) > (seen ?? 0)
  const label = unread ? t('notices.unread') : t('notices.title')
  return (
    <Link to="/notices" className="button icon-button bell" aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
      </svg>
      {unread && <span className="bell-dot" />}
    </Link>
  )
}
