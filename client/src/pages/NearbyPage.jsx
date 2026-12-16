import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatClock, targetKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import LocationOff from '../components/LocationOff.jsx'
import RouteCard from '../components/RouteCard.jsx'
import Skeleton from '../components/Skeleton.jsx'
import Spinner from '../components/Spinner.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useOnRefresh } from '../lib/refresh.js'
import { dropRepeats, groupByRoute, sortCards } from '../lib/nearby.js'
import { load, save } from '../lib/storage.js'

const CACHE = 'nearby:v1'
const PAGE = 20
const MODES = { soonest: 'Soonest', nearest: 'Nearest' }

export default function NearbyPage() {
  const [params] = useSearchParams()
  const chosen = params.get('lat') && params.get('lng')
  const geo = useGeolocation({ enabled: !chosen })
  const coords = chosen ? { lat: params.get('lat'), lng: params.get('lng') } : geo.coords
  // Four decimals is about 10 m, so GPS jitter doesn't refetch.
  const round = (n) => Number(Number(n).toFixed(4))
  const path = coords && `/api/stops/nearby?lat=${round(coords.lat)}&lng=${round(coords.lng)}`
  const nearby = useApi(path)

  const [cached] = useState(() => load(CACHE, null, (c) => Array.isArray(c.stops)))
  const [mode, setMode] = useState('soonest')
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
  const visible = cards
    .slice(0, count)
    .map((card) => ({ ...card, stopName: card.stop.name }))
  const live = useLiveEtas(visible)
  const hasMore = cards.length > count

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

  return (
    <>
      <div className="toolbar">
        <h1>{chosen ? `Near ${params.get('name') || 'this point'}` : 'Buses near you'}</h1>
        <div className="segmented" role="group" aria-label="Sort by">
          {Object.entries(MODES).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {off && (
        <div className="notice">
          <p>We can&rsquo;t see your location. Turn it on, or look up where you are.</p>
          <button type="button" className="button" onClick={geo.refresh}>
            Use my location
          </button>
          <Link className="button" to="/search">
            Search a place or stop
          </Link>
        </div>
      )}
      {off && <LocationOff />}
      {nearby.error && (
        <ErrorState message="Couldn’t load nearby stops." onRetry={nearby.retry} />
      )}
      {old && (
        <p className="stale">
          Saved results from {formatClock(cached.at)}{' '}
          {(geo.loading || nearby.loading) && <Spinner />}
        </p>
      )}
      {!stops && (geo.loading || nearby.loading) && <Skeleton />}
      {stops && !cards.length && <EmptyState>No bus stops within 500 m.</EmptyState>}

      <StaleNotice live={live} />
      <ul className={live.stale ? 'rows is-stale' : 'rows'}>
        {sortCards(dropRepeats(visible, live.byKey), live.byKey, mode).map((card) => (
          <li key={card.variantKey}>
            <RouteCard
              card={card}
              detail={`${card.stop.distance} m walk`}
              etas={live.byKey.get(targetKey(card))}
              unavailable={Boolean(live.error)}
            />
          </li>
        ))}
      </ul>
      {hasMore && (
        <div className="notice" ref={more}>
          <button type="button" className="button" onClick={() => setCount((n) => n + PAGE)}>
            Show more
          </button>
        </div>
      )}
    </>
  )
}
