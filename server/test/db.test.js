import { afterAll, expect, test } from 'vitest'
import { migrate } from '../src/db/migrate.js'
import { testPool } from './helpers/db.js'

const pool = await testPool()
afterAll(() => pool.end())

test('migrate creates every table and can run twice', async () => {
  await expect(migrate(pool)).resolves.not.toThrow()
  const [rows] = await pool.query(
    "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'hktrav_test'",
  )
  expect(rows.map((r) => r.name).sort()).toEqual([
    'import_runs',
    'place_sources',
    'places',
    'route_shapes',
    'route_stops',
    'routes',
    'stops',
    'timetables',
  ])
})

test('migrate adds indexes to tables made before them', async () => {
  await pool.query('DROP INDEX places_squashed ON places').catch(() => {})
  await migrate(pool)
  await migrate(pool)
  const [rows] = await pool.query("SHOW INDEX FROM places WHERE Key_name = 'places_squashed'")
  expect(rows).toHaveLength(1)
})

test('migrate adds Chinese name columns to tables made before them', async () => {
  await pool.query('ALTER TABLE stops DROP COLUMN name_tc').catch(() => {})
  await pool.query('ALTER TABLE routes DROP COLUMN dest_sc').catch(() => {})
  await migrate(pool)
  await migrate(pool)
  const [stops] = await pool.query("SHOW COLUMNS FROM stops LIKE 'name_tc'")
  const [routes] = await pool.query("SHOW COLUMNS FROM routes LIKE 'dest_sc'")
  expect([stops.length, routes.length]).toEqual([1, 1])
})
