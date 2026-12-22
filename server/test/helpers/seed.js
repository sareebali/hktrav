import { truncateAll } from './db.js'

const routes = [
  ['KMB', '1', 'O', 1, 'CHUK YUEN ESTATE', 'STAR FERRY', 'KMB'],
  ['KMB', '1A', 'O', 1, 'SAU MAU PING', 'STAR FERRY', 'KMB'],
  ['KMB', '1A', 'I', 1, 'STAR FERRY', 'SAU MAU PING', 'KMB'],
  ['KMB', '2', 'O', 1, 'SO UK', 'STAR FERRY (CIRCULAR)', 'KMB'],
  ['KMB', '10', 'O', 1, 'CHOI WAN', 'TAI KOK TSUI', 'KMB'],
  ['KMB', '101', 'O', 1, 'KWUN TONG', 'KENNEDY TOWN', 'KMB+CTB'],
  ['CTB', '101', 'O', 1, 'Kwun Tong', 'Kennedy Town', 'KMB+CTB'],
  ['CTB', 'A41', 'O', 1, 'Airport', 'Sha Tin', 'CTB'],
  ['KMB', 'N8', 'O', 1, 'NIGHT END', 'NIGHT START', 'KMB'],
  ['CTB', '1', 'O', 1, 'Central', 'Happy Valley', 'CTB'],
]

const north = (metres) => 22.3 + metres / 111320

const stops = [
  ['KMB', 'A', 'MIDDLE ROAD', north(0), 114.17],
  ['KMB', 'B', 'STAR FERRY BUS TERMINUS', north(300), 114.17],
  ['KMB', 'B2', 'STAR FERRY BUS TERMINUS', north(300.5), 114.17],
  ['KMB', 'C', 'FAR AWAY', north(2000), 114.17],
  ['CTB', 'D', 'Central Pier', north(100), 114.17],
  ['KMB', 'E', 'CHEUNG SHA WAN ROAD', north(20000), 114.17],
  ['KMB', 'E2', 'CHEUNG SHA WAN ROAD', north(20500), 114.17],
  ['KMB', 'F', 'CHEUNG HANG ESTATE', north(21000), 114.17],
]

const routeStops = [
  ['KMB', '1A', 'O', 1, 1, 'A', 6.7],
  ['KMB', '1A', 'O', 1, 2, 'B', 5.1],
  ['KMB', '1A', 'O', 1, 3, 'C', null],
  ['KMB', '2', 'O', 1, 1, 'B2', null],
  ['KMB', '2', 'O', 1, 2, 'C', null],
  ['CTB', '1', 'O', 1, 1, 'D', 4],
  ['CTB', '1', 'O', 1, 2, 'D', null],
  ['KMB', '10', 'O', 1, 1, 'E', null],
  ['KMB', '10', 'O', 1, 2, 'F', null],
  ['KMB', '10', 'O', 1, 3, 'A', null],
  ['KMB', '101', 'O', 1, 1, 'E2', null],
  ['KMB', 'N8', 'O', 1, 1, 'E', null],
  ['KMB', 'N8', 'O', 1, 2, 'A', null],
]

export async function seed(pool) {
  await truncateAll(pool)
  await pool.query(
    'INSERT INTO routes (co, route, bound, service_type, orig_en, dest_en, operator) VALUES ?',
    [routes],
  )
  await pool.query('INSERT INTO stops (co, stop_id, name_en, lat, lng) VALUES ?', [stops])
  await pool.query(
    'INSERT INTO route_stops (co, route, bound, service_type, seq, stop_id, fare) VALUES ?',
    [routeStops],
  )
}

export async function seedChinese(pool) {
  await pool.query(
    `UPDATE routes SET dest_tc = '尖沙咀碼頭', dest_sc = '尖沙咀码头', orig_tc = '秀茂坪', orig_sc = '秀茂坪'
     WHERE co = 'KMB' AND route = '1A' AND bound = 'O'`,
  )
  await pool.query(
    "UPDATE stops SET name_tc = '中間道', name_sc = '中间道' WHERE co = 'KMB' AND stop_id = 'A'",
  )
  await pool.query(
    "UPDATE stops SET name_tc = '尖沙咀碼頭巴士總站', name_sc = '尖沙咀码头巴士总站' WHERE stop_id IN ('B', 'B2')",
  )
}
