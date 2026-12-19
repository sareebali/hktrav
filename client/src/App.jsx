import { BrowserRouter, Link, Route, Routes } from 'react-router'
import AppShell from './components/AppShell.jsx'
import EmptyState from './components/EmptyState.jsx'
import MapPage from './pages/MapPage.jsx'
import NearbyPage from './pages/NearbyPage.jsx'
import NoticesPage from './pages/NoticesPage.jsx'
import PlannerPage from './pages/PlannerPage.jsx'
import PlacePickerPage from './pages/PlacePickerPage.jsx'
import RoutePage from './pages/RoutePage.jsx'
import SavedPage from './pages/SavedPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import StopPage from './pages/StopPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<NearbyPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/route/:co/:route/:bound/:serviceType" element={<RoutePage />} />
          <Route path="/stop/:co/:stopId" element={<StopPage />} />
          <Route path="/saved" element={<SavedPage />} />
          <Route path="/plan" element={<PlannerPage />} />
          <Route path="/plan/pick/:end" element={<PlacePickerPage />} />
          <Route path="/notices" element={<NoticesPage />} />
          <Route
            path="*"
            element={
              <EmptyState>
                This page doesn’t exist. <Link to="/">Go to nearby buses</Link>
              </EmptyState>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
