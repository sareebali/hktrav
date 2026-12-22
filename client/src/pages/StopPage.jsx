import { Link, useParams } from 'react-router'
import { targetKey, variantKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import MapPane, { LazyMap } from '../components/MapPane.jsx'
import RouteCard from '../components/RouteCard.jsx'
import Skeleton from '../components/Skeleton.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { dropRepeats } from '../lib/nearby.js'
import { metres } from '../lib/nearestStop.js'
import { t } from '../i18n/index.js'

export default function StopPage() {
  const { co, stopId } = useParams()
  const { data: stop, error, retry } = useApi(`/api/stops/${co}/${stopId}`)
  const geo = useGeolocation()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const cards = (stop?.routes ?? []).map((r) => ({ ...r, co: stop.co, stopId: stop.stopId }))
  const live = useLiveEtas(cards)

  if (error?.status === 404) return <EmptyState>{t('stop.notFound')}</EmptyState>
  if (error) return <ErrorState message={t('stop.loadFailed')} onRetry={retry} />
  if (!stop) return <Skeleton />

  const located = stop.lat !== null
  const map = located && {
    dots: [{ key: stop.stopId, lat: stop.lat, lng: stop.lng, label: stop.name, focused: true }],
    focus: [stop.lat, stop.lng],
  }
  const near = located && new URLSearchParams({ lat: stop.lat, lng: stop.lng, name: stop.name })

  return (
    <>
      {map && <MapPane {...map} />}
      <div className="route-header">
        <h1>{stop.name}</h1>
        {located && geo.coords && (
          <p className="row-detail">{t('stop.fromYou', { n: Math.round(metres(geo.coords, stop)) })}</p>
        )}
        {near && (
          <div className="route-actions">
            <Link className="button" to={`/?${near}`}>
              {t('stop.busesNear')}
            </Link>
          </div>
        )}
      </div>
      {map && !desktop && (
        <div className="stop-map">
          <LazyMap {...map} />
        </div>
      )}
      <StaleNotice live={live} />
      {!cards.length && <EmptyState>{t('stop.noBuses')}</EmptyState>}
      <ul className={live.stale ? 'rows is-stale' : 'rows'}>
        {dropRepeats(cards, live.byKey).map((card) => (
          <li key={`${variantKey(card)}|${card.seq}`}>
            <RouteCard
              card={card}
              etas={live.byKey.get(targetKey(card))}
              unavailable={Boolean(live.error)}
            />
          </li>
        ))}
      </ul>
    </>
  )
}
