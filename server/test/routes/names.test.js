import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed, seedChinese } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
beforeAll(async () => {
  await seed(pool)
  await seedChinese(pool)
})
afterAll(() => pool.end())

const asked = { stops: 'KMB|A,KMB|B,KMB|nope', routes: 'KMB|1A|O|1,KMB|2|O|1,KMB|9|O|1' }

test('names saved stops and routes in the language asked for', async () => {
  const english = await api.get('/api/names').query(asked)
  expect(english.body).toEqual({
    stops: { 'KMB|A': 'MIDDLE ROAD', 'KMB|B': 'STAR FERRY BUS TERMINUS' },
    routes: { 'KMB|1A|O|1': 'STAR FERRY', 'KMB|2|O|1': 'STAR FERRY (CIRCULAR)' },
  })
  const tc = await api.get('/api/names').query({ ...asked, lang: 'tc' })
  expect(tc.body.stops['KMB|A']).toBe('中間道')
  expect(tc.body.routes['KMB|1A|O|1']).toBe('尖沙咀碼頭')
  expect(tc.body.routes['KMB|2|O|1']).toBe('STAR FERRY (CIRCULAR)')
})

test('ignores malformed lists and answers with nothing when none are given', async () => {
  const none = await api.get('/api/names').query({ stops: 'x,|,KMB|', routes: 'KMB|1A' })
  expect(none.body).toEqual({ stops: {}, routes: {} })
  expect((await api.get('/api/names')).body).toEqual({ stops: {}, routes: {} })
})

test('a route version that is not a number is skipped, not an error', async () => {
  const res = await api.get('/api/names').query({ routes: 'KMB|1A|O|x,KMB|1A|O|1' })
  expect(res.status).toBe(200)
  expect(Object.keys(res.body.routes)).toEqual(['KMB|1A|O|1'])
})
