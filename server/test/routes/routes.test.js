import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
beforeAll(() => seed(pool))
afterAll(() => pool.end())

test('lists routes in natural order, KMB before CTB', async () => {
  const res = await api.get('/api/routes')
  expect(res.headers['cache-control']).toBe('public, max-age=3600')
  expect(res.body.map((v) => `${v.co} ${v.route} ${v.bound}`)).toEqual([
    'KMB 1 O',
    'CTB 1 O',
    'KMB 1A I',
    'KMB 1A O',
    'KMB 2 O',
    'KMB 10 O',
    'KMB 101 O',
    'CTB 101 O',
    'CTB A41 O',
    'KMB N8 O',
  ])
})

test('returns the variants of a route, ignoring case', async () => {
  const res = await api.get('/api/routes/kmb/1a')
  expect(res.body).toMatchObject({ co: 'KMB', route: '1A' })
  expect(res.body.variants).toHaveLength(2)
  expect((await api.get('/api/routes/KMB/2')).body.variants).toHaveLength(1)
})

test('returns a variant with its stops in order', async () => {
  const res = await api.get('/api/routes/KMB/1A/O/1')
  expect(res.body).toMatchObject({
    co: 'KMB',
    route: '1A',
    bound: 'O',
    serviceType: 1,
    origin: 'SAU MAU PING',
    destination: 'STAR FERRY',
    operator: 'KMB',
  })
  expect(res.body.stops.map((s) => [s.seq, s.stopId, s.fare])).toEqual([
    [1, 'A', 6.7],
    [2, 'B', 5.1],
    [3, 'C', null],
  ])
  expect(res.body.stops[0]).toMatchObject({ name: 'MIDDLE ROAD', lat: 22.3, lng: 114.17 })
})

test.each([
  '/api/routes/XYZ/1A',
  '/api/routes/XYZ/1A/O/1',
  '/api/routes/KMB/1A/Z/1',
  '/api/routes/KMB/1A/O/x',
])('rejects %s', async (path) => {
  expect((await api.get(path)).status).toBe(400)
})

test.each(['/api/routes/KMB/999', '/api/routes/KMB/999/O/1'])('404s on %s', async (path) => {
  expect((await api.get(path)).status).toBe(404)
})
