import { readFileSync } from 'node:fs'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { importKmb } from '../../src/import/kmb.js'
import { testPool, truncateAll } from '../helpers/db.js'

const load = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/kmb-${name}.json`, import.meta.url)))
const stub = async (url) => load(url.match(/\/(route-stop|route|stop)\/?$/)[1])

const pool = await testPool()
beforeEach(() => truncateAll(pool))
afterAll(() => pool.end())

const count = async (table) => {
  const [[row]] = await pool.query(`SELECT COUNT(*) AS n FROM ${table} WHERE co = 'KMB'`)
  return row.n
}

test('imports routes, stops and route stops', async () => {
  expect(await importKmb(pool, stub)).toEqual({ routes: 2, stops: 4, routeStops: 6 })

  const [[stop]] = await pool.query("SELECT * FROM stops WHERE stop_id = 'AAAA000000000001'")
  expect(stop.lat).toBe(22.345415)
  expect(stop.lng).toBe(114.19264)
  const [[route]] = await pool.query("SELECT * FROM routes WHERE route = '1A'")
  expect(route).toMatchObject({
    bound: 'O',
    service_type: 1,
    dest_en: 'STAR FERRY',
    operator: 'KMB',
  })
})

test('a re-run replaces rather than duplicates', async () => {
  await importKmb(pool, stub)
  await importKmb(pool, stub)
  expect([await count('routes'), await count('stops'), await count('route_stops')]).toEqual([
    2, 4, 6,
  ])
})

test('keeps earlier data when a download fails', async () => {
  await importKmb(pool, stub)
  const broken = async (url) => {
    if (url.endsWith('/stop')) throw new Error('boom')
    return stub(url)
  }
  await expect(importKmb(pool, broken)).rejects.toThrow('boom')
  expect([await count('routes'), await count('stops'), await count('route_stops')]).toEqual([
    2, 4, 6,
  ])
})

test('leaves citybus rows alone', async () => {
  await pool.query("INSERT INTO stops (co, stop_id, name_en) VALUES ('CTB', '001', 'X')")
  await importKmb(pool, stub)
  const [rows] = await pool.query("SELECT stop_id FROM stops WHERE co = 'CTB'")
  expect(rows).toHaveLength(1)
})

test('refuses to wipe data when a list comes back empty', async () => {
  await importKmb(pool, stub)
  await expect(importKmb(pool, async () => ({ data: [] }))).rejects.toThrow('no data')
  expect(await count('routes')).toBe(2)
})

test('keeps matched labels, fares and partners until they are worked out again', async () => {
  await importKmb(pool, stub)
  await pool.query("UPDATE routes SET operator = 'KMB+CTB' WHERE route = '1A'")
  await pool.query(
    "UPDATE route_stops SET fare = 6.7, partner_stop_id = '001', partner_bound = 'I' WHERE route = '1A' AND seq = 1",
  )
  await importKmb(pool, stub)
  const [[route]] = await pool.query("SELECT operator FROM routes WHERE route = '1A' LIMIT 1")
  expect(route.operator).toBe('KMB+CTB')
  const [[stop]] = await pool.query("SELECT * FROM route_stops WHERE route = '1A' AND seq = 1")
  expect(stop).toMatchObject({ fare: 6.7, partner_stop_id: '001', partner_bound: 'I' })
})

test('keeps the Chinese names the operator gives', async () => {
  await importKmb(pool, stub)
  const [[route]] = await pool.query("SELECT * FROM routes WHERE route = '1A'")
  expect(route).toMatchObject({ orig_tc: '秀茂坪', dest_tc: '尖沙咀碼頭', dest_sc: '尖沙咀码头' })
  const [[stop]] = await pool.query("SELECT * FROM stops WHERE name_en = 'MIDDLE ROAD'")
  expect(stop).toMatchObject({ name_tc: '中間道', name_sc: '中间道' })
  const [[bare]] = await pool.query("SELECT * FROM stops WHERE name_en = 'STAR FERRY'")
  expect(bare.name_tc).toBeNull()
})
