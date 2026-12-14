import { transaction, replaceRows } from '../db/write.js'
import { fetchJson } from './http.js'

const BASE = 'https://data.etabus.gov.hk/v1/transport/kmb'

export async function importKmb(pool, fetch = fetchJson) {
  const [{ data: routes }, { data: stops }, { data: routeStops }] = await Promise.all([
    fetch(`${BASE}/route/`),
    fetch(`${BASE}/stop`),
    fetch(`${BASE}/route-stop/`),
  ])
  if (!routes.length || !stops.length || !routeStops.length) throw new Error('kmb returned no data')

  await transaction(pool, async (conn) => {
    const where = { co: 'KMB' }
    await replaceRows(
      conn,
      'routes',
      where,
      routes.map((r) => ({ ...r, ...where, operator: 'KMB' })),
      ['co', 'route', 'bound', 'service_type', 'orig_en', 'dest_en', 'operator'],
    )
    await replaceRows(
      conn,
      'stops',
      where,
      stops.map((s) => ({ ...where, stop_id: s.stop, name_en: s.name_en, lat: s.lat, lng: s.long })),
      ['co', 'stop_id', 'name_en', 'lat', 'lng'],
    )
    await replaceRows(
      conn,
      'route_stops',
      where,
      routeStops.map((r) => ({ ...r, ...where, stop_id: r.stop })),
      ['co', 'route', 'bound', 'service_type', 'seq', 'stop_id'],
    )
  })
  return { routes: routes.length, stops: stops.length, routeStops: routeStops.length }
}
