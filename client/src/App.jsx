import { BrowserRouter, Route, Routes } from 'react-router'
import AppShell from './components/AppShell.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={null} />
          <Route path="/search" element={null} />
          <Route path="/route/:co/:route/:bound/:serviceType" element={null} />
          <Route path="/saved" element={null} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
