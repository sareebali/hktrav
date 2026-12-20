import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import PlacePickerPage from './PlacePickerPage.jsx'

const times = {
  name: 'Times Square',
  address: 'Matheson Street, Wan Chai District',
  lat: 22.2783587,
  lng: 114.1821064,
  kind: 'mall',
}

const tower = {
  name: 'TIMES SQUARE TOWER ONE',
  address: '1 MATHESON STREET, WAN CHAI DISTRICT',
  lat: 22.27821,
  lng: 114.18257,
  kind: 'address',
}

// Places and street addresses come from two lookups.
function serve(reply = { places: [times] }, streets = { places: [tower] }) {
  const fetch = vi.fn(async (url) => {
    const body = url.startsWith('/api/search/addresses') ? streets : reply
    return body instanceof Error ? Promise.reject(body) : Response.json(body)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
beforeEach(() => localStorage.clear())

function Where() {
  return <output>{useLocation().search}</output>
}
const show = (end, query = '?toLat=22.31&toLng=114.18&toName=PIER') =>
  render(
    <MemoryRouter initialEntries={[`/plan/pick/${end}${query}`]}>
      <Routes>
        <Route path="/plan/pick/:end" element={<PlacePickerPage />} />
        <Route path="/plan" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
const type = (text) => fireEvent.change(screen.getByRole('combobox'), { target: { value: text } })

test('offers your current location first when choosing the start', () => {
  serve()
  show('from')
  expect(screen.getAllByRole('button')[0]).toHaveTextContent('Your location')
})

test('does not offer your location as the destination', () => {
  serve()
  show('to', '')
  expect(screen.queryByText('Your location')).not.toBeInTheDocument()
})

test('choosing your location clears a chosen start', () => {
  serve()
  show('from', '?fromLat=1&fromLng=2&fromName=X&toLat=22.31&toLng=114.18&toName=PIER')
  fireEvent.click(screen.getByRole('button', { name: /Your location/ }))
  expect(screen.getByRole('status')).toHaveTextContent('?toLat=22.31&toLng=114.18&toName=PIER')
})

test('shows saved places', () => {
  localStorage.setItem(
    'places:v1',
    JSON.stringify([{ label: 'Home', name: 'Flat', lat: 1, lng: 2 }]),
  )
  serve()
  show('to', '')
  expect(screen.getByRole('button', { name: /Home/ })).toHaveTextContent('Flat')
})

test('suggests places by name with their address, and no bus stops', async () => {
  const fetch = serve()
  show('to', '')
  type('times sq')
  expect(await screen.findByText('Times Square')).toBeInTheDocument()
  expect(screen.getByText('Matheson Street, Wan Chai District')).toBeInTheDocument()
  expect(await screen.findByText('TIMES SQUARE TOWER ONE')).toBeInTheDocument()
  expect(screen.getByText('Places from Overture Maps and OpenStreetMap')).toBeInTheDocument()
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    '/api/search/places?q=times%20sq',
    '/api/search/addresses?q=times%20sq',
  ])
})

test('looks near the start when there is one', async () => {
  const fetch = serve()
  show('to', '?fromLat=22.3&fromLng=114.17&fromName=Home')
  type('times sq')
  await screen.findByText('Times Square')
  expect(fetch.mock.calls[0][0]).toBe('/api/search/places?q=times%20sq&lat=22.3&lng=114.17')
})

test('picking a place goes back to the plan and remembers it', async () => {
  serve()
  show('to', '?fromLat=22.3&fromLng=114.17&fromName=Home')
  type('times sq')
  fireEvent.click(await screen.findByText('Times Square'))
  expect(screen.getByRole('status')).toHaveTextContent(
    '?fromLat=22.3&fromLng=114.17&fromName=Home&toLat=22.2783587&toLng=114.1821064&toName=Times+Square',
  )
  expect(JSON.parse(localStorage.getItem('recentPlaces:v1'))[0]).toMatchObject({
    name: 'Times Square',
  })
})

test('lists recent places when nothing is typed', () => {
  localStorage.setItem('recentPlaces:v1', JSON.stringify([times]))
  serve()
  show('to', '')
  expect(screen.getByRole('heading', { name: 'Recent' })).toBeInTheDocument()
  expect(screen.getByText('Times Square')).toBeInTheDocument()
})

test('says when places cannot be looked up', async () => {
  serve({ places: [], placesError: true }, { places: [], placesError: true })
  show('to', '')
  type('times sq')
  expect(await screen.findByText(/Couldn’t look up places/)).toBeInTheDocument()
})

test('removes one recent place, or clears them all', () => {
  localStorage.setItem(
    'recentPlaces:v1',
    JSON.stringify([times, { ...times, name: 'Ocean Park', lat: 22.24 }]),
  )
  serve()
  show('to', '')
  fireEvent.click(screen.getByRole('button', { name: 'Remove Times Square from recent' }))
  expect(screen.queryByText('Times Square')).not.toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('recentPlaces:v1'))).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Clear recent places' }))
  expect(screen.queryByRole('heading', { name: 'Recent' })).not.toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('recentPlaces:v1'))).toEqual([])
})

test('suggests from two letters, and shows what a place is when it has no address', async () => {
  serve({ places: [{ ...times, name: 'Mecca', address: '', kind: 'fast_food_restaurant' }] })
  show('to', '')
  type('me')
  expect(await screen.findByText('Mecca')).toBeInTheDocument()
  expect(screen.getByText('Fast food restaurant')).toBeInTheDocument()
})

test('shows places without waiting for street addresses', async () => {
  serve({ places: [times] }, new Promise(() => {}))
  vi.stubGlobal(
    'fetch',
    vi.fn((url) =>
      url.startsWith('/api/search/addresses')
        ? new Promise(() => {})
        : Promise.resolve(Response.json({ places: [times] })),
    ),
  )
  show('to', '')
  type('times sq')
  expect(await screen.findByText('Times Square')).toBeInTheDocument()
})

const spot = (name, address, lat, lng, kind = 'place') => ({ name, address, lat, lng, kind })

test('leaves out places missing a word that another place has', async () => {
  serve(
    {
      places: [
        spot(
          'Runme Shaw Building',
          'Sun Yat-sen Steps, Central and Western District',
          22.2825,
          114.1387,
        ),
        spot('HKUST (Shaw Auditorium)', 'Mona Shaw Plaza, Sai Kung District', 22.3338, 114.263),
      ],
    },
    { places: [spot('RUNME SHAW BUILDING', '90 BONHAM ROAD', 22.2826, 114.1386, 'address')] },
  )
  show('to', '')
  type('hkust shaw building')
  expect(await screen.findByText('HKUST (Shaw Auditorium)')).toBeInTheDocument()
  expect(screen.queryByText('Runme Shaw Building')).not.toBeInTheDocument()
  expect(screen.queryByText('RUNME SHAW BUILDING')).not.toBeInTheDocument()
})

test('keeps every place when none has all the words, closest match first', async () => {
  serve(
    {
      places: [
        spot('Cheung Sha Wan Station', 'Sham Shui Po District', 22.3354, 114.1563),
        spot('Mecca Halal Foods', 'Un Chau St', 22.3375, 114.1567, 'restaurant'),
      ],
    },
    { places: [] },
  )
  show('to', '')
  type('mecca cheung sha wan')
  expect(await screen.findByText('Mecca Halal Foods')).toBeInTheDocument()
  const names = screen.getAllByText(/Station|Mecca/).map((el) => el.textContent)
  expect(names).toEqual(['Cheung Sha Wan Station', 'Mecca Halal Foods'])
})
