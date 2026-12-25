import request from 'supertest'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { createApp } from '../../src/api.js'
import { loadPlanner } from '../../src/services/planner.js'
import { testPool } from '../helpers/db.js'
import { seed, seedChinese } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool, planner: loadPlanner(pool, async () => new Set()) }))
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

test('plans for a chosen time within the next week', async () => {
  let asked
  const fake = request(
    createApp({
      db: pool,
      planner: async () => ({
        plan: (options) => {
          asked = options
          return { walkOnly: null, journeys: [] }
        },
      }),
    }),
  )
  const at = Date.now() + 3 * 3600 * 1000
  expect((await fake.get('/api/plan').query({ ...good, at })).status).toBe(200)
  expect(asked.now).toBe(at)
  await fake.get('/api/plan').query(good)
  expect(Math.abs(asked.now - Date.now())).toBeLessThan(5000)
  const day = 86400 * 1000
  expect((await fake.get('/api/plan').query({ ...good, at: Date.now() - day })).status).toBe(200)
  for (const bad of ['soon', Date.now() + 9 * day, Date.now() - 9 * day]) {
    expect((await fake.get('/api/plan').query({ ...good, at: bad })).status).toBe(400)
  }
})

test('names the stops and destinations of a journey in the language asked for', async () => {
  await seedChinese(pool)
  const { body } = await api.get('/api/plan').query({ ...good, lang: 'tc' })
  const [leg] = body.journeys[0].legs
  expect(leg.destination).toBe('尖沙咀碼頭')
  expect(leg.board.name).toBe('中間道')
  expect(body.journeys[0].steps[0].to.name).toBe('中間道')
  const english = await api.get('/api/plan').query(good)
  expect(english.body.journeys[0].legs[0].board.name).toBe('MIDDLE ROAD')
})

test('asks for the holidays again soon when the calendar could not be read', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const holidays = vi
    .fn()
    .mockRejectedValueOnce(new Error('calendar down'))
    .mockResolvedValue(new Set())
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  const planner = loadPlanner(pool, holidays)
  await planner()
  vi.advanceTimersByTime(11 * 60000)
  await planner()
  expect(holidays).toHaveBeenCalledTimes(2)
  // Once read, the calendar waits for the usual reload.
  vi.advanceTimersByTime(11 * 60000)
  await planner()
  expect(holidays).toHaveBeenCalledTimes(2)
  errors.mockRestore()
  vi.useRealTimers()
})
