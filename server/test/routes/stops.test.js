import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
const nearby = (query) => api.get('/api/stops/nearby').query(query)
beforeAll(() => seed(pool))
afterAll(() => pool.end())

test('returns nearby stops closest first with the routes to board', async () => {
  const { body } = await nearby({ lat: 22.3, lng: 114.17 })
  expect(body.map((s) => s.stopId)).toEqual(['A', 'D', 'B', 'B2'])
  expect(body[0].distance).toBeLessThan(5)
  expect(body[0].routes).toEqual([
    {
      co: 'KMB',
      route: '1A',
      bound: 'O',
      serviceType: 1,
      destination: 'STAR FERRY',
      operator: 'KMB',
      seq: 1,
    },
  ])
  expect(body[1].routes.map((r) => r.seq)).toEqual([1])
})

test('caps the radius', async () => {
  const { body } = await nearby({ lat: 22.3, lng: 114.17, radius: 99999 })
  expect(body.map((s) => s.stopId)).not.toContain('C')
})

test.each([{ lng: 114.17 }, { lat: 'x', lng: 114.17 }, { lat: '', lng: 114.17 }])(
  'rejects %o',
  async (query) => {
    expect((await nearby(query)).status).toBe(400)
  },
)

test('rejects coordinates with trailing junk or at the poles', async () => {
  expect((await nearby({ lat: '22.28abc', lng: 114.17 })).status).toBe(400)
  expect((await nearby({ lat: 90, lng: 114.17 })).status).toBe(400)
})
