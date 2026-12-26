import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test, vi } from 'vitest'
import RoutePage from './RoutePage.jsx'

const drawn = vi.hoisted(() => ({ props: null }))
vi.mock('../components/MapView.jsx', () => ({
  default: (props) => {
    drawn.props = props
    return props.children ?? null
  },
}))

const variant = {
  co: 'KMB',
  route: '1A',
  bound: 'O',
  serviceType: 1,
  origin: 'SAU MAU PING',
  destination: 'STAR FERRY',
  operator: 'KMB',
}
const stops = [1, 2, 3].map((seq) => ({
  seq,
  stopId: `S${seq}`,
  name: `STOP ${seq}`,
  lat: 22.3 + seq / 100,
  lng: 114.17,
  fare: seq === 3 ? null : 6.7,
}))

const noTimes = { WD: [], SAT: [], SUN: [] }

function serve({
  variants = [variant],
  eta = 2,
  remark = '',
  timetable = noTimes,
  shape = null,
} = {}) {
  vi.stubGlobal('fetch', async (url) => {
    if (url.endsWith('/timetable')) return Response.json(timetable)
    if (url === '/api/routes/KMB/1A') return Response.json({ variants })
    if (url.startsWith('/api/routes/')) return Response.json({ ...variant, stops, shape })
    const time = eta === null ? null : new Date(Date.now() + eta * 60000).toISOString()
    const entry = { route: '1A', dir: 'O', service_type: 1, eta_seq: 1, eta: time, rmk_en: remark }
    return Response.json({ data: [1, 2, 3].map((seq) => ({ ...entry, seq })) })
  })
}

const at = (latitude) =>
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude, longitude: 114.17 } }) },
  })

const show = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/route/KMB/1A/O/1${query}`]}>
      <Routes>
        <Route path="/route/:co/:route/:bound/:serviceType" element={<RoutePage />} />
      </Routes>
    </MemoryRouter>,
  )

const stopButton = (n) => screen.getByRole('button', { name: new RegExp(`STOP ${n}`) })
const expanded = async (n) => {
  await screen.findByRole('button', { name: new RegExp(`STOP ${n}`), expanded: true })
}

test('opens at the stop nearest to you with its countdown', async () => {
  at(22.3301)
  serve()
  const { container } = show()
  await expanded(3)
  expect(await screen.findByText(/min/)).toBeInTheDocument()
  expect(container.querySelector('.stop-times')).toHaveTextContent('2 min')
  expect(screen.getByText('Fare not available')).toBeInTheDocument()
})

test('lets the link choose the stop, then follows taps', async () => {
  at(22.3301)
  serve()
  show('?stop=2')
  await expanded(2)
  expect(screen.getByText('Fare from here $6.7')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Walk here' })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/dir/?api=1&destination=22.32,114.17&travelmode=walking',
  )
  fireEvent.click(stopButton(1))
  expect(stopButton(1)).toHaveAttribute('aria-expanded', 'true')
  expect(stopButton(2)).toHaveAttribute('aria-expanded', 'false')
})

test('says when no bus is scheduled', async () => {
  serve({ eta: null })
  show('?stop=1')
  expect(await screen.findByText('No buses scheduled')).toBeInTheDocument()
})

test('hides the direction switch for a single bound', async () => {
  serve()
  show('?stop=1')
  await expanded(1)
  expect(screen.queryByRole('link', { name: /⇄|To SAU/ })).not.toBeInTheDocument()
})

test('offers the other direction and special departures', async () => {
  serve({
    variants: [variant, { ...variant, bound: 'I' }, { ...variant, serviceType: 2 }],
  })
  show('?stop=1')
  expect(await screen.findByRole('link', { name: 'To SAU MAU PING' })).toHaveAttribute(
    'href',
    '/route/KMB/1A/I/1',
  )
  expect(screen.getByRole('link', { name: 'Special 2' })).toHaveAttribute(
    'href',
    '/route/KMB/1A/O/2',
  )
})

test('saves the open stop', async () => {
  serve()
  show('?stop=2')
  await expanded(2)
  const star = screen.getByRole('button', { name: 'Save' })
  expect(star).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(star)
  expect(screen.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true')
  expect(JSON.parse(localStorage.getItem('favourites:v1'))).toMatchObject([
    { id: 'KMB|1A|O|1|S2|2', stopName: 'STOP 2', seq: 2, destination: 'STAR FERRY' },
  ])
})

test('says so when the route does not exist', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'Route not found' }, { status: 404 }))
  show()
  expect(await screen.findByText('Route not found.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
})

test('shows the timetable when asked, wrapping times past midnight', async () => {
  serve({
    timetable: {
      WD: [{ start: '07:12', end: '07:39', headwayMin: 9 }],
      SAT: [{ start: '25:10', end: null, headwayMin: null }],
      SUN: [],
    },
  })
  show('?stop=1')
  fireEvent.click(await screen.findByRole('button', { name: 'Timetable' }))
  expect(await screen.findByText('07:12–07:39 · every 9 min')).toBeInTheDocument()
  expect(screen.getByText('01:10')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Sun & public holidays' })).toBeInTheDocument()
  expect(screen.getAllByText('No service listed')).toHaveLength(1)
})

test('says when there is no timetable', async () => {
  serve()
  show('?stop=1')
  fireEvent.click(await screen.findByRole('button', { name: 'Timetable' }))
  expect(await screen.findByText('Timetable not available')).toBeInTheDocument()
})

test('copies the link where the device has no share menu', async () => {
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  serve()
  show('?stop=1')
  fireEvent.click(await screen.findByRole('button', { name: 'Share' }))
  expect(await screen.findByText('Link copied')).toBeInTheDocument()
  expect(writeText).toHaveBeenCalledWith(window.location.href)
})

test('uses the share menu where there is one', async () => {
  const share = vi.fn(async () => {})
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  serve()
  show('?stop=1')
  fireEvent.click(await screen.findByRole('button', { name: 'Share' }))
  expect(share).toHaveBeenCalledWith({
    title: '1A to STAR FERRY',
    url: window.location.href,
  })
  delete navigator.share
})

test('lists two departures that read the same after midnight wraps', async () => {
  const errors = vi.spyOn(console, 'error')
  const time = (start) => ({ start, end: null, headwayMin: null })
  serve({ timetable: { WD: [time('00:10'), time('24:10')], SAT: [], SUN: [] } })
  show('?stop=1')
  fireEvent.click(await screen.findByRole('button', { name: 'Timetable' }))
  expect(await screen.findAllByText('00:10')).toHaveLength(2)
  expect(errors).not.toHaveBeenCalled()
})

test('counts each visit to a route', async () => {
  serve()
  const first = show('?stop=1')
  await expanded(1)
  first.unmount()
  show('?stop=2')
  await expanded(2)
  expect(JSON.parse(localStorage.getItem('visits:v1'))).toEqual({ 'KMB|1A|O|1': 2 })
})

test('does not count a route that does not exist', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'x' }, { status: 404 }))
  show()
  await screen.findByText('Route not found.')
  expect(localStorage.getItem('visits:v1')).toBeNull()
})

test('draws the route along the roads it takes when that is known', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  const shape = [
    [22.31, 114.17],
    [22.32, 114.2],
    [22.33, 114.17],
  ]
  serve({ shape })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Map' }))
  await waitFor(() => expect(drawn.props?.lines).toEqual([shape]))
})

test('the map shows the nearest stop’s next bus, where it probably is, and takes taps on stops', async () => {
  at(22.3301)
  serve({ eta: 3 })
  show()
  await expanded(3)
  fireEvent.click(screen.getByRole('button', { name: 'Map' }))
  const card = await screen.findByRole('region', { name: 'STOP 3' })
  await waitFor(() => expect(card).toHaveTextContent('Next bus: 3 min'))
  expect(card).toHaveTextContent('You’re at this stop')
  expect(drawn.props.buses).toHaveLength(1)
  act(() => drawn.props.onDotClick('1'))
  expect(stopButton(1)).toHaveAttribute('aria-expanded', 'true')
  expect(await screen.findByRole('region', { name: 'STOP 1' })).toBeInTheDocument()
})
