import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test, vi } from 'vitest'
import StopPage from './StopPage.jsx'

vi.mock('../components/MapView.jsx', () => ({ default: () => null }))

const stop = {
  co: 'KMB',
  stopId: 'S',
  name: 'MIDDLE ROAD',
  lat: 22.3,
  lng: 114.17,
  routes: ['1', '2'].map((route) => ({
    co: 'KMB',
    route,
    bound: 'O',
    serviceType: 1,
    destination: `END ${route}`,
    operator: 'KMB',
    seq: 4,
  })),
}

const show = () =>
  render(
    <MemoryRouter initialEntries={['/stop/KMB/S']}>
      <Routes>
        <Route path="/stop/:co/:stopId" element={<StopPage />} />
      </Routes>
    </MemoryRouter>,
  )

test('lists each route at the stop with its next bus and distance from you', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.301, longitude: 114.17 } }) },
  })
  const eta = new Date(Date.now() + 4 * 60000).toISOString()
  vi.stubGlobal('fetch', async (url) => {
    if (url.startsWith('/api/')) return Response.json(stop)
    const entry = { dir: 'O', service_type: 1, seq: 4, eta_seq: 1, eta }
    return Response.json({ data: ['1', '2'].map((route) => ({ ...entry, route })) })
  })
  show()
  expect(await screen.findByRole('heading', { name: 'MIDDLE ROAD' })).toBeInTheDocument()
  expect(screen.getByText('111 m from you')).toBeInTheDocument()
  const first = screen.getByRole('link', { name: /to END 1/ })
  expect(first).toHaveAttribute('href', '/route/KMB/1/O/1?stop=4')
  await waitFor(() => expect(first).toHaveTextContent('4 min'))
  expect(screen.getByRole('link', { name: 'Buses near here' })).toHaveAttribute(
    'href',
    '/?lat=22.3&lng=114.17&name=MIDDLE+ROAD',
  )
})

test('says so when the stop does not exist', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'Stop not found' }, { status: 404 }))
  show()
  expect(await screen.findByText('Stop not found.')).toBeInTheDocument()
})

test('drops special departures that only repeat the regular one', async () => {
  const [regular] = stop.routes
  const eta = new Date(Date.now() + 4 * 60000).toISOString()
  const later = new Date(Date.now() + 9 * 60000).toISOString()
  vi.stubGlobal('fetch', async (url) => {
    if (url.startsWith('/api/')) {
      return Response.json({ ...stop, routes: [1, 2, 3].map((n) => ({ ...regular, serviceType: n })) })
    }
    const entry = { route: '1', dir: 'O', seq: 4, eta_seq: 1 }
    const times = [eta, eta, later]
    return Response.json({ data: times.map((t, i) => ({ ...entry, service_type: i + 1, eta: t })) })
  })
  show()
  await waitFor(() => expect(screen.getAllByRole('link', { name: /to END 1/ })).toHaveLength(2))
  expect(screen.getByRole('link', { name: /Special/ })).toHaveAttribute(
    'href',
    '/route/KMB/1/O/3?stop=4',
  )
})
