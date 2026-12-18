import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import NearbyPage from './NearbyPage.jsx'

const geolocation = (impl) =>
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: impl },
  })
const located = () =>
  geolocation((ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }))

const stops = (n) =>
  Array.from({ length: n }, (_, i) => ({
    co: 'KMB',
    stopId: `S${i}`,
    name: `STOP ${i}`,
    distance: 120 + i,
    routes: [
      {
        co: 'KMB',
        route: `${i + 1}`,
        bound: 'O',
        serviceType: 1,
        destination: `END ${i}`,
        operator: 'KMB',
        seq: 1,
      },
    ],
  }))

function api(list) {
  const fetch = vi.fn(async (url) => {
    if (url.startsWith('/api/stops/nearby')) return Response.json(list)
    const n = Number(url.split('/S')[1]) + 1
    const eta = new Date(Date.now() + 3 * 60000).toISOString()
    return Response.json({
      data: [{ route: `${n}`, dir: 'O', service_type: 1, seq: 1, eta_seq: 1, eta }],
    })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const show = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <NearbyPage />
    </MemoryRouter>,
  )

test('offers search when location is denied', () => {
  geolocation((ok, fail) => fail({ code: 1 }))
  api([])
  show()
  expect(screen.getByRole('link', { name: 'Search a place or stop' })).toHaveAttribute(
    'href',
    '/search?pick=nearby',
  )
  expect(screen.getByRole('button', { name: 'Use my location' })).toBeInTheDocument()
})

test('gives up after 10 seconds if location never answers', () => {
  vi.useFakeTimers()
  geolocation(() => {})
  api([])
  show()
  act(() => vi.advanceTimersByTime(10000))
  expect(screen.getByRole('link', { name: 'Search a place or stop' })).toBeInTheDocument()
})

test('shows cards with walking distance, countdown and a focused route link', async () => {
  located()
  api(stops(1))
  show()
  expect(await screen.findByText('120 m walk')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /to END 0/ })).toHaveAttribute(
    'href',
    '/route/KMB/1/O/1?stop=1',
  )
  await waitFor(() =>
    expect(screen.getByRole('link', { name: /to END 0/ })).toHaveTextContent('3 min'),
  )
})

test('fetches times for the nearest fifty, shows twenty, then more on request', async () => {
  located()
  const fetch = api(stops(60))
  show()
  const etaCalls = () => fetch.mock.calls.filter(([url]) => url.includes('stop-eta')).length
  await waitFor(() => expect(etaCalls()).toBe(50))
  expect(screen.getAllByRole('link', { name: /to END/ })).toHaveLength(20)
  fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
  expect(screen.getAllByRole('link', { name: /to END/ })).toHaveLength(40)
})

test('centres on a chosen stop without asking for location', async () => {
  const ask = vi.fn()
  geolocation(ask)
  const fetch = api(stops(1))
  show('/?lat=22.2938&lng=114.1687&name=STAR%20FERRY')
  expect(await screen.findByText('120 m walk')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Near STAR FERRY' })).toBeInTheDocument()
  expect(fetch.mock.calls[0][0]).toBe('/api/stops/nearby?lat=22.2938&lng=114.1687')
  expect(ask).not.toHaveBeenCalled()
})

test('shows the last results while the service is unreachable', async () => {
  located()
  localStorage.setItem('nearby:v1', JSON.stringify({ at: Date.now(), stops: stops(1) }))
  vi.stubGlobal('fetch', async () => {
    throw new Error('offline')
  })
  show()
  expect(screen.getByText('120 m walk')).toBeInTheDocument()
  expect(screen.getByText(/Saved results from \d\d:\d\d/)).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
})

test('offers saved buses and busy places when location is off', async () => {
  geolocation((ok, fail) => fail({ code: 1 }))
  api([])
  localStorage.setItem('nearby:v1', JSON.stringify({ at: Date.now(), stops: stops(1) }))
  localStorage.setItem(
    'favourites:v1',
    JSON.stringify([{ ...stops(1)[0].routes[0], id: 'x', stopId: 'S0', stopName: 'MY STOP' }]),
  )
  show()
  expect(screen.getByRole('heading', { name: 'Saved buses' })).toBeInTheDocument()
  expect(await screen.findByText('MY STOP')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mong Kok' })).toHaveAttribute(
    'href',
    '/?lat=22.3193&lng=114.1694&name=Mong+Kok',
  )
  expect(screen.queryByText(/Saved results from/)).not.toBeInTheDocument()
})

test('lists stops nearest first, each with its routes', async () => {
  located()
  api(stops(2).reverse())
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'By stop' }))
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(headings).toEqual(['STOP 0120 m', 'STOP 1121 m'])
  expect(screen.getByRole('link', { name: /STOP 0/ })).toHaveAttribute('href', '/stop/KMB/S0')
  expect(screen.queryByRole('button', { name: 'Soonest' })).not.toBeInTheDocument()
})

test('offers to change the location, and no sort or map toggle on the page', async () => {
  located()
  api(stops(1))
  show()
  expect(screen.getByRole('link', { name: 'Change location' })).toHaveAttribute(
    'href',
    '/search?pick=nearby',
  )
  expect(screen.queryByRole('button', { name: 'Soonest' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Nearest' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Show map' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Use my location' })).not.toBeInTheDocument()
})

test('lets a chosen place go back to the current location', async () => {
  located()
  api(stops(1))
  show('/?lat=22.2938&lng=114.1687&name=STAR%20FERRY')
  expect(await screen.findByRole('link', { name: 'Use my location' })).toHaveAttribute('href', '/')
})

test('lifts visited routes among the nearest fifty, then shows twenty', async () => {
  located()
  api(stops(60))
  localStorage.setItem(
    'visits:v1',
    JSON.stringify({ 'KMB|3|O|1': 1, 'KMB|7|O|1': 4, 'KMB|45|O|1': 9, 'KMB|58|O|1': 20 }),
  )
  show()
  const cards = () => screen.getAllByRole('link', { name: /to END/ })
  await screen.findByRole('link', { name: /to END 0/ })
  expect(cards()).toHaveLength(20)
  expect(cards()[0]).toHaveTextContent('to END 44')
  expect(cards()[1]).toHaveTextContent('to END 6')
  expect(cards()[2]).toHaveTextContent('to END 2')
  expect(cards()[3]).toHaveTextContent('to END 0')
  expect(screen.queryByRole('link', { name: /to END 57/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
  expect(cards()[0]).toHaveTextContent('to END 44')
})

test('moves routes with no bus below routes that have one', async () => {
  located()
  const eta = new Date(Date.now() + 3 * 60000).toISOString()
  vi.stubGlobal('fetch', async (url) => {
    if (url.startsWith('/api/')) return Response.json(stops(3))
    return Response.json({
      data: [{ route: '3', dir: 'O', service_type: 1, seq: 1, eta_seq: 1, eta }],
    })
  })
  show()
  await waitFor(() =>
    expect(screen.getAllByRole('link', { name: /to END/ })[0]).toHaveTextContent('to END 2'),
  )
})

const threeServices = () => {
  const [stop] = stops(1)
  return [{ ...stop, routes: [1, 2, 3].map((n) => ({ ...stop.routes[0], serviceType: n })) }]
}

test('labels special departures and drops repeats in the stop view', async () => {
  located()
  const soon = new Date(Date.now() + 3 * 60000).toISOString()
  const later = new Date(Date.now() + 9 * 60000).toISOString()
  vi.stubGlobal('fetch', async (url) => {
    if (url.startsWith('/api/')) return Response.json(threeServices())
    const entry = { route: '1', dir: 'O', seq: 1, eta_seq: 1 }
    return Response.json({
      data: [soon, soon, later].map((eta, i) => ({ ...entry, service_type: i + 1, eta })),
    })
  })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'By stop' }))
  await waitFor(() => expect(screen.getAllByRole('link', { name: /to END 0/ })).toHaveLength(2))
  expect(screen.getByRole('link', { name: /Special 3/ })).toHaveTextContent('9 min')
})

test('says when live times fail in the stop view', async () => {
  located()
  vi.stubGlobal('fetch', async (url) => {
    if (url.startsWith('/api/')) return Response.json(stops(1))
    throw new Error('blocked')
  })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'By stop' }))
  expect(await screen.findByText('Times unavailable')).toBeInTheDocument()
})

test('the map tab keeps a chosen place and shows its stops', async () => {
  located()
  api(stops(2))
  const { default: App } = await import('../App.jsx')
  window.history.pushState({}, '', '/?lat=22.2938&lng=114.1687&name=STAR%20FERRY')
  render(<App />)
  const tab = await screen.findByRole('link', { name: 'Map' })
  expect(tab).toHaveAttribute('href', '/map?lat=22.2938&lng=114.1687&name=STAR%20FERRY')
  fireEvent.click(tab)
  expect(await screen.findByRole('heading', { name: 'Map near STAR FERRY' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Use my location' })).toHaveAttribute('href', '/map')
})
