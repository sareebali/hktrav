import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed, seedChinese } from '../helpers/seed.js'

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

test('keeps a citybus joint route reachable by link', async () => {
  expect((await api.get('/api/routes/CTB/101/O/1')).status).toBe(200)
})

test('names the partner stop on joint route stops', async () => {
  await pool.query(
    "UPDATE route_stops SET partner_stop_id = 'D', partner_bound = 'I' WHERE route = '101'",
  )
  const res = await api.get('/api/routes/KMB/101/O/1')
  expect(res.body.stops[0]).toMatchObject({ partnerStopId: 'D', partnerBound: 'I' })
})

test('returns the timetable by day type', async () => {
  await pool.query(
    `INSERT INTO timetables
       (co, route, bound, service_type, day_type, start_time, end_time, headway_min)
     VALUES ('KMB', '1A', 'O', 1, 'WD', '07:12', '07:39', 9),
       ('KMB', '1A', 'O', 1, 'WD', '05:35', NULL, NULL)`,
  )
  const res = await api.get('/api/routes/KMB/1A/O/1/timetable')
  expect(res.body).toEqual({
    WD: [
      { start: '05:35', end: null, headwayMin: null },
      { start: '07:12', end: '07:39', headwayMin: 9 },
    ],
    SAT: [],
    SUN: [],
  })
  expect((await api.get('/api/routes/KMB/999/O/1/timetable')).status).toBe(404)
})

test('includes the drawn route when its shape is known', async () => {
  const path = [
    [22.3, 114.17],
    [22.31, 114.18],
  ]
  await pool.query(
    "INSERT INTO route_shapes (co, route, bound, service_type, path) VALUES ('KMB', '1A', 'O', 1, ?)",
    [JSON.stringify(path)],
  )
  expect((await api.get('/api/routes/KMB/1A/O/1')).body.shape).toEqual(path)
  expect((await api.get('/api/routes/KMB/1/O/1')).body.shape).toBeNull()
})

test('names a route in the language asked for, English where there is no translation', async () => {
  await seedChinese(pool)
  const tc = await api.get('/api/routes/KMB/1A/O/1?lang=tc')
  expect(tc.body).toMatchObject({ origin: '秀茂坪', destination: '尖沙咀碼頭' })
  expect(tc.body.stops.map((s) => s.name)).toEqual(['中間道', '尖沙咀碼頭巴士總站', 'FAR AWAY'])
  const sc = await api.get('/api/routes/KMB/1A/O/1?lang=sc')
  expect(sc.body.destination).toBe('尖沙咀码头')
  const missing = await api.get('/api/routes/KMB/2/O/1?lang=tc')
  expect(missing.body.destination).toBe('STAR FERRY (CIRCULAR)')
  const odd = await api.get('/api/routes/KMB/1A/O/1?lang=fr%27%3B')
  expect(odd.body.destination).toBe('STAR FERRY')
})
