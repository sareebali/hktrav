import { carryOver, replaceRows, transaction } from '../db/write.js'
import { fetchJson } from './http.js'

const ROUTE_COLUMNS = [
  'co',
  'route',
  'bound',
  'service_type',
  'orig_en',
  'orig_tc',
  'orig_sc',
  'dest_en',
  'dest_tc',
  'dest_sc',
  'operator',
]
const STOP_COLUMNS = ['co', 'stop_id', 'name_en', 'name_tc', 'name_sc', 'lat', 'lng']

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
    const variant = ['route', 'bound', 'service_type']
    const labelled = await carryOver(
      conn,
      'routes',
      'KMB',
      routes.map((r) => ({ ...r, ...where })),
      variant,
      ['operator'],
    )
    const priced = await carryOver(
      conn,
      'route_stops',
      'KMB',
      routeStops.map((r) => ({ ...r, ...where, stop_id: r.stop })),
      [...variant, 'seq', 'stop_id'],
      ['fare', 'partner_stop_id', 'partner_bound'],
    )
    await replaceRows(
      conn,
      'routes',
      where,
      labelled.map((r) => ({ ...r, operator: r.operator ?? 'KMB' })),
      ROUTE_COLUMNS,
    )
    await replaceRows(
      conn,
      'stops',
      where,
      stops.map((s) => ({ ...s, ...where, stop_id: s.stop, lng: s.long })),
      STOP_COLUMNS,
    )
    await replaceRows(conn, 'route_stops', where, priced, [
      'co',
      ...variant,
      'seq',
      'stop_id',
      'fare',
      'partner_stop_id',
      'partner_bound',
    ])
  })
  return { routes: routes.length, stops: stops.length, routeStops: routeStops.length }
}
