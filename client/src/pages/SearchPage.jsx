import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { variantKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import OperatorBadge from '../components/OperatorBadge.jsx'
import Skeleton from '../components/Skeleton.jsx'
import Spinner from '../components/Spinner.jsx'
import { useApi } from '../hooks/useApi.js'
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

const stopItem = (s) => ({
  key: `${s.co}|${s.stopId}`,
  to: `/?${new URLSearchParams({ lat: s.lat, lng: s.lng, name: s.name })}`,
  title: s.name,
  detail: 'Buses near this stop',
})

export default function SearchPage() {
  const navigate = useNavigate()
  const { key } = useLocation()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const recent = useRecentSearches()
  const routeList = useRouteList()
  const q = text.trim()

  useEffect(() => {
    const timer = setTimeout(() => setQuery(q), 200)
    return () => clearTimeout(timer)
  }, [q])

  const server = useApi(query ? `/api/search?q=${encodeURIComponent(query)}` : null)
  // Only trust a response that belongs to what is typed now.
  const found = query === q ? server.data : null
  const failed = query === q && server.error
  const waiting = Boolean(q) && !found && !failed

  let sections = [['Recent', recent.items]]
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
      ['Routes passing these stops', passing.map(routeItem)],
    ]
  }
  const results = sections.flatMap(([, items]) => items)

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => Math.max(0, Math.min(i + step, results.length - 1)))
    } else if (e.key === 'Enter' && results.length) {
      const item = results[Math.max(active, 0)]
      recent.add(item)
      navigate(item.to)
    } else if (e.key === 'Escape') {
      // Nothing to go back to when search was the first page opened.
      navigate(key === 'default' ? '/' : -1)
    }
  }

  return (
    <>
      <div className="search-field">
        <label className="visually-hidden" htmlFor="search">
          Search route, place or stop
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
          placeholder="Route number, destination or stop"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActive(-1)
          }}
          onKeyDown={onKeyDown}
        />
      </div>

      <div id="results" role="listbox" aria-label="Results">
        {sections.map(
          ([heading, items]) =>
            items.length > 0 && (
              <section key={heading}>
                <h2>{heading}</h2>
                <ul className="rows">
                  {items.map((item) => {
                    const index = results.indexOf(item)
                    return (
                      <li key={item.key}>
                        <Link
                          id={`result-${index}`}
                          className="row-link result"
                          role="option"
                          aria-selected={index === active}
                          to={item.to}
                          onClick={() => recent.add(item)}
                        >
                          <span className="route-number">{item.number}</span>
                          <span>
                            <span className="row-title">{item.title}</span>
                            <span className="row-detail">{item.detail}</span>
                          </span>
                          {item.operator ? <OperatorBadge operator={item.operator} /> : <span />}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ),
        )}
      </div>

      {waiting && !results.length && <Skeleton />}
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
      {found && !results.length && <EmptyState>No routes or stops match “{q}”.</EmptyState>}
    </>
  )
}
