import { Link } from 'react-router'
import { useApi } from '../hooks/useApi.js'
import { useSeenNotice } from '../lib/seenNotices.js'

export default function NoticesBell() {
  const { data } = useApi('/api/notices')
  const seen = useSeenNotice()
  const unread = Boolean(data?.[0]) && data[0].id !== seen
  const label = unread ? 'Traffic notices, unread' : 'Traffic notices'
  return (
    <Link to="/notices" className="button icon-button bell" aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
      </svg>
      {unread && <span className="bell-dot" />}
    </Link>
  )
}
