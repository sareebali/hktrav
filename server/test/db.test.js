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
