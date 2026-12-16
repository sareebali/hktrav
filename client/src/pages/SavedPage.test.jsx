import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import SavedPage from './SavedPage.jsx'

const saved = (route) => ({
  id: `KMB|${route}|O|1|S`,
  co: 'KMB',
  route,
  bound: 'O',
  serviceType: 1,
  stopId: 'S',
  seq: 4,
  stopName: 'MIDDLE ROAD',
  destination: 'STAR FERRY',
  operator: 'KMB',
})
const show = () =>
  render(
    <MemoryRouter>
      <SavedPage />
    </MemoryRouter>,
  )

test('explains how to save when empty', () => {
  show()
  expect(screen.getByText(/on any stop to keep its buses here/)).toBeInTheDocument()
})

test('counts down from the operator alone, and can reorder and remove', async () => {
  localStorage.setItem('favourites:v1', JSON.stringify([saved('1'), saved('2')]))
  const eta = new Date(Date.now() + 4 * 60000).toISOString()
  vi.stubGlobal('fetch', async (url) => {
    if (!url.startsWith('https://data.etabus.gov.hk')) throw new Error('backend down')
    return Response.json({
      data: [{ route: '1', dir: 'O', service_type: 1, seq: 4, eta_seq: 1, eta }],
    })
  })
  show()
  expect(await screen.findByText('min')).toBeInTheDocument()
  const links = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))
  expect(links()).toEqual(['/route/KMB/1/O/1?stop=4', '/route/KMB/2/O/1?stop=4'])
  expect(screen.getAllByRole('link')[0]).toHaveTextContent('4 min')

  fireEvent.click(screen.getByRole('button', { name: 'Move route 2 up' }))
  expect(links()[0]).toBe('/route/KMB/2/O/1?stop=4')
  fireEvent.click(screen.getByRole('button', { name: 'Remove route 2' }))
  expect(links()).toEqual(['/route/KMB/1/O/1?stop=4'])
})

test('says how old the times are when they stop updating', async () => {
  localStorage.setItem('favourites:v1', JSON.stringify([saved('1')]))
  const eta = new Date(Date.now() + 4 * 60000).toISOString()
  const fetch = vi.fn(async () =>
    Response.json({ data: [{ route: '1', dir: 'O', service_type: 1, seq: 4, eta_seq: 1, eta }] }),
  )
  vi.stubGlobal('fetch', fetch)
  show()
  expect(await screen.findByText('min')).toBeInTheDocument()
  expect(screen.queryByText(/Couldn’t update/)).not.toBeInTheDocument()
  fetch.mockRejectedValue(new Error('offline'))
  window.dispatchEvent(new Event('online'))
  expect(await screen.findByText(/Couldn’t update\. Times from \d\d:\d\d\./)).toBeInTheDocument()
})

test('lists saved places with trips and nearby buses', () => {
  localStorage.setItem(
    'places:v1',
    JSON.stringify([{ label: 'Home', name: 'MIDDLE ROAD', lat: 22.3, lng: 114.17 }]),
  )
  show()
  expect(screen.getByRole('link', { name: 'Plan a trip here' })).toHaveAttribute(
    'href',
    '/plan?toLat=22.3&toLng=114.17&toName=Home',
  )
  expect(screen.getByRole('link', { name: 'Buses near here' })).toHaveAttribute(
    'href',
    '/?lat=22.3&lng=114.17&name=Home',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Remove Home' }))
  expect(screen.queryByRole('link', { name: 'Plan a trip here' })).not.toBeInTheDocument()
})

test('reorders by dragging', () => {
  localStorage.setItem('favourites:v1', JSON.stringify([saved('1'), saved('2')]))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  show()
  const [first, second] = screen.getAllByRole('link').map((a) => a.closest('li'))
  fireEvent.dragStart(second)
  fireEvent.drop(first)
  expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/route/KMB/2/O/1?stop=4')
})
