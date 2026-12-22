import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'
import SavedPage from '../pages/SavedPage.jsx'
import { setLang } from './index.js'

beforeEach(() => {
  localStorage.setItem('routes:v3', JSON.stringify({ at: Date.now(), routes: [] }))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
})
afterEach(() => {
  setLang('en')
  window.history.pushState({}, '', '/')
})

test('choosing a language in the settings renames the tabs and marks the page', () => {
  window.history.pushState({}, '', '/saved')
  render(<App />)
  const tabs = () => screen.getByRole('navigation', { name: /Main|主/ }).textContent
  expect(tabs()).toBe('NearbyMapSavedPlan')
  expect(document.documentElement.lang).toBe('en')

  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.click(screen.getByRole('button', { name: '繁體中文' }))
  expect(tabs()).toBe('附近地圖已儲存規劃')
  expect(document.documentElement.lang).toBe('zh-HK')
  expect(screen.getByRole('link', { name: '搜尋路線、地點或巴士站' })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: '設定' }))
  fireEvent.click(screen.getByRole('button', { name: '简体中文' }))
  expect(tabs()).toBe('附近地图已保存规划')
  expect(document.documentElement.lang).toBe('zh-CN')

  fireEvent.click(screen.getByRole('button', { name: '设置' }))
  fireEvent.click(screen.getByRole('button', { name: 'English' }))
  expect(tabs()).toBe('NearbyMapSavedPlan')
})

test('a saved bus is named in the language chosen, not the one it was saved in', async () => {
  localStorage.setItem(
    'favourites:v1',
    JSON.stringify([
      {
        id: 'KMB|1A|O|1|S|4',
        co: 'KMB',
        route: '1A',
        bound: 'O',
        serviceType: 1,
        stopId: 'S',
        seq: 4,
        stopName: 'MIDDLE ROAD',
        destination: 'STAR FERRY',
        operator: 'KMB',
      },
    ]),
  )
  const asked = []
  vi.stubGlobal('fetch', async (url) => {
    asked.push(url)
    if (url.startsWith('/api/names')) {
      return Response.json({
        stops: { 'KMB|S': '中間道' },
        routes: { 'KMB|1A|O|1': '尖沙咀碼頭' },
      })
    }
    return Response.json({ data: [] })
  })
  setLang('tc')
  render(
    <MemoryRouter>
      <SavedPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText('往尖沙咀碼頭')).toBeInTheDocument()
  expect(screen.getByText('中間道')).toBeInTheDocument()
  expect(screen.getByText('九巴')).toBeInTheDocument()
  expect(asked.find((u) => u.startsWith('/api/names'))).toContain('lang=tc')
  await waitFor(() => expect(screen.getByRole('button', { name: '移除路線 1A' })).toBeVisible())
})
