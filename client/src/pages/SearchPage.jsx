import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { variantKey } from '../api/eta.js'
import Brand from '../components/Brand.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import MapPane from '../components/MapPane.jsx'
import OperatorBadge from '../components/OperatorBadge.jsx'
import RemoveButton from '../components/RemoveButton.jsx'
import Skeleton from '../components/Skeleton.jsx'
import Spinner from '../components/Spinner.jsx'
import { useApi } from '../hooks/useApi.js'
import { useFavourites } from '../hooks/useFavourites.js'
import { useRecentSearches } from '../hooks/useRecentSearches.js'
import { useRouteList } from '../hooks/useRouteList.js'
import { describe, usePlaceSearch } from '../hooks/usePlaceSearch.js'
import { t } from '../i18n/index.js'
import { useLocalNames } from '../hooks/useLocalNames.js'

const routeItem = (r) => ({
  key: variantKey(r),
  to: `/route/${r.co}/${r.route}/${r.bound}/${r.serviceType}`,
  number: r.route,
  title: `${r.origin} → ${r.destination}`,
  detail: r.via
    ? t('search.stopsAt', { via: r.via })
    : r.serviceType === 1
      ? null
      : t('search.special'),
  operator: r.operator,
})

const savedItem = (f) => ({
  key: f.id,
  to: `/route/${f.co}/${f.route}/${f.bound}/${f.serviceType}?stop=${f.seq}`,
  number: f.route,
  title: t('route.to', { destination: f.destination }),
  detail: f.stopName,
  operator: f.operator,
})

const stopItem = (s) => ({
  key: `${s.co}|${s.stopId}`,
  to: `/stop/${s.co}/${s.stopId}`,
  title: s.name,
  detail: s.towards?.length
    ? t('search.towards', { list: s.towards.join(', ') })
    : t('search.busStop'),
  location: { name: s.name, lat: s.lat, lng: s.lng },
})

const placeItem = (p) => ({
  key: `place|${p.lat}|${p.lng}|${p.name}`,
  to: `/?${new URLSearchParams({ lat: p.lat, lng: p.lng, name: p.name })}`,
  title: p.name,
  detail: p.address || describe(p.kind),
  location: { name: p.name, lat: p.lat, lng: p.lng },
})

export default function SearchPage() {
  const navigate = useNavigate()
  const { key } = useLocation()
  const [params] = useSearchParams()
  // Choosing where "nearby" means; the planner has its own place picker.
  const pick = params.get('pick') === 'nearby'
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const recent = useRecentSearches()
  const favourites = useFavourites()
  const savedBuses = useLocalNames(favourites.items)
  const routeList = useRouteList()
  const q = text.trim()

  useEffect(() => {
    const timer = setTimeout(() => setQuery(q), 200)
    return () => clearTimeout(timer)
  }, [q])

  // Places come from outside services, so they load apart from routes and stops.
  const placeSearch = usePlaceSearch(text)
  const placesFailed = placeSearch.failed
  const placing = placeSearch.waiting

  const server = useApi(query ? `/api/search?q=${encodeURIComponent(query)}` : null)
  // Only trust a response that belongs to what is typed now.
  const found = query === q ? server.data : null
  const failed = query === q && server.error
  const waiting = Boolean(q) && !found && !failed

  let sections = [
    ['recent', recent.items],
    ['savedBuses', savedBuses.map(savedItem)],
  ]
  if (q) {
    const local = routeList.filter((r) => r.route.startsWith(q.toUpperCase())).slice(0, 20)
    const routes = new Map([...local, ...(found?.routes ?? [])].map((r) => [variantKey(r), r]))
    const [passing, direct] = [...routes.values()].reduce(
      ([a, b], r) => (r.via ? [[...a, r], b] : [a, [...b, r]]),
      [[], []],
    )
    sections = [
      ['routes', direct.map(routeItem)],
      ['stops', (found?.stops ?? []).filter((s) => s.lat !== null).map(stopItem)],
      ['places', placeSearch.places.map(placeItem)],
      ['passing', passing.map(routeItem)],
    ]
  }
  if (pick) {
    sections = sections.map(([id, items]) => [
      id,
      items
        .filter((item) => item.location)
        .map((item) => {
          const { name, lat, lng } = item.location
          return { ...item, to: `/?${new URLSearchParams({ lat, lng, name })}` }
        }),
    ])
  }
  const results = sections.flatMap(([, items]) => items)
  // A picked location is a step towards something else, not a visit worth remembering.
  const remember = (item) => !pick && recent.add(item)

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => Math.max(0, Math.min(i + step, results.length - 1)))
    } else if (e.key === 'Enter' && results.length) {
      const item = results[Math.max(active, 0)]
      remember(item)
      navigate(item.to, { replace: Boolean(pick) })
    } else if (e.key === 'Escape') {
      // Nothing to go back to when search was the first page opened.
      navigate(key === 'default' ? '/' : -1)
    }
  }

  const noun = pick ? t('search.stopOrPlace') : t('search.everything')
  return (
    <>
      <MapPane />
      <h1 className="visually-hidden">{pick ? t('search.choose') : t('search.triggerLabel')}</h1>
      <div className="search-field">
        <label className="visually-hidden" htmlFor="search">
          {pick ? t('search.choose') : t('search.triggerLabel')}
        </label>
        <input
          id="search"
          className="search-input"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="results"
          aria-activedescendant={active >= 0 ? `result-${active}` : undefined}
          inputMode="search"
          autoComplete="off"
          autoFocus
          placeholder={noun}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActive(-1)
          }}
          onKeyDown={onKeyDown}
        />
        <Brand />
      </div>

      <div id="results" role="listbox" aria-label={t('search.results')}>
        {sections.map(
          ([id, items]) =>
            items.length > 0 && (
              <section key={id}>
                <div className="section-head">
                  <h2>{t(`search.${id}`)}</h2>
                  {id === 'recent' && (
                    <button
                      type="button"
                      className="text-button"
                      aria-label={t('search.clearLabel')}
                      onClick={recent.clear}
                    >
                      {t('search.clear')}
                    </button>
                  )}
                </div>
                <ul className="rows">
                  {items.map((item) => {
                    const index = results.indexOf(item)
                    return (
                      <li key={item.key} className={id === 'recent' ? 'removable' : undefined}>
                        <Link
                          id={`result-${index}`}
                          className="row-link result"
                          role="option"
                          aria-selected={index === active}
                          to={item.to}
                          replace={Boolean(pick)}
                          onClick={() => remember(item)}
                        >
                          <span className="route-number">{item.number}</span>
                          <span>
                            <span className="row-title">{item.title}</span>
                            <span className="row-detail">{item.detail}</span>
                          </span>
                          {item.operator ? <OperatorBadge operator={item.operator} /> : <span />}
                        </Link>
                        {id === 'recent' && (
                          <RemoveButton
                            label={t('search.removeRecent', {
                              name: [item.number, item.title].filter(Boolean).join(' '),
                            })}
                            onClick={() => recent.remove(item.key)}
                          />
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            ),
        )}
      </div>
      {placeSearch.places.length > 0 && <p className="credit">{t('search.credit')}</p>}

      {(waiting || (placing && !failed)) && !results.length && <Skeleton />}
      {waiting && results.length > 0 && (
        <p className="stale">
          <Spinner /> {t('search.searchingStops')}
        </p>
      )}
      {failed && !results.length && (
        <ErrorState message={t('search.noResponse')} onRetry={server.retry} />
      )}
      {failed && results.length > 0 && <p className="stale">{t('search.routeNumbersOnly')}</p>}
      {placesFailed && <p className="stale">{t('search.placesFailed')}</p>}
      {found && !placing && !results.length && (
        <EmptyState>{t(pick ? 'search.noMatchPick' : 'search.noMatch', { q })}</EmptyState>
      )}
    </>
  )
}
