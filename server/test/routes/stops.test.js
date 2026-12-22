import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed, seedChinese } from '../helpers/seed.js'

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
      partnerStopId: null,
      partnerBound: null,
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

test('leaves out the citybus copy of a joint route', async () => {
  await pool.query(
    `INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id)
     VALUES ('CTB', '101', 'O', 1, 1, 'D'), ('CTB', '101', 'O', 1, 2, 'D')`,
  )
  const { body } = await nearby({ lat: 22.3, lng: 114.17 })
  expect(body.find((s) => s.stopId === 'D').routes.map((r) => r.route)).toEqual(['1'])
})

test('returns one stop with its routes', async () => {
  const { body } = await api.get('/api/stops/kmb/A')
  expect(body).toMatchObject({ co: 'KMB', stopId: 'A', name: 'MIDDLE ROAD', lat: 22.3 })
  expect(body.routes.map((r) => r.route)).toEqual(['1A'])
})

test('404s on an unknown stop', async () => {
  expect((await api.get('/api/stops/KMB/NOPE')).status).toBe(404)
  expect((await api.get('/api/stops/XYZ/A')).status).toBe(404)
})

test('names stops and destinations in the language asked for', async () => {
  await seedChinese(pool)
  const { body } = await nearby({ lat: 22.3, lng: 114.17, lang: 'tc' })
  expect(body[0]).toMatchObject({ stopId: 'A', name: '中間道' })
  expect(body[0].routes[0].destination).toBe('尖沙咀碼頭')
  const one = await api.get('/api/stops/KMB/A?lang=sc')
  expect(one.body.name).toBe('中间道')
})
