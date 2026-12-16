import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, test, vi } from 'vitest'
import PlannerPage from './PlannerPage.jsx'

vi.mock('../components/MapView.jsx', () => ({ default: () => null }))

const leg = (route, from, to, fare) => ({
  co: 'KMB',
  route,
  bound: 'O',
  serviceType: 1,
  destination: 'END',
  operator: 'KMB',
  board: { stopId: from, name: `STOP ${from}`, seq: 3, lat: 22.3, lng: 114.17 },
  alight: { stopId: to, name: `STOP ${to}`, seq: 9, lat: 22.31, lng: 114.18 },
  path: [[22.3, 114.17]],
  stops: 6,
  fare,
  minutes: 12,
})
const journey = { legs: [leg('1A', 'A', 'B', 6.7), leg('2', 'B', 'C', 5.1)], walkMetres: 240, stopCount: 12, fare: 11.8, minutes: 32 }
const ends = '?fromLat=22.3&fromLng=114.17&fromName=Home&toLat=22.31&toLng=114.18&toName=PIER'

function serve(journeys = [journey]) {
  const eta = new Date(Date.now() + 5 * 60000).toISOString()
  const fetch = vi.fn(async (url) => {
    if (url.startsWith('/api/plan')) return Response.json({ journeys })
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

test('waits for a destination', () => {
  const fetch = serve()
  show('?fromLat=22.3&fromLng=114.17&fromName=Home')
  expect(planCalls(fetch)).toHaveLength(0)
  expect(screen.getByRole('link', { name: 'To Choose a destination' })).toHaveAttribute(
    'href',
    '/search?fromLat=22.3&fromLng=114.17&fromName=Home&pick=to',
  )
})

test('plans from your location once it is known', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }) },
  })
  const fetch = serve()
  show('?toLat=22.31&toLng=114.18&toName=PIER')
  await screen.findByText('$11.8')
  expect(planCalls(fetch)[0][0]).toBe(
    '/api/plan?fromLat=22.3&fromLng=114.17&toLat=22.31&toLng=114.18&sort=time',
  )
})

test('shows each journey with the first bus counting down', async () => {
  serve()
  show(ends)
  expect(await screen.findByText('~32 min')).toBeInTheDocument()
  expect(screen.getByText('240 m walk')).toBeInTheDocument()
  expect(screen.getByText('$11.8')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText(/Next 1A/)).toHaveTextContent('5 min'))
  fireEvent.click(screen.getByRole('button', { name: /1A.*2/ }))
  expect(screen.getAllByText(/Board at/)).toHaveLength(2)
  expect(screen.getByRole('link', { name: /Board at STOP A/ })).toHaveAttribute(
    'href',
    '/route/KMB/1A/O/1?stop=3',
  )
})

test('asks again when sorted by fare', async () => {
  const fetch = serve([{ ...journey, fare: null }])
  show(ends)
  expect(await screen.findByText('Fare not available')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Cheapest' }))
  await waitFor(() => expect(planCalls(fetch).at(-1)[0]).toContain('sort=fare'))
})

test('says when nothing connects the two', async () => {
  serve([])
  show(ends)
  expect(await screen.findByText(/No bus journeys found within walking distance/)).toBeInTheDocument()
})

test('swaps the two ends', () => {
  serve()
  show(ends)
  fireEvent.click(screen.getByRole('button', { name: 'Swap from and to' }))
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
    '?fromLat=22.31&fromLng=114.18&fromName=PIER&toLat=22.3&toLng=114.17&toName=Home',
  )
})

test('saves the destination as home', () => {
  serve()
  show(ends)
  fireEvent.click(screen.getByRole('button', { name: 'Save as Home' }))
  expect(JSON.parse(localStorage.getItem('places:v1'))).toEqual([
    { label: 'Home', name: 'PIER', lat: 22.31, lng: 114.18 },
  ])
})
