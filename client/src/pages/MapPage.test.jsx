import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import MapPage from './MapPage.jsx'

const drawn = vi.hoisted(() => ({ props: null }))
vi.mock('../components/MapView.jsx', () => ({
  default: (props) => {
    drawn.props = props
    return null
  },
}))

const stop = (stopId, name, lat = 22.3, lng = 114.17) => ({
  co: 'KMB',
  stopId,
  name,
  lat,
  lng,
  distance: 50,
  routes: [
    {
      co: 'KMB',
      route: '1A',
      bound: 'O',
      serviceType: 1,
      seq: 3,
      destination: 'STAR FERRY',
      operator: 'KMB',
    },
  ],
})

let fetch
beforeEach(() => {
  drawn.props = null
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }) },
  })
  const eta = new Date(Date.now() + 4 * 60000).toISOString()
  fetch = vi.fn(async (url) => {
    if (url.startsWith('/api/stops/nearby')) return Response.json([stop('S1', 'NATHAN ROAD')])
    return Response.json({
      data: [{ route: '1A', dir: 'O', service_type: 1, seq: 3, eta_seq: 1, eta }],
    })
  })
  vi.stubGlobal('fetch', fetch)
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/map']}>
      <MapPage />
    </MemoryRouter>,
  )
const nearbyCalls = () =>
  fetch.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/stops/nearby'))
const ready = () => waitFor(() => expect(drawn.props?.dots.length).toBeGreaterThan(1))

test('shows you and the stops around you', async () => {
  show()
  await ready()
  expect(drawn.props.dots.map((d) => d.kind)).toEqual(['you', 'stop'])
  expect(drawn.props.focus.slice(0, 2)).toEqual([22.3, 114.17])
})

test('loads the stops around wherever the map is moved to', async () => {
  show()
  await ready()
  act(() => drawn.props.onMove({ lat: 22.32, lng: 114.19, zoom: 15 }))
  await waitFor(() =>
    expect(nearbyCalls().at(-1)).toBe('/api/stops/nearby?lat=22.32&lng=114.19&radius=800'),
  )
})

test('asks you to zoom in when too far out to show stops', async () => {
  show()
  await ready()
  const calls = nearbyCalls().length
  act(() => drawn.props.onMove({ lat: 22.32, lng: 114.19, zoom: 12 }))
  expect(await screen.findByText('Zoom in to see stops')).toBeInTheDocument()
  expect(drawn.props.dots.map((d) => d.kind)).toEqual(['you'])
  expect(nearbyCalls()).toHaveLength(calls)
})

test('tapping a stop shows its next buses and a link to it', async () => {
  show()
  await ready()
  act(() => drawn.props.onDotClick('KMB|S1'))
  expect(screen.getByRole('heading', { name: 'NATHAN ROAD' })).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByText(/STAR FERRY/).closest('li')).toHaveTextContent('4 min'),
  )
  expect(screen.getByRole('link', { name: 'Open stop' })).toHaveAttribute('href', '/stop/KMB/S1')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('heading', { name: 'NATHAN ROAD' })).not.toBeInTheDocument()
})

test('my location centres the map on you again', async () => {
  show()
  await ready()
  const before = drawn.props.focus
  act(() => drawn.props.onLocate())
  await waitFor(() => expect(drawn.props.focus).not.toEqual(before))
  expect(drawn.props.focus.slice(0, 2)).toEqual([22.3, 114.17])
})

test('lists the soonest buses first, and routes with no bus last', async () => {
  const soon = new Date(Date.now() + 2 * 60000).toISOString()
  const route = (name, seq) => ({
    ...stop().routes[0],
    route: name,
    seq,
    destination: `END ${name}`,
  })
  fetch.mockImplementation(async (url) => {
    if (url.startsWith('/api/stops/nearby')) {
      return Response.json([
        { ...stop('S1', 'NATHAN ROAD'), routes: [route('IDLE', 1), route('SOON', 2)] },
      ])
    }
    return Response.json({
      data: [{ route: 'SOON', dir: 'O', service_type: 1, seq: 2, eta_seq: 1, eta: soon }],
    })
  })
  show()
  await ready()
  act(() => drawn.props.onDotClick('KMB|S1'))
  await waitFor(() =>
    expect(screen.getByText('to END SOON').closest('li')).toHaveTextContent('2 min'),
  )
  const order = screen.getAllByText(/^to END/).map((el) => el.textContent)
  expect(order).toEqual(['to END SOON', 'to END IDLE'])
})

test('a note in place of a time sits under the destination', async () => {
  const note = 'This route only operates on school days'
  fetch.mockImplementation(async (url) => {
    if (url.startsWith('/api/stops/nearby')) return Response.json([stop('S1', 'NATHAN ROAD')])
    return Response.json({
      data: [{ route: '1A', dir: 'O', service_type: 1, seq: 3, eta_seq: 1, eta: '', rmk_en: note }],
    })
  })
  show()
  await ready()
  act(() => drawn.props.onDotClick('KMB|S1'))
  const remark = await screen.findByText(note)
  expect(remark.closest('.stop-sheet-place')).toHaveTextContent('to STAR FERRY')
})
