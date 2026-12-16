import { Link, NavLink, Outlet, useLocation } from 'react-router'
import RefreshButton from './RefreshButton.jsx'
import ThemeToggle from './ThemeToggle.jsx'

export default function AppShell() {
  const { pathname } = useLocation()
  return (
    <div className="shell">
      {pathname !== '/search' && (
        <header className="topbar">
          <Link to="/search" className="search-trigger">
            Search route, place or stop
          </Link>
          {pathname.startsWith('/route/') && (
            <Link to="/" className="button icon-button" aria-label="Home" title="Home">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 11l8-7 8 7M6 10v10h12V10" />
              </svg>
            </Link>
          )}
          <RefreshButton />
          <ThemeToggle />
        </header>
      )}
      <main>
        <Outlet />
      </main>
      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end>
          Nearby
        </NavLink>
        <NavLink to="/saved">Saved</NavLink>
      </nav>
    </div>
  )
}
