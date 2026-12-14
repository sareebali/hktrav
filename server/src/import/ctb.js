import pLimit from 'p-limit'
import { transaction, replaceRows } from '../db/write.js'
import { fetchJson } from './http.js'

const BASE = 'https://rt.data.gov.hk/v2/transport/citybus'
const DIRS = { outbound: 'O', inbound: 'I' }

export async function importCtb(pool, fetch = fetchJson, { concurrency = 5 } = {}) {
  const limit = pLimit(concurrency)
  const { data: list } = await fetch(`${BASE}/route/ctb`)
  if (!list.length) throw new Error('citybus returned no routes')

  const routes = []
  const routeStops = []
  await Promise.all(
    list.flatMap((r) =>
      Object.entries(DIRS).map(([dir, bound]) =>
        limit(async () => {
          const { data } = await fetch(`${BASE}/route-stop/ctb/${r.route}/${dir}`)
          if (!data.length) return
          const [orig_en, dest_en] =
            bound === 'O' ? [r.orig_en, r.dest_en] : [r.dest_en, r.orig_en]
          const key = { co: 'CTB', route: r.route, bound, service_type: 1 }
          routes.push({ ...key, orig_en, dest_en, operator: 'CTB' })
          for (const s of data) routeStops.push({ ...key, seq: s.seq, stop_id: s.stop })
        }),
      ),
    ),
  )

  if (!routeStops.length) throw new Error('citybus returned no route stops')

  const stops = []
  const failed = []
  await Promise.all(
    [...new Set(routeStops.map((s) => s.stop_id))].map((id) =>
      limit(async () => {
        try {
          const { data } = await fetch(`${BASE}/stop/${id}`)
          if (!data.name_en) throw new Error(`empty stop ${id}`)
          stops.push({ co: 'CTB', stop_id: id, name_en: data.name_en, lat: data.lat, lng: data.long })
        } catch (err) {
          console.warn(err.message)
          failed.push(id)
        }
      }),
    ),
  )

  await transaction(pool, async (conn) => {
    const where = { co: 'CTB' }
    await replaceRows(conn, 'routes', where, routes, [
      'co',
      'route',
      'bound',
      'service_type',
      'orig_en',
      'dest_en',
      'operator',
    ])
    // A stop that failed today keeps what was known about it.
    if (failed.length) {
      const [kept] = await conn.query(
        "SELECT co, stop_id, name_en, lat, lng FROM stops WHERE co = 'CTB' AND stop_id IN (?)",
        [failed],
      )
      stops.push(...kept)
    }
    await replaceRows(conn, 'stops', where, stops, ['co', 'stop_id', 'name_en', 'lat', 'lng'])
    await replaceRows(conn, 'route_stops', where, routeStops, [
      'co',
      'route',
      'bound',
      'service_type',
      'seq',
      'stop_id',
    ])
  })
  return {
    routes: routes.length,
    stops: stops.length,
    routeStops: routeStops.length,
    failedStops: failed.length,
  }
}
