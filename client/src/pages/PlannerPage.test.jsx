import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import PlannerPage from './PlannerPage.jsx'

const drawn = vi.hoisted(() => ({ props: null }))
vi.mock('../components/MapView.jsx', () => ({
  default: (props) => {
    drawn.props = props
    return null
  },
}))
beforeEach(() => {
  drawn.props = null
  localStorage.clear()
})

const leg = (route, from, to, fare) => ({
  co: 'KMB',
  route,
  bound: 'O',
  serviceType: 1,
  destination: 'END',
  operator: 'KMB',
  board: { stopId: from, name: `STOP ${from}`, seq: 3, lat: 22.3, lng: 114.17 },
  alight: { stopId: to, name: `STOP ${to}`, seq: 9, lat: 22.31, lng: 114.18 },
  path: [
    [22.3, 114.17],
    [22.31, 114.18],
  ],
  stops: 6,
  fare,
  minutes: 12,
})
const walk = (to, minutes, metres) => ({
  type: 'walk',
  from: { lat: 22.29, lng: 114.16, name: null },
  to: { lat: 22.3, lng: 114.17, name: to },
  metres,
  minutes,
  path: [
    [22.29, 114.16],
    [22.3, 114.17],
  ],
})
const twoBuses = (() => {
  const legs = [leg('1A', 'A', 'B', 6.7), leg('2', 'C', 'D', 5.1)]
  return {
    legs,
    steps: [
      walk('STOP A', 3, 200),
      { type: 'bus', leg: legs[0] },
      walk('STOP C', 1, 40),
      { type: 'bus', leg: legs[1] },
      walk(null, 4, 260),
    ],
    walkMetres: 500,
    stopCount: 12,
    fare: 11.8,
    minutes: 37,
  }
})()
const oneBus = (() => {
  const legs = [leg('9', 'E', 'F', null)]
  return {
    legs,
    steps: [walk('STOP E', 2, 150), { type: 'bus', leg: legs[0] }, walk(null, 0, 10)],
    walkMetres: 160,
    stopCount: 6,
    fare: null,
    minutes: 40,
  }
})()
const ends = '?fromLat=22.3&fromLng=114.17&fromName=Home&toLat=22.31&toLng=114.18&toName=PIER'

function serve(journeys = [twoBuses, oneBus], walkOnly = null) {
  const eta = new Date(Date.now() + 5 * 60000).toISOString()
  const fetch = vi.fn(async (url) => {
    if (url.startsWith('/api/plan')) return Response.json({ walkOnly, journeys })
    if (url.startsWith('/api/walk'))
      return Response.json({ path: [[22.295, 114.165]], metres: 260 })
    return Response.json({
      data: [{ route: '1A', dir: 'O', service_type: 1, seq: 3, eta_seq: 1, eta }],
    })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function Where() {
  return <output>{useLocation().search}</output>
}
const show = (query) =>
  render(
    <MemoryRouter initialEntries={[`/plan${query}`]}>
      <PlannerPage />
      <Where />
    </MemoryRouter>,
  )
const planCalls = (fetch) => fetch.mock.calls.filter(([url]) => url.startsWith('/api/plan'))
const cards = () => [...document.querySelectorAll('button.journey')]

test('waits for a destination, picked by place', () => {
  const fetch = serve()
  show('?fromLat=22.3&fromLng=114.17&fromName=Home')
  expect(planCalls(fetch)).toHaveLength(0)
  expect(screen.getByRole('link', { name: 'To Choose a destination' })).toHaveAttribute(
    'href',
    '/plan/pick/to?fromLat=22.3&fromLng=114.17&fromName=Home',
  )
})

test('plans from your location by default', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }) },
  })
  const fetch = serve()
  show('?toLat=22.31&toLng=114.18&toName=PIER')
  await screen.findByText('$11.8')
  expect(screen.getByRole('link', { name: 'From Your location' })).toHaveAttribute(
    'href',
    '/plan/pick/from?toLat=22.31&toLng=114.18&toName=PIER',
  )
  expect(planCalls(fetch)[0][0]).toBe(
    '/api/plan?fromLat=22.3&fromLng=114.17&toLat=22.31&toLng=114.18',
  )
})

test('lists journeys in the order given with their total time', async () => {
  serve()
  show(ends)
  await screen.findByText('37 min')
  expect(cards().map((c) => c.textContent)).toEqual([
    expect.stringContaining('37 min'),
    expect.stringContaining('40 min'),
  ])
  await waitFor(() => expect(screen.getByText(/Next 1A/)).toHaveTextContent('5 min'))
  expect(screen.getByText('Fare not available')).toBeInTheDocument()
})

test('sorts by shortest time until you pick another order, and remembers it', async () => {
  const fetch = serve()
  show(ends)
  await screen.findByText('37 min')
  const sorts = screen.getByRole('group', { name: 'Sort by' })
  expect(within(sorts).getByRole('button', { name: 'Shortest time' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(within(sorts).getByRole('button', { name: 'Most direct' })).toBeInTheDocument()
  fireEvent.click(within(sorts).getByRole('button', { name: 'Cheapest' }))
  await waitFor(() => expect(planCalls(fetch).at(-1)[0]).toMatch(/&sort=cheapest$/))
  expect(within(sorts).getByRole('button', { name: 'Cheapest' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(JSON.parse(localStorage.getItem('planSort:v1'))).toBe('cheapest')
})

test('plans in the order picked last time', async () => {
  localStorage.setItem('planSort:v1', JSON.stringify('direct'))
  const fetch = serve()
  show(ends)
  await screen.findByText('37 min')
  expect(planCalls(fetch)[0][0]).toMatch(/&sort=direct$/)
})

test('says plainly when the first bus has no time', async () => {
  serve().mockImplementation(async (url) =>
    url.startsWith('/api/plan')
      ? Response.json({ walkOnly: null, journeys: [twoBuses] })
      : Response.json({
          data: [{ route: '1A', dir: 'O', service_type: 1, seq: 3, eta_seq: 1, eta: null }],
        }),
  )
  show(ends)
  await waitFor(() =>
    expect(document.querySelector('.journey-next')).toHaveTextContent('1A: No buses scheduled'),
  )
  expect(screen.queryByText(/Next 1A/)).not.toBeInTheDocument()
})

test('selects the first journey and draws its buses and walks', async () => {
  serve()
  show(ends)
  await screen.findByText('37 min')
  expect(cards()[0]).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(drawn.props?.lines).toEqual(twoBuses.legs.map((l) => l.path)))
  expect(drawn.props.walks).toHaveLength(3)
  expect(drawn.props.dots.map((d) => d.kind)).toEqual(expect.arrayContaining(['start', 'end']))
})

test('draws the walks along streets, with the Lands Department credited', async () => {
  const fetch = serve()
  show(ends)
  await screen.findByText('37 min')
  await waitFor(() => expect(drawn.props.credit).toBe('landsd'))
  expect(drawn.props.walks[0]).toEqual([
    [22.29, 114.16],
    [22.295, 114.165],
    [22.3, 114.17],
  ])
  const walks = fetch.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/walk'))
  expect(walks).toHaveLength(3)
  expect(walks[0]).toBe('/api/walk?fromLat=22.29&fromLng=114.16&toLat=22.3&toLng=114.17')
})

test('shows each step of the selected journey', async () => {
  serve()
  show(ends)
  await screen.findByText('37 min')
  expect(screen.getByText('Walk 3 min to STOP A')).toBeInTheDocument()
  expect(screen.getByText('Walk 1 min to STOP C')).toBeInTheDocument()
  expect(screen.getByText('Walk 4 min to PIER')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Board at STOP A/ })).toHaveAttribute(
    'href',
    '/route/KMB/1A/O/1?stop=3',
  )
})

test('tapping another journey selects it and redraws', async () => {
  serve()
  show(ends)
  await screen.findByText('40 min')
  fireEvent.click(cards()[1])
  expect(cards()[1]).toHaveAttribute('aria-pressed', 'true')
  expect(cards()[0]).toHaveAttribute('aria-pressed', 'false')
  await waitFor(() => expect(drawn.props.lines).toEqual(oneBus.legs.map((l) => l.path)))
  expect(screen.getByText('Walk to PIER')).toBeInTheDocument()
})

// Hong Kong keeps UTC+8 all year.
const hongKong = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString()

test('plans for a chosen time, without live countdowns', async () => {
  const at = Date.now() + 2 * 3600 * 1000
  const fetch = serve()
  show(`${ends}&at=${at}`)
  await screen.findByText('37 min')
  expect(planCalls(fetch)[0][0]).toContain(`&at=${at}`)
  expect(fetch.mock.calls.every(([url]) => /^\/api\/(plan|walk)/.test(url))).toBe(true)
  expect(screen.queryByText(/Next 1A/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Leave at…' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByLabelText('Time')).toHaveValue(hongKong(at).slice(11, 16))
})

test('picks a time to leave, and goes back to now', () => {
  serve()
  show(ends)
  expect(screen.getByRole('button', { name: 'Leave now' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'Leave at…' }))
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '18:30' } })
  const day = screen.getByLabelText('Day')
  fireEvent.change(day, { target: { value: day.options[1].value } })
  const at = Number(
    new URLSearchParams(screen.getByRole('status', { name: '' }).textContent).get('at'),
  )
  expect(hongKong(at).slice(11, 16)).toBe('18:30')
  expect(hongKong(at).slice(0, 10)).toBe(day.options[1].value)
  expect(day.options[0]).toHaveTextContent('Today')
  expect(day.options).toHaveLength(7)
  fireEvent.click(screen.getByRole('button', { name: 'Swap from and to' }))
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent(`at=${at}`)
  fireEvent.click(screen.getByRole('button', { name: 'Leave now' }))
  expect(screen.getByRole('status', { name: '' })).not.toHaveTextContent(/[?&]at=/)
})

test('says to walk when the two ends are close', async () => {
  serve([], { metres: 250, minutes: 4 })
  show(ends)
  expect(await screen.findByText(/close enough to walk/)).toHaveTextContent('about 4 min')
})

test('says when nothing connects the two', async () => {
  serve([])
  show(ends)
  expect(await screen.findByText(/No buses running now make this trip/)).toBeInTheDocument()
})

test('swaps the two ends', () => {
  serve()
  show(ends)
  fireEvent.click(screen.getByRole('button', { name: 'Swap from and to' }))
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
    '?fromLat=22.31&fromLng=114.18&fromName=PIER&toLat=22.3&toLng=114.17&toName=Home',
  )
})

test('saves the destination under its name, and unsaves it', () => {
  serve()
  show(ends)
  expect(screen.queryByRole('button', { name: /Save as/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save PIER' }))
  expect(JSON.parse(localStorage.getItem('places:v1'))).toEqual([
    { label: 'PIER', name: 'PIER', lat: 22.31, lng: 114.18 },
  ])
  const saved = screen.getByRole('button', { name: 'Saved PIER' })
  expect(saved).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(saved)
  expect(JSON.parse(localStorage.getItem('places:v1'))).toEqual([])
})

test('a time that has already gone by is planned as leaving now', async () => {
  const fetch = serve()
  show(`${ends}&at=${Date.now() - 3 * 3600 * 1000}`)
  await screen.findByText('37 min')
  expect(planCalls(fetch)[0][0]).not.toContain('&at=')
  expect(screen.getByRole('button', { name: 'Leave now' })).toHaveAttribute('aria-pressed', 'true')
})

test('a time picked earlier than now is for the next day, and the pickers stay', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T14:00:00+08:00'))
  serve()
  show(ends)
  fireEvent.click(screen.getByRole('button', { name: 'Leave at…' }))
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '09:00' } })
  const at = Number(
    new URLSearchParams(screen.getByRole('status', { name: '' }).textContent).get('at'),
  )
  expect(hongKong(at).slice(0, 16)).toBe('2026-12-29T09:00')
  expect(screen.getByLabelText('Day')).toHaveValue('2026-12-29')
  vi.useRealTimers()
})

test('swaps a chosen start into the destination', () => {
  serve()
  show('?fromLat=22.3&fromLng=114.17&fromName=Home')
  fireEvent.click(screen.getByRole('button', { name: 'Swap from and to' }))
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
    '?toLat=22.3&toLng=114.17&toName=Home',
  )
})

test('cannot swap until there is a destination, so both ends are never your location', () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }) },
  })
  serve()
  show('')
  expect(screen.getByRole('button', { name: 'Swap from and to' })).toBeDisabled()
})
