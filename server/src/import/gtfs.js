import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parse } from 'csv-parse'
import unzipper from 'unzipper'
import { transaction } from '../db/write.js'
import { alignStops, faresByOrigin, parseTripId, rankVariants } from './match.js'

const AGENCIES = new Set(['KMB', 'LWB', 'CTB', 'KMB+CTB', 'LWB+CTB'])

export async function importGtfs(pool, source) {
  if (!/^https?:/.test(source)) return load(pool, source)

  const dir = await mkdtemp(join(tmpdir(), 'gtfs-'))
  try {
    const res = await fetch(source, { signal: AbortSignal.timeout(300000) })
    if (!res.ok) throw new Error(`${res.status} ${source}`)
    const file = join(dir, 'gtfs.zip')
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file))
    return await load(pool, file)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function load(pool, zipPath) {
  const zip = await unzipper.Open.file(zipPath)
  const rows = (name) => {
    const entry = zip.files.find((f) => f.path === name)
    if (!entry) throw new Error(`${name} missing from GTFS`)
    const parser = parse({ columns: true, bom: true })
    entry.stream().on('error', (err) => parser.destroy(err)).pipe(parser)
    return parser
  }

  const { variants: gtfs, tripIds } = await gtfsVariants(rows)
  const schedules = await timetables(rows, tripIds)
  const fareRows = []
  for await (const row of rows('fare_attributes.txt')) {
    if (AGENCIES.has(row.agency_id)) fareRows.push(row)
  }
  return apply(pool, gtfs, faresByOrigin(fareRows), schedules)
}

// The longest trip stands for each route and direction.
async function gtfsVariants(rows) {
  const routes = new Map()
  for await (const r of rows('routes.txt')) {
    if (AGENCIES.has(r.agency_id)) routes.set(r.route_id, r)
  }
  const points = new Map()
  for await (const s of rows('stops.txt')) {
    points.set(s.stop_id, { lat: Number(s.stop_lat), lng: Number(s.stop_lon) })
  }

  const trips = new Map()
  for await (const s of rows('stop_times.txt')) {
    if (!routes.has(s.trip_id.split('-')[0])) continue
    if (!trips.has(s.trip_id)) trips.set(s.trip_id, [])
    trips.get(s.trip_id).push({ ...points.get(s.stop_id), seq: Number(s.stop_sequence) })
  }

  const longest = new Map()
  for (const [id, stops] of trips) {
    const [routeId, dir] = id.split('-')
    const key = `${routeId}|${dir}`
    if (!longest.has(key) || stops.length > longest.get(key).length) longest.set(key, stops)
  }

  const variants = [...longest].map(([key, stops]) => {
    const [routeId, dir] = key.split('|')
    const { route_short_name: shortName, agency_id: agency } = routes.get(routeId)
    stops.sort((a, b) => a.seq - b.seq)
    return { routeId, shortName, dir: Number(dir), agency, stops }
  })
  return { variants, tripIds: [...trips.keys()] }
}

// Monday to Friday nearly always match. Where they differ, the most common weekday wins,
// so a Friday extra doesn't show as an overlapping row.
function weekday(days) {
  const sets = days.slice(0, 5).filter((d) => d.size)
  const counts = Map.groupBy(sets, (d) => [...d.keys()].sort().join())
  return [...counts.values()].sort((a, b) => b.length - a.length)[0]?.[0]
}

async function timetables(rows, tripIds) {
  const services = new Map()
  const names = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ')
  for await (const s of rows('calendar.txt')) {
    services.set(s.service_id, names.map((name) => s[name] === '1'))
  }
  const frequencies = new Map()
  for await (const f of rows('frequencies.txt')) {
    if (!frequencies.has(f.trip_id)) frequencies.set(f.trip_id, [])
    frequencies.get(f.trip_id).push({
      start: f.start_time.slice(0, 5),
      end: f.end_time.slice(0, 5),
      headway: Math.round(f.headway_secs / 60),
    })
  }

  const byRoute = new Map()
  for (const id of tripIds) {
    const { routeId, dir, serviceId, hhmm } = parseTripId(id)
    const key = `${routeId}|${dir}`
    if (!byRoute.has(key)) byRoute.set(key, names.map(() => new Map()))
    const departures = frequencies.get(id) ?? [{ start: hhmm, end: null, headway: null }]
    services.get(serviceId)?.forEach((runs, day) => {
      if (!runs) return
      for (const d of departures) byRoute.get(key)[day].set(`${d.start} ${d.end} ${d.headway}`, d)
    })
  }

  return new Map(
    [...byRoute].map(([key, days]) => {
      const byType = { WD: weekday(days), SAT: days[5], SUN: days[6] }
      const list = Object.entries(byType).flatMap(([type, set]) =>
        [...(set?.values() ?? [])].map((d) => [type, d.start, d.end, d.headway]),
      )
      return [key, list]
    }),
  )
}

async function apply(pool, gtfs, fares, schedules) {
  const [stopRows] = await pool.query(
    `SELECT rs.co, rs.route, rs.bound, rs.service_type, rs.seq, rs.stop_id, s.lat, s.lng
     FROM route_stops rs LEFT JOIN stops s ON s.co = rs.co AND s.stop_id = rs.stop_id
     ORDER BY rs.co, rs.route, rs.bound, rs.service_type, rs.seq`,
  )
  const variants = Map.groupBy(
    stopRows,
    (r) => `${r.co}|${r.route}|${r.bound}|${r.service_type}`,
  )
  const ranked = rankVariants(
    [...variants].map(([key, stops]) => ({ key, route: stops[0].route, stops })),
    gtfs,
  )
  const matches = new Map([...ranked].map(([key, [best]]) => [key, best]))
  const byId = new Map(gtfs.map((g) => [`${g.routeId}|${g.dir}`, g]))

  const updates = []
  const times = []
  for (const [key, stops] of variants) {
    const match = byId.get(matches.get(key))
    const byOrigin = fares.get(matches.get(key))
    const aligned = match ? alignStops(stops, match.stops) : []
    stops.forEach((s, i) => {
      const origin = i < stops.length - 1 ? match?.stops[aligned[i]]?.seq : undefined
      const fare = byOrigin?.get(origin) ?? null
      updates.push([s.co, s.route, s.bound, s.service_type, s.seq, s.stop_id, fare])
    })
    // The feed doesn't separate special departures, so only the main service gets a timetable.
    const { co, route, bound, service_type: serviceType } = stops[0]
    if (serviceType !== 1) continue
    // Some days are listed under another entry, such as a Sunday diversion.
    const covered = new Set()
    for (const id of ranked.get(key) ?? []) {
      const fresh = (schedules.get(id) ?? []).filter(([day]) => !covered.has(day))
      for (const time of fresh) times.push([co, route, bound, serviceType, ...time])
      for (const [day] of fresh) covered.add(day)
    }
  }

  await transaction(pool, async (conn) => {
    for (let i = 0; i < updates.length; i += 1000) {
      await conn.query(
        `INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id, fare) VALUES ?
         ON DUPLICATE KEY UPDATE fare = VALUES(fare)`,
        [updates.slice(i, i + 1000)],
      )
    }
    // Labels carried over from the last import don't outlive their match.
    await conn.query('UPDATE routes SET operator = co')
    // One update per operator label: thousands of round trips would outlast the transaction.
    const labels = Map.groupBy(matches, ([, match]) => byId.get(match).agency)
    for (const [operator, list] of labels) {
      await conn.query(
        'UPDATE routes SET operator = ? WHERE (co, route, bound, service_type) IN (?)',
        [operator, list.map(([key]) => key.split('|'))],
      )
    }
    await conn.query('DELETE FROM timetables')
    for (let i = 0; i < times.length; i += 1000) {
      await conn.query(
        `INSERT INTO timetables
           (co, route, bound, service_type, day_type, start_time, end_time, headway_min)
         VALUES ?`,
        [times.slice(i, i + 1000)],
      )
    }
  })

  return {
    matched: matches.size,
    unmatched: variants.size - matches.size,
    timetableRows: times.length,
  }
}
