import request from 'supertest'
import { expect, test } from 'vitest'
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
