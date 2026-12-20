import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, test, vi } from 'vitest'
import SearchPage from './SearchPage.jsx'

const route = (name, destination) => ({
  co: 'KMB',
  route: name,
  bound: 'O',
  serviceType: 1,
  origin: 'SAU MAU PING',
  destination,
  operator: 'KMB',
})
const cache = (list) =>
  localStorage.setItem('routes:v3', JSON.stringify({ at: Date.now(), routes: list }))

function Where() {
  const { pathname, search } = useLocation()
  return <output>{pathname + search}</output>
}
const show = (url = '/search') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <SearchPage />
      <Where />
    </MemoryRouter>,
  )
const type = (value) => fireEvent.change(screen.getByRole('combobox'), { target: { value } })
const server = (body) => vi.stubGlobal('fetch', async () => Response.json(body))

test('shows cached route numbers before the server answers', () => {
  cache([route('1A', 'STAR FERRY'), route('2', 'SO UK')])
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  show()
  type('1a')
  expect(screen.getByRole('option', { name: /1A/ })).toHaveTextContent('SAU MAU PING → STAR FERRY')
  expect(screen.getAllByRole('option')).toHaveLength(1)
})

test('adds destination and stop matches from the server', async () => {
  cache([])
  server({
    routes: [route('1A', 'STAR FERRY')],
    stops: [{ co: 'KMB', stopId: 'S', name: 'STAR FERRY PIER', lat: 22.2938, lng: 114.1687 }],
  })
  show()
  type('star')
  expect(await screen.findByRole('option', { name: /STAR FERRY PIER/ })).toHaveAttribute(
    'href',
    '/stop/KMB/S',
  )
  expect(screen.getByRole('option', { name: /1A/ })).toBeInTheDocument()
})

test('opens a route and remembers it', async () => {
  cache([route('1A', 'STAR FERRY')])
  server({ routes: [], stops: [] })
  const view = show()
  type('1a')
  fireEvent.click(screen.getByRole('option'))
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent('/route/KMB/1A/O/1')
  view.unmount()
  show()
  expect(screen.getByRole('heading', { name: 'Recent' })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: /1A/ })).toBeInTheDocument()
})

test('opens results from the keyboard', () => {
  cache([route('1', 'STAR FERRY'), route('1A', 'STAR FERRY')])
  server({ routes: [], stops: [] })
  show()
  type('1')
  const input = screen.getByRole('combobox')
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
  fireEvent.keyDown(input, { key: 'ArrowUp' })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent('/route/KMB/1/O/1')
})

test('says when nothing matches', async () => {
  cache([])
  server({ routes: [], stops: [] })
  show()
  type('zzz')
  expect(await screen.findByText('No routes, stops or places match “zzz”.')).toBeInTheDocument()
})

test('offers retry when the server fails and nothing is cached', async () => {
  cache([])
  vi.stubGlobal('fetch', async () => Response.json({ error: 'x' }, { status: 500 }))
  show()
  type('star')
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByText(/No routes or stops/)).not.toBeInTheDocument())
})

test('names the stop that a route only passes through', async () => {
  cache([])
  server({
    routes: [{ ...route('42', 'TSING YI'), via: 'CHEUNG SHA WAN PATH, CHEUNG CHING BUS TERMINUS' }],
    stops: [],
  })
  show()
  type('cheung')
  const option = await screen.findByRole('option', { name: /42/ })
  expect(option).toHaveTextContent('Stops at CHEUNG SHA WAN PATH, CHEUNG CHING BUS TERMINUS')
})

test('lists stops before the routes that only pass through them', async () => {
  cache([])
  server({
    routes: [route('2', 'STAR FERRY'), { ...route('42', 'TSING YI'), via: 'CHEUNG SHA WAN PATH' }],
    stops: [{ co: 'KMB', stopId: 'S', name: 'CHEUNG SHA WAN PATH', lat: 22.33, lng: 114.15 }],
  })
  show()
  type('cheung')
  await screen.findByRole('option', { name: /42/ })
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(headings).toEqual(['Routes', 'Stops', 'Routes passing these stops'])
})

test('escape leaves for the home page when search was the first page', () => {
  cache([])
  server({ routes: [], stops: [] })
  render(
    <MemoryRouter initialEntries={['/search']}>
      <SearchPage />
      <Where />
    </MemoryRouter>,
  )
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent(/^\/$/)
})

const park = { name: 'OCEAN PARK', address: 'SOUTHERN', lat: 22.2457, lng: 114.1746 }

test('lists places that open the buses near them', async () => {
  cache([])
  server({ routes: [], stops: [], places: [park] })
  show()
  type('ocean')
  expect(await screen.findByRole('option', { name: /OCEAN PARK/ })).toHaveAttribute(
    'href',
    '/?lat=22.2457&lng=114.1746&name=OCEAN+PARK',
  )
  expect(screen.getByText('Places from Overture Maps and OpenStreetMap')).toBeInTheDocument()
})

test('offers only locations while picking one', async () => {
  cache([route('1A', 'STAR FERRY')])
  server({ routes: [route('1A', 'STAR FERRY')], stops: [], places: [] })
  show('/search?pick=nearby')
  type('1a')
  expect(await screen.findByText(/No stops or places match/)).toBeInTheDocument()
  expect(screen.queryByRole('option')).not.toBeInTheDocument()
})

test('warns when places could not be looked up', async () => {
  cache([])
  server({ routes: [], stops: [], places: [], placesError: true })
  show()
  type('ocean')
  expect(await screen.findByText('Places couldn’t be searched just now.')).toBeInTheDocument()
})

test('offers saved buses before anything is typed', () => {
  cache([])
  localStorage.setItem(
    'favourites:v1',
    JSON.stringify([{ ...route('1A', 'STAR FERRY'), id: 'x', seq: 4, stopName: 'MIDDLE ROAD' }]),
  )
  show()
  expect(screen.getByRole('option', { name: /MIDDLE ROAD/ })).toHaveAttribute(
    'href',
    '/route/KMB/1A/O/1?stop=4',
  )
})

test('tells apart stops that share a name', async () => {
  cache([])
  const stop = (stopId, towards) => ({
    co: 'KMB',
    stopId,
    name: 'PIER',
    lat: 22.3,
    lng: 114.1,
    towards,
  })
  server({ routes: [], stops: [stop('A', ['CENTRAL']), stop('B', ['SHA TIN', 'MEI FOO'])] })
  show()
  type('pier')
  const options = await screen.findAllByRole('option', { name: /PIER/ })
  expect(options[0]).toHaveTextContent('Towards CENTRAL')
  expect(options[1]).toHaveTextContent('Towards SHA TIN, MEI FOO')
})

test('shows stops while the place lookup is still going', async () => {
  cache([])
  vi.stubGlobal('fetch', (url) =>
    url.startsWith('/api/search/places')
      ? new Promise(() => {})
      : Promise.resolve(
          Response.json({
            routes: [],
            stops: [{ co: 'KMB', stopId: 'S', name: 'PIER ROAD', lat: 22.3, lng: 114.1 }],
          }),
        ),
  )
  show()
  type('pier')
  expect(await screen.findByRole('option', { name: /PIER ROAD/ })).toBeInTheDocument()
  expect(screen.queryByText(/No routes, stops or places/)).not.toBeInTheDocument()
})

test('removes one recent search, or clears them all', () => {
  localStorage.setItem(
    'recent:v1',
    JSON.stringify([
      { key: 'a', to: '/route/KMB/1A/O/1', number: '1A', title: 'to STAR FERRY' },
      { key: 'b', to: '/route/KMB/2/O/1', number: '2', title: 'to SO UK' },
    ]),
  )
  cache([])
  server({ routes: [], stops: [] })
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Remove 1A to STAR FERRY from recent' }))
  expect(screen.queryByRole('option', { name: /STAR FERRY/ })).not.toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('recent:v1'))).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Clear recent searches' }))
  expect(screen.queryByRole('heading', { name: 'Recent' })).not.toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('recent:v1'))).toEqual([])
})
