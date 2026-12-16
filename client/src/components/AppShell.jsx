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
