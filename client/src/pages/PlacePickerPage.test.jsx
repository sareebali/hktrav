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

function serve(reply = { places: [times] }) {
  const fetch = vi.fn(async () =>
    reply instanceof Error ? Promise.reject(reply) : Response.json(reply),
  )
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
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/search/places?q=times%20sq'])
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
  serve({ places: [], placesError: true })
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
