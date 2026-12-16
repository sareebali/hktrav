import { readFileSync } from 'node:fs'
import request from 'supertest'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const xml = readFileSync(new URL('../fixtures/specialtrafficnews.xml', import.meta.url), 'utf8')
const feed = vi.fn()
let api

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.resetModules()
  feed.mockReset().mockImplementation(async () => new Response(xml))
  vi.stubGlobal('fetch', feed)
  const { createApp } = await import('../../src/api.js')
  api = request(createApp())
})
afterEach(() => vi.useRealTimers())

test('lists notices newest first with real times', async () => {
  const { body } = await api.get('/api/notices')
  expect(body).toHaveLength(3)
  const times = body.map((n) => Date.parse(n.time))
  expect(times).toEqual([...times].sort((a, b) => b - a))
  expect(body[0]).toMatchObject({ id: expect.any(String), title: expect.any(String) })
  expect(body[0].body).toBeTruthy()
})

test('reads the feed once in five minutes', async () => {
  await api.get('/api/notices')
  await api.get('/api/notices')
  expect(feed).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(5 * 60 * 1000 + 1)
  await api.get('/api/notices')
  expect(feed).toHaveBeenCalledTimes(2)
})

test('serves the last notices when the feed is down', async () => {
  await api.get('/api/notices')
  vi.advanceTimersByTime(6 * 60 * 1000)
  feed.mockRejectedValue(new Error('down'))
  expect((await api.get('/api/notices')).body).toHaveLength(3)
})

test('answers 502 when the feed is down and nothing is cached', async () => {
  feed.mockRejectedValue(new Error('down'))
  const res = await api.get('/api/notices')
  expect(res.status).toBe(502)
  expect(res.body).toEqual({ error: 'Notices unavailable' })
})

test('turns character codes back into characters', async () => {
  feed.mockImplementation(
    async () =>
      new Response(
        `<body><message><msgID>1</msgID><EngShort>&amp;#039;Ma Wan&amp;#039; &amp;amp; Central</EngShort>
         <ReferenceDate>2026/12/16 上午 12:05:00</ReferenceDate></message></body>`,
      ),
  )
  const { body } = await api.get('/api/notices')
  expect(body[0]).toMatchObject({
    title: "'Ma Wan' & Central",
    time: '2026-12-16T00:05:00+08:00',
  })
})
