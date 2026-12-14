import request from 'supertest'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from '../../src/app.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
const search = (q) => api.get('/api/search').query({ q })
beforeAll(() => seed(pool))
afterAll(() => pool.end())

test('ranks route numbers that start with the query', async () => {
  const { body } = await search(' 1a ')
  expect(body.routes[0].route).toBe('1A')
  const numbers = (await search('1')).body
  expect(numbers.routes.map((r) => r.route)).toEqual(['1', '1', '1A', '1A', '10', '101', '101'])
  expect(numbers.stops).toEqual([])
})

test('finds destinations and stops by name', async () => {
  const { body } = await search('star')
  expect(body.routes.map((r) => r.destination)).toContain('STAR FERRY')
  expect(body.stops).toHaveLength(1)
  expect(body.stops[0]).toMatchObject({ co: 'KMB', name: 'STAR FERRY BUS TERMINUS' })
  expect(typeof body.stops[0].lat).toBe('number')
})

test('treats wildcard characters literally', async () => {
  const { body } = await search('%%%')
  expect(body).toEqual({ routes: [], stops: [] })
})

test('rejects an empty query', async () => {
  expect((await search('  ')).status).toBe(400)
})
