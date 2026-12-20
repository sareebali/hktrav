import { migrate } from '../db/migrate.js'
import { createPool } from '../db/pool.js'
import { importCtb } from './ctb.js'
import { importGtfs } from './gtfs.js'
import { mapJointStops } from './joint.js'
import { importKmb } from './kmb.js'
import { importOverture } from './overture.js'
import { importShapes } from './shapes.js'

const GTFS_URL = 'https://static.data.gov.hk/td/pt-headway-en/gtfs.zip'

const pool = createPool(process.env.DATABASE_URL, process.env.DB_SSL === 'true')
const counts = {}
try {
  await migrate(pool)
  // One operator being down must not stop the other from refreshing. Citybus goes first:
  // it takes minutes, and KMB fares are blank from its import until the GTFS step.
  for (const [name, run] of [
    ['ctb', () => importCtb(pool)],
    ['kmb', () => importKmb(pool)],
    ['gtfs', () => importGtfs(pool, GTFS_URL)],
    ['joint', () => mapJointStops(pool)],
    ['shapes', () => importShapes(pool)],
    ['overture', () => importOverture(pool)],
  ]) {
    try {
      counts[name] = await run()
    } catch (err) {
      console.error(`${name} import failed:`, err)
      counts[name] = { error: err.message }
      process.exitCode = 1
    }
  }
  await pool.query('INSERT INTO import_runs (finished_at, counts) VALUES (UTC_TIMESTAMP(), ?)', [
    JSON.stringify(counts),
  ])
  console.log('import finished', JSON.stringify(counts))
} finally {
  await pool.end()
}
