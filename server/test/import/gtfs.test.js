import { createWriteStream, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test } from 'vitest'
import yazl from 'yazl'
import { importGtfs } from '../../src/import/gtfs.js'
import { testPool, truncateAll } from '../helpers/db.js'

const fixtures = fileURLToPath(new URL('../fixtures/gtfs/', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'gtfs-'))
const zipPath = join(dir, 'gtfs.zip')

const pool = await testPool()
let result

async function seed(route, stops) {
  await pool.query(
    "INSERT INTO routes (co, route, bound, service_type, operator) VALUES ('KMB', ?, 'O', 1, 'KMB')",
    [route],
  )
  for (const [i, [id, lat, lng]] of stops.entries()) {
    await pool.query('INSERT IGNORE INTO stops (co, stop_id, lat, lng) VALUES (?, ?, ?, ?)', [
      'KMB',
      id,
      lat,
      lng,
    ])
    await pool.query(
      "INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id) VALUES ('KMB', ?, 'O', 1, ?, ?)",
      [route, i + 1, id],
    )
  }
}

beforeAll(async () => {
  const zip = new yazl.ZipFile()
  for (const name of readdirSync(fixtures)) zip.addFile(join(fixtures, name), name)
  zip.end()
  await pipeline(zip.outputStream, createWriteStream(zipPath))

  await truncateAll(pool)
  await seed('1A', [
    ['S1', 22.3201, 114.2301],
    ['S2', 22.31, 114.2],
    ['S3', 22.2939, 114.1687],
  ])
  await seed('102', [
    ['J1', 22.279, 114.229],
    ['J2', 22.337, 114.14],
  ])
  await seed('9', [
    ['U1', 22.5, 114.1],
    ['U2', 22.51, 114.11],
  ])
  // A label carried over from an earlier import, on a route the feed no longer matches.
  await pool.query("UPDATE routes SET operator = 'KMB+CTB' WHERE route = '9'")
  result = await importGtfs(pool, zipPath)
})

afterAll(async () => {
  rmSync(dir, { recursive: true })
  await pool.end()
})

const fares = async (route) => {
  const [rows] = await pool.query('SELECT fare FROM route_stops WHERE route = ? ORDER BY seq', [
    route,
  ])
  return rows.map((r) => r.fare)
}

const operator = async (route) => {
  const [[row]] = await pool.query('SELECT operator FROM routes WHERE route = ?', [route])
  return row.operator
}

test('sets boarding fares, leaving the last stop empty', async () => {
  expect(await fares('1A')).toEqual([6.7, 5.1, null])
  expect(await fares('102')).toEqual([11.8, null])
})

test('leaves an unmatched variant without fares', async () => {
  expect(await fares('9')).toEqual([null, null])
  expect(result).toMatchObject({ matched: 2, unmatched: 1 })
})

test('takes the operator label from the matched agency', async () => {
  expect(await operator('102')).toBe('KMB+CTB')
  expect(await operator('1A')).toBe('KMB')
})

const timetable = async (route) => {
  const [rows] = await pool.query(
    `SELECT day_type, start_time, end_time, headway_min FROM timetables
     WHERE route = ? ORDER BY day_type, start_time`,
    [route],
  )
  return rows.map((r) => [r.day_type, r.start_time, r.end_time, r.headway_min])
}

test('stores the usual weekday and saturday timetables', async () => {
  expect(await timetable('1A')).toEqual([
    ['WD', '05:35', null, null],
    ['WD', '07:12', '07:39', 9],
    ['SAT', '25:10', null, null],
    // Sundays are listed under a second entry for the same route.
    ['SUN', '09:00', null, null],
  ])
  expect(await timetable('9')).toEqual([])
})

test('replaces the timetables on a second import', async () => {
  const again = await importGtfs(pool, zipPath)
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM timetables')
  expect(n).toBe(again.timetableRows)
})

test('drops an old label from a route that no longer matches', async () => {
  expect(await operator('9')).toBe('KMB')
})
