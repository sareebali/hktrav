import { useEffect } from 'react'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import MapPane from '../components/MapPane.jsx'
import Skeleton from '../components/Skeleton.jsx'
import { useApi } from '../hooks/useApi.js'
import { useOnRefresh } from '../lib/refresh.js'
import { markSeen } from '../lib/seenNotices.js'
import { locale, t } from '../i18n/index.js'

const when = () =>
  new Intl.DateTimeFormat(locale(), {
    timeZone: 'Asia/Hong_Kong',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

export default function NoticesPage() {
  const { data, error, retry } = useApi('/api/notices')
  useOnRefresh(retry)
  const newest = data?.[0]?.time
  const format = when()

  useEffect(() => {
    if (newest) markSeen(newest)
  }, [newest])

  return (
    <>
      <MapPane />
      <div className="toolbar">
        <h1>{t('notices.title')}</h1>
      </div>
      {error && <ErrorState message={t('notices.loadFailed')} onRetry={retry} />}
      {!data && !error && <Skeleton />}
      {data && !data.length && <EmptyState>{t('notices.none')}</EmptyState>}
      <ul className="rows">
        {data?.map((n) => (
          <li key={n.id} className="notice-item">
            <time className="row-detail" dateTime={n.time}>
              {format.format(new Date(n.time))}
            </time>
            {n.body.startsWith(n.title) ? (
              <p>{n.body}</p>
            ) : (
              <>
                <p className="row-title">{n.title}</p>
                <p>{n.body}</p>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
