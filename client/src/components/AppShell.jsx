import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { PaneContext } from '../lib/pane.js'
import { usePullToRefresh } from '../lib/pull.js'
import NoticesBell from './NoticesBell.jsx'
import RefreshButton from './RefreshButton.jsx'
import ThemeToggle from './ThemeToggle.jsx'

export default function AppShell() {
  const { pathname, search } = useLocation()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [pane, setPane] = useState(null)
  usePullToRefresh()
  return (
    <div className="shell">
      {pathname !== '/search' && (
        <header className="topbar">
          <Link to="/search" className="search-trigger" aria-label="Search route, place or stop">
            Search<span className="search-more"> route, place or stop</span>
          </Link>
          {/^\/(route|stop)\//.test(pathname) && (
            <Link to="/" className="button icon-button" aria-label="Home" title="Home">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 11l8-7 8 7M6 10v10h12V10" />
              </svg>
            </Link>
          )}
          <NoticesBell />
          <RefreshButton />
          <ThemeToggle />
        </header>
      )}
      <main>
        <PaneContext value={pane}>
          <Outlet />
        </PaneContext>
      </main>
      <nav className="tabs" aria-label="Main">
        <NavLink to={{ pathname: '/', search: pathname === '/map' ? search : '' }} end>
          Nearby
        </NavLink>
        {!desktop && (
          <NavLink to={{ pathname: '/map', search: pathname === '/' ? search : '' }}>Map</NavLink>
        )}
        <NavLink to="/saved">Saved</NavLink>
        <NavLink to="/plan">Plan</NavLink>
      </nav>
      {desktop && <aside className="map-pane" aria-label="Map" ref={setPane} />}
    </div>
  )
}
