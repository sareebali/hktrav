import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/api.js'
import { loadPlanner } from '../../src/services/planner.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool, planner: loadPlanner(pool) }))
beforeAll(() => seed(pool))
afterAll(() => pool.end())

const good = { fromLat: 22.3, fromLng: 114.17, toLat: 22.318, toLng: 114.17 }

test('plans a journey from the database', async () => {
  const { body } = await api.get('/api/plan').query(good)
  expect(body.journeys[0].legs[0]).toMatchObject({ route: '1A', destination: 'STAR FERRY' })
})

test('ignores the old sort option and says when walking is enough', async () => {
  const { body, status } = await api.get('/api/plan').query({ ...good, sort: 'foo' })
  expect(status).toBe(200)
  expect(body.walkOnly).toBeNull()
})

test.each([{ toLng: '' }, { toLat: 'x' }])('rejects %o', async (bad) => {
  expect((await api.get('/api/plan').query({ ...good, ...bad })).status).toBe(400)
})
