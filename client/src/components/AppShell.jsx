import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { PaneContext } from '../lib/pane.js'
import { usePullToRefresh } from '../lib/pull.js'
import Brand from './Brand.jsx'
import NoticesBell from './NoticesBell.jsx'
import RefreshButton from './RefreshButton.jsx'
import LanguageToggle from './LanguageToggle.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { t } from '../i18n/index.js'

export default function AppShell() {
  const { pathname, search } = useLocation()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [pane, setPane] = useState(null)
  usePullToRefresh()
  return (
    <div className="shell">
      {pathname !== '/search' && (
        <header className="topbar">
          <Link to="/search" className="search-trigger" aria-label={t('search.triggerLabel')}>
            {t('search.trigger')}
            <span className="search-more">{t('search.triggerMore')}</span>
          </Link>
          <Brand />
          <NoticesBell />
          <RefreshButton />
          <LanguageToggle />
          <ThemeToggle />
        </header>
      )}
      <main>
        <PaneContext value={pane}>
          <Outlet />
        </PaneContext>
      </main>
      <nav className="tabs" aria-label={t('nav.main')}>
        <NavLink to={{ pathname: '/', search: pathname === '/map' ? search : '' }} end>
          {t('nav.nearby')}
        </NavLink>
        {!desktop && (
          <NavLink to={{ pathname: '/map', search: pathname === '/' ? search : '' }}>{t('nav.map')}</NavLink>
        )}
        <NavLink to="/saved">{t('nav.saved')}</NavLink>
        <NavLink to="/plan">{t('nav.plan')}</NavLink>
      </nav>
      {desktop && <aside className="map-pane" aria-label={t('nav.map')} ref={setPane} />}
    </div>
  )
}
