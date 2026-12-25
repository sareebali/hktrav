import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatClock, targetKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import LocationOff from '../components/LocationOff.jsx'
import MapPane from '../components/MapPane.jsx'
import RouteCard from '../components/RouteCard.jsx'
import Skeleton from '../components/Skeleton.jsx'
import Spinner from '../components/Spinner.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useNearbyPlace } from '../hooks/useNearbyPlace.js'
import { useOnRefresh } from '../lib/refresh.js'
import { dropRepeats, groupByRoute, nearbyDots, sortCards } from '../lib/nearby.js'
import { isList, load, save } from '../lib/storage.js'
import { readVisits } from '../lib/visits.js'
import { t } from '../i18n/index.js'

const CACHE = 'nearby:v1'
const PAGE = 20
// Visited routes are lifted among this many of the nearest, then the first PAGE are shown.
const POOL = 50
export default function NearbyPage() {
  const { chosen, name, coords, geo, nearby } = useNearbyPlace()

  const [cached] = useState(() => load(CACHE, null, (c) => isList(c.stops)))
  const [visits] = useState(readVisits)
  const [hovered, setHovered] = useState(null)
  const [count, setCount] = useState(PAGE)
  const more = useRef(null)

  useEffect(() => {
    if (nearby.data && !chosen) {
      save(CACHE, { at: Date.now(), stops: nearby.data })
    }
  }, [nearby.data, chosen])

  const off = Boolean(geo.error) && !chosen
  const old = !nearby.data && !chosen && !off && cached
  const stops = nearby.data ?? (old ? cached.stops : null)
  const cards = stops ? groupByRoute(stops) : []
  const pool = cards
    .slice(0, Math.max(count, POOL))
    .map((card) => ({ ...card, stopName: card.stop.name }))
  const live = useLiveEtas(pool)
  const hasMore = cards.length > count
  // Only the nearest POOL are reordered by visits, so "Show more" never shuffles the top.
  const favoured = Object.fromEntries(
    pool.slice(0, POOL).map((c) => [c.variantKey, visits[c.variantKey] ?? 0]),
  )
  const unique = dropRepeats(pool, live.byKey)
  const sorted = [
    ...sortCards(unique.slice(0, POOL), live.byKey, 'nearest', favoured),
    ...sortCards(unique.slice(POOL), live.byKey, 'nearest'),
  ].slice(0, count)

  useEffect(() => {
    if (!hasMore || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setCount((n) => n + PAGE),
    )
    observer.observe(more.current)
    return () => observer.disconnect()
  }, [hasMore, count])

  useOnRefresh(() => {
    if (!chosen) geo.refresh()
  })

  const place = chosen && { ...coords, name: name || t('nearby.thisPoint') }
  const map = { dots: nearbyDots(place, stops ?? [], hovered) }

  return (
    <>
      <MapPane {...map} />
      <div className="toolbar">
        <h1>
          {chosen ? t('nearby.near', { name: name || t('nearby.thisPoint') }) : t('nearby.title')}
        </h1>
        <div className="actions">
          {chosen && (
            <Link className="button" to="/">
              {t('nearby.useMine')}
            </Link>
          )}
          <Link className="button" to="/search?pick=nearby">
            {t('nearby.change')}
          </Link>
        </div>
      </div>
      {off && (
        <div className="notice">
          <p>{t('nearby.off')}</p>
          <button type="button" className="button" onClick={geo.refresh}>
            {t('nearby.useMine')}
          </button>
          <Link className="button" to="/search?pick=nearby">
            {t('nearby.searchPlace')}
          </Link>
        </div>
      )}
      {off && <LocationOff />}
      {nearby.error && <ErrorState message={t('nearby.loadFailed')} onRetry={nearby.retry} />}
      {old && (
        <p className="stale">
          {t('nearby.cachedFrom', { time: formatClock(cached.at) })}{' '}
          {(geo.loading || nearby.loading) && <Spinner />}
        </p>
      )}
      {!stops && (geo.loading || nearby.loading) && <Skeleton />}
      {stops && !cards.length && <EmptyState>{t('nearby.none')}</EmptyState>}

      <StaleNotice live={live} />
      <ul className={live.stale ? 'rows is-stale' : 'rows'}>
        {sorted.map((card) => {
          const hover = () => setHovered(`${card.stop.co}|${card.stopId}`)
          return (
            <li key={card.variantKey} onMouseEnter={hover} onFocus={hover}>
              <RouteCard
                card={card}
                detail={t('common.walkMetres', { n: card.stop.distance })}
                etas={live.byKey.get(targetKey(card))}
                unavailable={Boolean(live.error)}
              />
            </li>
          )
        })}
      </ul>
      {hasMore && (
        <div className="notice" ref={more}>
          <button type="button" className="button" onClick={() => setCount((n) => n + PAGE)}>
            {t('nearby.more')}
          </button>
        </div>
      )}
    </>
  )
}
