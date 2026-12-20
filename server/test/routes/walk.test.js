import request from 'supertest'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
afterAll(() => pool.end())

const reply = {
  routes: {
    features: [
      {
        attributes: { Total_Length: 533.35 },
        geometry: {
          paths: [
            [
              [114.1582, 22.2819, -1.3, 0],
              [114.159, 22.282, -1.3, 5],
              [114.1606, 22.2836, 0, 9],
            ],
          ],
        },
      },
    ],
  },
}
const lookup = vi.fn()
beforeEach(() => {
  lookup.mockReset().mockImplementation(async () => Response.json(reply))
  vi.stubGlobal('fetch', lookup)
})

let n = 0
// A different start each time, so one test's answer is not another's cached one.
const walk = (extra = {}) => {
  n += 1
  return api.get('/api/walk').query({
    fromLat: 22.2819,
    fromLng: 114.1582 + n / 1e5,
    toLat: 22.2836,
    toLng: 114.1606,
    ...extra,
  })
}

test('follows streets from the Lands Department walking routes', async () => {
  const { body } = await walk()
  expect(body).toEqual({
    path: [
      [22.2819, 114.1582],
      [22.282, 114.159],
      [22.2836, 114.1606],
    ],
    metres: 533,
  })
  const url = new URL(lookup.mock.calls[0][0])
  expect(url.origin + url.pathname).toBe(
    'https://mapapi.hkmapservice.gov.hk/PedRoute/NAServer/route/solve',
  )
  expect(url.searchParams.get('travelMode')).toBe('3')
  expect(url.searchParams.get('outSR')).toBe('4326')
  const [start, end] = JSON.parse(url.searchParams.get('stops')).features
  expect(start.geometry).toMatchObject({ y: 22.2819 })
  expect(end.geometry).toMatchObject({ x: 114.1606, y: 22.2836 })
})

test('asks once for the same walk', async () => {
  await walk({ fromLng: 114.15 })
  await walk({ fromLng: 114.15 })
  expect(lookup).toHaveBeenCalledTimes(1)
})

test('answers with no path when the walking routes are down', async () => {
  lookup.mockRejectedValue(new Error('down'))
  const res = await walk()
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ path: null })
})

test('does not ask about walks too long to be part of a bus trip', async () => {
  expect((await walk({ toLat: 22.4 })).body).toEqual({ path: null })
  expect(lookup).not.toHaveBeenCalled()
})

test('rejects a missing point', async () => {
  expect((await api.get('/api/walk').query({ fromLat: 22.3 })).status).toBe(400)
})
