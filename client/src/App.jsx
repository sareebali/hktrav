import { BrowserRouter, Route, Routes } from 'react-router'
import AppShell from './components/AppShell.jsx'
import NearbyPage from './pages/NearbyPage.jsx'
import RoutePage from './pages/RoutePage.jsx'
import SavedPage from './pages/SavedPage.jsx'
import SearchPage from './pages/SearchPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<NearbyPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/route/:co/:route/:bound/:serviceType" element={<RoutePage />} />
          <Route path="/saved" element={<SavedPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
