import { afterAll, beforeEach, expect, test } from 'vitest'
import { importShapes } from '../../src/import/shapes.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

const pool = await testPool()
beforeEach(() => seed(pool))
afterAll(() => pool.end())

const north = (metres) => 22.3 + metres / 111320
const line = (route, company, ...metres) => ({
  type: 'Feature',
  properties: { ROUTE_NAMEE: route, COMPANY_CODE: company },
  geometry: { type: 'MultiLineString', coordinates: [metres.map((m) => [114.17, north(m)])] },
})
const features = [
  line('1A', 'KMB', -20, 1000, 2010),
  line('1A', 'CTB', 0, 2000),
  line('1A', 'KMB', 5000, 9000),
  line('N8', 'KMB', 0, 20000),
  line('10', 'LWB', 20000, 21000, 0),
]

// Answers in pages, as the map service does.
function service(all = features) {
  const asked = []
  const fetch = async (url) => {
    const params = new URL(url).searchParams
    asked.push(params)
    const offset = Number(params.get('resultOffset'))
    return { features: all.slice(offset, offset + Number(params.get('resultRecordCount'))) }
  }
  return { fetch, asked }
}
const stored = async () => {
  const [rows] = await pool.query(
    'SELECT co, route, bound, service_type, path FROM route_shapes ORDER BY route',
  )
  return rows.map((r) => ({ ...r, path: JSON.parse(r.path) }))
}

test('keeps the shape of each route whose ends meet its first and last stops', async () => {
  const { fetch, asked } = service()
  expect(await importShapes(pool, fetch, 2)).toEqual({ shapes: 5, matched: 2 })
  expect(asked.map((p) => p.get('resultOffset'))).toEqual(['0', '2', '4'])
  expect(asked[0].get('maxAllowableOffset')).toBe('0.00003')
  const rows = await stored()
  expect(rows.map((r) => [r.co, r.route, r.bound])).toEqual([
    ['KMB', '10', 'O'],
    ['KMB', '1A', 'O'],
  ])
  expect(rows[1].path).toEqual([-20, 1000, 2010].map((m) => [Number(north(m).toFixed(5)), 114.17]))
})

test('keeps the last shapes when the map service fails', async () => {
  await importShapes(pool, service().fetch)
  await expect(
    importShapes(pool, async () => {
      throw new Error('down')
    }),
  ).rejects.toThrow('down')
  expect(await stored()).toHaveLength(2)
})
