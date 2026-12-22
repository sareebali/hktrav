import { readFileSync } from 'node:fs'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { importCtb } from '../../src/import/ctb.js'
import { testPool, truncateAll } from '../helpers/db.js'

const load = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/ctb/${name}.json`, import.meta.url)))

async function stub(url) {
  const [, kind, ...rest] = url.match(/citybus\/(route|route-stop|stop)\/(.+)$/)
  if (kind === 'route') return load('route')
  if (kind === 'stop') return load(`stop-${rest[0]}`)
  const [, route, dir] = rest[0].split('/')
  return load(`route-stop-${route}-${dir}`)
}

const pool = await testPool()
beforeEach(() => truncateAll(pool))
afterAll(() => pool.end())

test('imports each direction that has stops', async () => {
  const result = await importCtb(pool, stub)
  expect(result).toEqual({ routes: 3, stops: 2, routeStops: 6, failedStops: 1 })

  const [routes] = await pool.query('SELECT * FROM routes ORDER BY route, bound DESC')
  expect(routes.map((r) => [r.route, r.bound, r.orig_en, r.dest_en])).toEqual([
    ['1', 'O', 'Central (Macao Ferry)', 'Happy Valley (Upper)'],
    ['1', 'I', 'Happy Valley (Upper)', 'Central (Macao Ferry)'],
    ['B3A', 'O', 'Tuen Mun', 'Shenzhen Bay Port'],
  ])
  expect(routes[0]).toMatchObject({ co: 'CTB', service_type: 1, operator: 'CTB' })
})

test('fetches each stop once and keeps route stops for a failed one', async () => {
  const fetch = vi.fn(stub)
  await importCtb(pool, fetch)
  const stopCalls = fetch.mock.calls.map(([url]) => url).filter((url) => url.includes('/stop/'))
  expect(stopCalls.map((url) => url.slice(-6)).sort()).toEqual(['001001', '001002', '001003'])
  const [rows] = await pool.query("SELECT seq FROM route_stops WHERE stop_id = '001003'")
  expect(rows).toHaveLength(1)
})

test('leaves kmb rows alone', async () => {
  await pool.query("INSERT INTO stops (co, stop_id, name_en) VALUES ('KMB', 'K1', 'X')")
  await importCtb(pool, stub)
  const [rows] = await pool.query("SELECT stop_id FROM stops WHERE co = 'KMB'")
  expect(rows).toHaveLength(1)
})

test('refuses to wipe data when the route list is empty', async () => {
  await importCtb(pool, stub)
  await expect(importCtb(pool, async () => ({ data: [] }))).rejects.toThrow('no routes')
  const [rows] = await pool.query('SELECT route FROM routes')
  expect(rows).toHaveLength(3)
})

test('keeps the earlier details of a stop that fails to download', async () => {
  await importCtb(pool, stub)
  const flaky = async (url) => {
    if (url.endsWith('/stop/001001')) throw new Error('timeout')
    return stub(url)
  }
  await importCtb(pool, flaky)
  const [rows] = await pool.query("SELECT name_en FROM stops WHERE stop_id = '001001'")
  expect(rows).toEqual([{ name_en: 'Macao Ferry' }])
})

test('refuses to wipe data when every direction comes back empty', async () => {
  await importCtb(pool, stub)
  const empty = async (url) => (url.includes('/route-stop/') ? { data: [] } : stub(url))
  await expect(importCtb(pool, empty)).rejects.toThrow('no route stops')
  const [rows] = await pool.query('SELECT route FROM routes')
  expect(rows).toHaveLength(3)
})

test('keeps matched labels and fares until they are worked out again', async () => {
  await importCtb(pool, stub)
  await pool.query("UPDATE routes SET operator = 'KMB+CTB' WHERE route = '1'")
  await pool.query(
    "UPDATE route_stops SET fare = 4.5 WHERE route = '1' AND bound = 'O' AND seq = 1",
  )
  await importCtb(pool, stub)
  const [[route]] = await pool.query("SELECT operator FROM routes WHERE route = '1' LIMIT 1")
  expect(route.operator).toBe('KMB+CTB')
  const [[stop]] = await pool.query(
    "SELECT fare FROM route_stops WHERE route = '1' AND bound = 'O' AND seq = 1",
  )
  expect(stop.fare).toBe(4.5)
})

test('swaps the Chinese names with the direction', async () => {
  await importCtb(pool, stub)
  const [rows] = await pool.query("SELECT * FROM routes WHERE route = '1' ORDER BY bound DESC")
  expect(rows.map((r) => [r.bound, r.orig_tc, r.dest_tc])).toEqual([
    ['O', '中環 (港澳碼頭)', '跑馬地(上)'],
    ['I', '跑馬地(上)', '中環 (港澳碼頭)'],
  ])
  const [[stop]] = await pool.query("SELECT * FROM stops WHERE stop_id = '001001'")
  expect(stop).toMatchObject({ name_tc: '港澳碼頭', name_sc: '港澳码头' })
})
