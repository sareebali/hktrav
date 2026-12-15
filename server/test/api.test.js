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
