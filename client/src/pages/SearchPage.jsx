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

const routeItem = (r) => ({
  key: variantKey(r),
  to: `/route/${r.co}/${r.route}/${r.bound}/${r.serviceType}`,
  number: r.route,
  title: `${r.origin} → ${r.destination}`,
  detail: r.via ? `Stops at ${r.via}` : r.serviceType === 1 ? null : 'Special',
  operator: r.operator,
})

const savedItem = (f) => ({
  key: f.id,
  to: `/route/${f.co}/${f.route}/${f.bound}/${f.serviceType}?stop=${f.seq}`,
  number: f.route,
  title: `to ${f.destination}`,
  detail: f.stopName,
  operator: f.operator,
})

const stopItem = (s) => ({
  key: `${s.co}|${s.stopId}`,
  to: `/stop/${s.co}/${s.stopId}`,
  title: s.name,
  detail: s.towards?.length ? `Towards ${s.towards.join(', ')}` : 'Bus stop',
  location: { name: s.name, lat: s.lat, lng: s.lng },
})

const placeItem = (p) => ({
  key: `place|${p.lat}|${p.lng}|${p.name}`,
  to: `/?${new URLSearchParams({ lat: p.lat, lng: p.lng, name: p.name })}`,
  title: p.name,
  detail: p.address,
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
  const [placeQuery, setPlaceQuery] = useState('')
  const [active, setActive] = useState(-1)
  const recent = useRecentSearches()
  const favourites = useFavourites()
  const routeList = useRouteList()
  const q = text.trim()

  useEffect(() => {
    const timer = setTimeout(() => setQuery(q), 200)
    return () => clearTimeout(timer)
  }, [q])

  // Places come from an outside service, so they wait for a longer pause and load apart.
  useEffect(() => {
    const timer = setTimeout(() => setPlaceQuery(q), 500)
    return () => clearTimeout(timer)
  }, [q])

  const lookup = useApi(
    placeQuery.length >= 3 ? `/api/search/places?q=${encodeURIComponent(placeQuery)}` : null,
  )
  const current = placeQuery === q
  const placed = current ? lookup.data : null
  const placesFailed = current && (lookup.error || lookup.data?.placesError)
  const placing = q.length >= 3 && !placed && !(current && lookup.error)

  const server = useApi(query ? `/api/search?q=${encodeURIComponent(query)}` : null)
  // Only trust a response that belongs to what is typed now.
  const found = query === q ? server.data : null
  const failed = query === q && server.error
  const waiting = Boolean(q) && !found && !failed

  let sections = [
    ['Recent', recent.items],
    ['Saved buses', favourites.items.map(savedItem)],
  ]
  if (q) {
    const local = routeList.filter((r) => r.route.startsWith(q.toUpperCase())).slice(0, 20)
    const routes = new Map([...local, ...(found?.routes ?? [])].map((r) => [variantKey(r), r]))
    const [passing, direct] = [...routes.values()].reduce(
      ([a, b], r) => (r.via ? [[...a, r], b] : [a, [...b, r]]),
      [[], []],
    )
    sections = [
      ['Routes', direct.map(routeItem)],
      ['Stops', (found?.stops ?? []).filter((s) => s.lat !== null).map(stopItem)],
      ['Places', (placed?.places ?? []).map(placeItem)],
      ['Routes passing these stops', passing.map(routeItem)],
    ]
  }
  if (pick) {
    sections = sections.map(([heading, items]) => [
      heading,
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

  const noun = pick ? 'Stop or place' : 'Route, destination, stop or place'
  return (
    <>
      <MapPane />
      <div className="search-field">
        <label className="visually-hidden" htmlFor="search">
          {pick ? 'Choose a location' : 'Search route, place or stop'}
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

      <div id="results" role="listbox" aria-label="Results">
        {sections.map(
          ([heading, items]) =>
            items.length > 0 && (
              <section key={heading}>
                <div className="section-head">
                  <h2>{heading}</h2>
                  {heading === 'Recent' && (
                    <button
                      type="button"
                      className="text-button"
                      aria-label="Clear recent searches"
                      onClick={recent.clear}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <ul className="rows">
                  {items.map((item) => {
                    const index = results.indexOf(item)
                    return (
                      <li key={item.key} className={heading === 'Recent' ? 'removable' : undefined}>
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
                        {heading === 'Recent' && (
                          <RemoveButton
                            label={`Remove ${[item.number, item.title].filter(Boolean).join(' ')} from recent`}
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

      {(waiting || (placing && !failed)) && !results.length && <Skeleton />}
      {waiting && results.length > 0 && (
        <p className="stale">
          <Spinner /> Searching stops…
        </p>
      )}
      {failed && !results.length && (
        <ErrorState message="Search isn’t responding." onRetry={server.retry} />
      )}
      {failed && results.length > 0 && (
        <p className="stale">Showing route numbers only; search isn’t responding.</p>
      )}
      {placesFailed && <p className="stale">Places couldn’t be searched just now.</p>}
      {found && !placing && !results.length && (
        <EmptyState>
          No {pick ? 'stops or places' : 'routes, stops or places'} match “{q}”.
        </EmptyState>
      )}
    </>
  )
}
