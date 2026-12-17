import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from '../App.jsx'
import NoticesPage from './NoticesPage.jsx'

vi.mock('../components/MapView.jsx', () => ({ default: () => null }))

const notices = [
  { id: '2', title: 'Road closed', body: 'Road closed\nUse the bypass.', time: '2026-12-16T22:59:08+08:00' },
  { id: '1', title: 'Lane reopened', body: 'Lane reopened', time: '2026-12-16T08:05:00+08:00' },
]
const serve = () => vi.stubGlobal('fetch', async () => Response.json(notices))
const show = () =>
  render(
    <MemoryRouter>
      <NoticesPage />
    </MemoryRouter>,
  )

test('shows notices newest first with their times', async () => {
  serve()
  show()
  expect(await screen.findByText(/Use the bypass\./)).toBeInTheDocument()
  expect(screen.getAllByRole('listitem').map((li) => li.querySelector('time').textContent)).toEqual([
    '16 Dec, 22:59',
    '16 Dec, 08:05',
  ])
})

test('marks the bell until the notices have been read', async () => {
  serve()
  window.history.pushState({}, '', '/saved')
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: 'Traffic notices, unread' }))
  await screen.findByText(/Use the bypass\./)
  expect(screen.getByRole('link', { name: 'Traffic notices' })).toBeInTheDocument()
  window.history.pushState({}, '', '/')
})

test('offers retry when notices are unavailable', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: 'x' }, { status: 502 }))
  show()
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
})

test('clears the dot for a notice that arrived after the app opened', async () => {
  const newer = { ...notices[0], id: '3', title: 'Newer', body: 'Newer', time: '2026-12-17T09:00:00+08:00' }
  let feed = notices
  vi.stubGlobal('fetch', async (url) => Response.json(url === '/api/notices' ? feed : []))
  window.history.pushState({}, '', '/saved')
  render(<App />)
  const bell = await screen.findByRole('link', { name: 'Traffic notices, unread' })
  feed = [newer, ...notices]
  fireEvent.click(bell)
  await screen.findByText('Newer')
  expect(await screen.findByRole('link', { name: 'Traffic notices' })).toBeInTheDocument()
  window.history.pushState({}, '', '/')
})

test('checks for new notices when refreshed', async () => {
  localStorage.setItem('notices:seenAt', JSON.stringify(Date.parse(notices[0].time)))
  let feed = notices
  vi.stubGlobal('fetch', async (url) => Response.json(url === '/api/notices' ? feed : []))
  window.history.pushState({}, '', '/saved')
  render(<App />)
  await screen.findByRole('link', { name: 'Traffic notices' })
  feed = [{ ...notices[0], id: '4', time: '2026-12-17T10:00:00+08:00' }, ...notices]
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(
    await screen.findByRole('link', { name: 'Traffic notices, unread' }),
  ).toBeInTheDocument()
  window.history.pushState({}, '', '/')
})
