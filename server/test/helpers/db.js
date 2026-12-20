import { migrate } from '../../src/db/migrate.js'
import { createPool } from '../../src/db/pool.js'

const base = process.env.DATABASE_URL || 'mysql://root:dev@localhost:3306/hktrav'
const url = new URL(base)
url.pathname = '/hktrav_test'

export async function testPool() {
  const admin = createPool(base)
  await admin.query('CREATE DATABASE IF NOT EXISTS hktrav_test')
  await admin.end()
  const pool = createPool(url.href)
  await migrate(pool)
  // TiDB compares text case-sensitively by default; match it so search can't depend on MySQL's default.
  for (const table of ['routes', 'stops']) {
    await pool.query(`ALTER TABLE ${table} CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`)
  }
  return pool
}

export async function truncateAll(pool) {
  for (const table of [
    'routes',
    'stops',
    'route_stops',
    'timetables',
    'import_runs',
    'route_shapes',
    'places',
    'place_sources',
  ]) {
    await pool.query(`TRUNCATE TABLE ${table}`)
  }
}
