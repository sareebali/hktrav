import { BrowserRouter, Route, Routes } from 'react-router'
import AppShell from './components/AppShell.jsx'
import NearbyPage from './pages/NearbyPage.jsx'
import SearchPage from './pages/SearchPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<NearbyPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/route/:co/:route/:bound/:serviceType" element={null} />
          <Route path="/saved" element={null} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
