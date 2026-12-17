import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatClock, targetKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import LocationOff from '../components/LocationOff.jsx'
import MapPane, { LazyMap } from '../components/MapPane.jsx'
import RouteCard from '../components/RouteCard.jsx'
import Skeleton from '../components/Skeleton.jsx'
import Spinner from '../components/Spinner.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import StopList from '../components/StopList.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { useOnRefresh } from '../lib/refresh.js'
import { dropRepeats, groupByRoute, sortCards } from '../lib/nearby.js'
import { load, save } from '../lib/storage.js'
import { readVisits } from '../lib/visits.js'

const CACHE = 'nearby:v1'
const PAGE = 20
const SORT = 'sort:v1'
const MODES = { soonest: 'Soonest', nearest: 'Nearest' }
const VIEWS = { route: 'By route', stop: 'By stop' }

function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {Object.entries(options).map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  )
}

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
  const [mode, setMode] = useState(() => load(SORT, 'soonest', (m) => Object.hasOwn(MODES, m)))
  const [visits] = useState(readVisits)
  const chooseMode = (next) => {
    save(SORT, next)
    setMode(next)
  }
  const [view, setView] = useState('route')
  const [mapOpen, setMapOpen] = useState(false)
  const [hovered, setHovered] = useState(null)
  const desktop = useMediaQuery('(min-width: 1024px)')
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
  const byDistance = [...(stops ?? [])].sort((a, b) => a.distance - b.distance)
  // Whole stops, until they account for as many routes as the card view would show.
  const shown = []
  for (const stop of byDistance) {
    if (shown.reduce((n, s) => n + s.routes.length, 0) >= count) break
    shown.push(stop)
  }
  const live = useLiveEtas(
    view === 'route'
      ? visible
      : shown.flatMap((stop) => stop.routes.map((r) => ({ ...r, co: stop.co, stopId: stop.stopId }))),
  )
  const hasMore = view === 'route' ? cards.length > count : byDistance.length > shown.length
  // Only the nearest page is reordered by visits, so "Show more" never shuffles the top.
  const favoured = Object.fromEntries(
    cards.slice(0, PAGE).map((c) => [c.variantKey, visits[c.variantKey] ?? 0]),
  )
  const sorted = sortCards(dropRepeats(visible, live.byKey), live.byKey, mode, favoured)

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

  const you = coords && { key: 'you', label: 'You', ...coords }
  const map = {
    dots: [
      ...(you ? [{ ...you, lat: Number(you.lat), lng: Number(you.lng), focused: true }] : []),
      ...byDistance.map((stop) => ({
        key: `${stop.co}|${stop.stopId}`,
        lat: stop.lat,
        lng: stop.lng,
        label: stop.name,
        focused: hovered === `${stop.co}|${stop.stopId}`,
      })),
    ],
  }

  return (
    <>
      <MapPane {...map} />
      <div className="toolbar">
        <h1>{chosen ? `Near ${params.get('name') || 'this point'}` : 'Buses near you'}</h1>
        <Link className="button" to="/search?pick=nearby">
          Change location
        </Link>
      </div>
      {!off && (
        <>
          <div className="toolbar">
            <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
            {!desktop && (
              <button
                type="button"
                className="button"
                aria-expanded={mapOpen}
                onClick={() => setMapOpen(!mapOpen)}
              >
                {mapOpen ? 'Hide map' : 'Show map'}
              </button>
            )}
          </div>
          {!desktop && mapOpen && (
            <div className="map-strip">
              <LazyMap {...map} />
            </div>
          )}
          {view === 'route' && (
            <div className="toolbar">
              <Segmented label="Sort by" options={MODES} value={mode} onChange={chooseMode} />
            </div>
          )}
        </>
      )}
      {off && (
        <div className="notice">
          <p>We can&rsquo;t see your location. Turn it on, or look up where you are.</p>
          <button type="button" className="button" onClick={geo.refresh}>
            Use my location
          </button>
          <Link className="button" to="/search?pick=nearby">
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
      {view === 'route' ? (
        <ul className={live.stale ? 'rows is-stale' : 'rows'}>
          {sorted.map((card) => {
            const hover = () => setHovered(`${card.stop.co}|${card.stopId}`)
            return (
              <li key={card.variantKey} onMouseEnter={hover} onFocus={hover}>
                <RouteCard
                  card={card}
                  detail={`${card.stop.distance} m walk`}
                  etas={live.byKey.get(targetKey(card))}
                  unavailable={Boolean(live.error)}
                />
              </li>
            )
          })}
        </ul>
      ) : (
        <StopList
          stops={shown}
          etasByKey={live.byKey}
          stale={live.stale}
          unavailable={Boolean(live.error)}
        />
      )}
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
