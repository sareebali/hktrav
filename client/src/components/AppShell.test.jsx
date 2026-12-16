import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import App from '../App.jsx'

const saved = {
  id: 'KMB|1|O|1|S|4',
  co: 'KMB',
  route: '1',
  bound: 'O',
  serviceType: 1,
  stopId: 'S',
  seq: 4,
  stopName: 'MIDDLE ROAD',
  destination: 'STAR FERRY',
  operator: 'KMB',
}

test('the top refresh button fetches live times again, spinning until they arrive', async () => {
  localStorage.setItem('favourites:v1', JSON.stringify([saved]))
  localStorage.setItem('routes:v2', JSON.stringify({ at: Date.now(), routes: [] }))
  let release
  const fetch = vi.fn(async () => {
    if (fetch.mock.calls.length > 1) await new Promise((done) => (release = done))
    return Response.json({ data: [] })
  })
  vi.stubGlobal('fetch', async (url) =>
    url === '/api/notices' ? Response.json([]) : fetch(url),
  )
  window.history.pushState({}, '', '/saved')
  render(<App />)
  expect(screen.getByRole('img', { name: 'Loading' })).toBeInTheDocument()
  expect(await screen.findByText('No buses scheduled')).toBeInTheDocument()

  const button = screen.getByRole('button', { name: 'Refresh' })
  fireEvent.click(button)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(button).toHaveAttribute('aria-busy', 'true')
  release()
  await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'false'))
  window.history.pushState({}, '', '/')
})

test('a route page has a home button in the sticky top bar', () => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  window.history.pushState({}, '', '/route/KMB/1/O/1')
  const { unmount } = render(<App />)
  expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
  unmount()
  window.history.pushState({}, '', '/')
  render(<App />)
  expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument()
})
