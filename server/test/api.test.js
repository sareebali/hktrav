import request from 'supertest'
import { expect, test, vi } from 'vitest'
import { createApp } from '../src/api.js'

test('health check responds ok', async () => {
  const res = await request(createApp({})).get('/api/health')
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ ok: true })
})

test('unknown path returns a json 404', async () => {
  const res = await request(createApp({})).get('/api/nope')
  expect(res.status).toBe(404)
  expect(res.body).toEqual({ error: 'Not found' })
})

test('malformed json body is a 400, not a 500', async () => {
  const res = await request(createApp({}))
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send('{bad')
  expect(res.status).toBe(400)
})

test('bad percent-encoding in the path is a 400', async () => {
  const res = await request(createApp({ db: {} })).get('/api/routes/KMB/%FF')
  expect(res.status).toBe(400)
})

test('requests wait for the schema to be ready', async () => {
  let done = false
  const app = createApp({
    ready: async () => {
      await new Promise((r) => setTimeout(r, 10))
      done = true
    },
  })
  await request(app).get('/api/health')
  expect(done).toBe(true)
})

test('a failed schema check is logged, does not stop requests, and is tried again later', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let calls = 0
  const app = createApp({
    ready: async () => {
      calls++
      if (calls === 1) throw new Error('db down')
    },
  })
  expect((await request(app).get('/api/health')).status).toBe(200)
  expect((await request(app).get('/api/health')).status).toBe(200)
  expect(calls).toBe(1)
  vi.advanceTimersByTime(61 * 1000)
  expect((await request(app).get('/api/health')).status).toBe(200)
  expect((await request(app).get('/api/health')).status).toBe(200)
  expect(calls).toBe(2)
  vi.useRealTimers()
  vi.restoreAllMocks()
})
