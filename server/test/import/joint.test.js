import { afterAll, beforeAll, expect, test } from 'vitest'
import { mapJointStops } from '../../src/import/joint.js'
import { testPool, truncateAll } from '../helpers/db.js'

const pool = await testPool()
let result

const north = (metres) => 22.3 + metres / 111320

async function seed(co, bound, operator, offsets) {
  await pool.query(
    'INSERT INTO routes (co, route, bound, service_type, operator) VALUES (?, ?, ?, 1, ?)',
    [co, '102', bound, operator],
  )
  for (const [i, metres] of offsets.entries()) {
    const id = `${co}${bound}${i}`
    await pool.query('INSERT INTO stops (co, stop_id, lat, lng) VALUES (?, ?, ?, 114.17)', [
      co,
      id,
      north(metres),
    ])
    await pool.query(
      'INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id) VALUES (?, ?, ?, 1, ?, ?)',
      [co, '102', bound, i + 1, id],
    )
  }
}

beforeAll(async () => {
  await truncateAll(pool)
  await seed('KMB', 'O', 'KMB+CTB', [0, 1000, 2000])
  await seed('CTB', 'I', 'KMB+CTB', [40, 1400, 2040])
  // Runs the other way, so it serves the same places in the wrong order.
  await seed('CTB', 'O', 'KMB+CTB', [2000, 1000, 0])
  // A special departure has no Citybus counterpart of its own.
  await pool.query(
    "INSERT INTO routes (co, route, bound, service_type, operator) VALUES ('KMB', '102', 'O', 2, 'KMB+CTB')",
  )
  await pool.query(
    "INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id) VALUES ('KMB', '102', 'O', 2, 1, 'KMBO0')",
  )
  result = await mapJointStops(pool)
})

afterAll(() => pool.end())

test('pairs each kmb stop with the citybus stop beside it', async () => {
  const [rows] = await pool.query(
    "SELECT partner_stop_id, partner_bound FROM route_stops WHERE co = 'KMB' AND service_type = 1 ORDER BY seq",
  )
  expect(rows.map((r) => [r.partner_stop_id, r.partner_bound])).toEqual([
    ['CTBI0', 'I'],
    [null, null],
    ['CTBI2', 'I'],
  ])
  expect(result).toEqual({ mapped: 2, unmapped: 1 })
})

test('leaves citybus rows alone', async () => {
  const [[{ n }]] = await pool.query(
    "SELECT COUNT(*) AS n FROM route_stops WHERE co = 'CTB' AND partner_stop_id IS NOT NULL",
  )
  expect(n).toBe(0)
})

test('pairs the regular service only', async () => {
  const [[row]] = await pool.query(
    "SELECT partner_stop_id FROM route_stops WHERE co = 'KMB' AND service_type = 2",
  )
  expect(row.partner_stop_id).toBeNull()
})

test('pairs a circular route with both citybus directions', async () => {
  await truncateAll(pool)
  // KMB lists one loop; Citybus lists the way out and the way back.
  await seed('KMB', 'O', 'KMB+CTB', [0, 1000, 2000, 1030, 30])
  await seed('CTB', 'O', 'KMB+CTB', [0, 1000, 2000])
  await seed('CTB', 'I', 'KMB+CTB', [2000, 1030, 30])
  expect(await mapJointStops(pool)).toEqual({ mapped: 5, unmapped: 0 })
  const [rows] = await pool.query(
    "SELECT partner_bound FROM route_stops WHERE co = 'KMB' ORDER BY seq",
  )
  expect(rows.map((r) => r.partner_bound)).toEqual(['O', 'O', 'O', 'I', 'I'])
})
