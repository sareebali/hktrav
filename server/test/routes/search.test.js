import { readFileSync } from 'node:fs'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed, seedChinese } from '../helpers/seed.js'

const pool = await testPool()
const api = request(createApp({ db: pool }))
const search = (q) => api.get('/api/search').query({ q })
const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)))
const als = fixture('als-ocean-park.json')
const photon = fixture('photon-times-square.json')
// Answers each place service from its own reply, or fails it when the reply is an error.
const answer =
  ({ landmarks = { features: [] }, addresses = { SuggestedAddress: [] } }) =>
  async (url) => {
    const reply = String(url).includes('photon') ? landmarks : addresses
    if (reply instanceof Error) throw reply
    return Response.json(reply)
  }
const lookup = vi.fn()
beforeAll(() => seed(pool))
beforeEach(() => {
  lookup.mockReset().mockImplementation(answer({}))
  vi.stubGlobal('fetch', lookup)
})
afterAll(() => pool.end())

test('ranks route numbers that start with the query', async () => {
  const { body } = await search(' 1a ')
  expect(body.routes[0].route).toBe('1A')
  const numbers = (await search('1')).body
  expect(numbers.routes.map((r) => r.route)).toEqual(['1', '1', '1A', '1A', '10', '101'])
  expect(numbers.stops).toEqual([])
})

test('finds destinations and stops by name', async () => {
  const { body } = await search('star')
  expect(body.routes.map((r) => r.destination)).toContain('STAR FERRY')
  expect(body.stops).toHaveLength(1)
  expect(body.stops[0]).toMatchObject({ co: 'KMB', name: 'STAR FERRY BUS TERMINUS' })
  expect(typeof body.stops[0].lat).toBe('number')
})

test('treats wildcard characters literally', async () => {
  const { body } = await search('%%%')
  expect(body).toEqual({ routes: [], stops: [] })
})

test('rejects an empty query', async () => {
  expect((await search('  ')).status).toBe(400)
})

test('finds routes that pass through a matching stop and names the stop', async () => {
  const { body } = await search('terminus')
  const viaStop = body.routes.find((r) => r.route === '1A')
  expect(viaStop).toMatchObject({ co: 'KMB', via: 'STAR FERRY BUS TERMINUS' })
})

test('lists every matching stop name, each with the routes that call there', async () => {
  const { body } = await search('cheung')
  expect(body.stops.map((s) => s.name).sort()).toEqual([
    'CHEUNG HANG ESTATE',
    'CHEUNG SHA WAN ROAD',
    'CHEUNG SHA WAN ROAD',
  ])
  const via = Object.fromEntries(body.routes.map((r) => [r.route, r.via]))
  expect(via['101']).toBe('CHEUNG SHA WAN ROAD')
  expect(via.N8).toBeUndefined()
  expect(via['10']).toBe('CHEUNG SHA WAN ROAD, CHEUNG HANG ESTATE')
})

test('puts popular stops first and caps routes per stop', async () => {
  const { body } = await search('cheung')
  expect(body.stops[0].name).toBe('CHEUNG SHA WAN ROAD')
  expect(body.routes.filter((r) => r.via?.startsWith('CHEUNG SHA WAN ROAD')).length).toBe(2)
})

test('does not repeat a route already found by number or destination', async () => {
  const { body } = await search('star')
  const keys = body.routes.map((r) => `${r.co}|${r.route}|${r.bound}|${r.serviceType}`)
  expect(new Set(keys).size).toBe(keys.length)
  expect(body.routes.find((r) => r.route === '1A').via).toBeUndefined()
})

test('caps short queries at 20 routes', async () => {
  const rows = Array.from({ length: 30 }, (_, i) => ['KMB', `9${i}`, 'O', 1, 'A', 'B', 'KMB'])
  await pool.query(
    'INSERT INTO routes (co, route, bound, service_type, orig_en, dest_en, operator) VALUES ?',
    [rows],
  )
  const { body } = await search('9')
  expect(body.routes).toHaveLength(20)
})

const places = (q, near = {}) => api.get('/api/search/places').query({ q, ...near })
const addresses = (q) => api.get('/api/search/addresses').query({ q })
const ours = [
  ['a', 'Chungking Mansions', 'chungkingmansions', 'shopping', 'Nathan Rd', 22.2965, 114.1724, 0.9],
  ['b', 'Tim Ho Wan', 'timhowan', 'restaurant', 'Sham Shui Po', 22.33, 114.16, 0.9],
  ['c', 'Tim Ho Wan', 'timhowan', 'restaurant', 'Central', 22.285, 114.158, 0.95],
  ['d', 'Mecca', 'mecca', 'restaurant', '', 22.3311, 114.1598, 0.6],
  ['e', 'Happy Time Cafe', 'happytimecafe', 'cafe', 'Mong Kok', 22.32, 114.17, 0.99],
  // Overture sometimes pins a place in Central when it could not place it.
  [
    'f',
    'HKUST, Shaw Auditorium',
    'hkustshawauditorium',
    'venue',
    'Clear Water Bay',
    22.2827,
    114.1581,
    0.76,
  ],
]
beforeAll(async () => {
  await pool.query('TRUNCATE TABLE places')
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES ?',
    [ours],
  )
})
const names = (body) => body.places.map((p) => p.name)

test('finds our own places however the name is spaced', async () => {
  const { body } = await places('chung king mansion')
  expect(body.places[0]).toEqual({
    name: 'Chungking Mansions',
    address: 'Nathan Rd',
    lat: 22.2965,
    lng: 114.1724,
    kind: 'shopping',
  })
})

test('puts names that start with the text first, then the nearest branch', async () => {
  expect(names((await places('tim ho')).body).slice(0, 2)).toEqual(['Tim Ho Wan', 'Tim Ho Wan'])
  const near = (await places('tim', { lat: 22.33, lng: 114.16 })).body.places
  expect(near.slice(0, 2).map((p) => p.address)).toEqual(['Sham Shui Po', 'Central'])
  expect(near[2].name).toBe('Happy Time Cafe')
})

test('suggests from two letters', async () => {
  expect(names((await places('me')).body)).toContain('Mecca')
  expect((await places('m')).body.places).toEqual([])
})

test('adds Hong Kong landmarks after our own, once each, in English', async () => {
  lookup.mockImplementation(answer({ landmarks: photon }))
  const { body } = await places('times square')
  expect(names(body)).toEqual(['Times Square'])
  expect(body.places[0]).toEqual({
    name: 'Times Square',
    address: 'Matheson Street, Wan Chai District',
    lat: 22.2783587,
    lng: 114.1821064,
    kind: 'commercial',
  })
})

test('keeps a station entrance when nothing else has its name', async () => {
  const entrance = (name, lng) => ({
    type: 'Feature',
    properties: { name, osm_value: 'subway_entrance', city: 'Hong Kong', district: 'Central' },
    geometry: { type: 'Point', coordinates: [lng, 22.285] },
  })
  lookup.mockImplementation(
    answer({
      landmarks: { features: [entrance('IFC Mall', 114.158), entrance('IFC Mall', 114.161)] },
    }),
  )
  const { body } = await places('ifc mall')
  expect(names(body)).toEqual(['IFC Mall'])
  expect(body.places[0].kind).toBe('place')
})

test('asks again with the words joined when little is found', async () => {
  lookup.mockImplementation(async (url) =>
    Response.json(String(url).includes('q=bigstore') ? photon : { features: [] }),
  )
  const { body } = await places('big store')
  expect(names(body)).toContain('Times Square')
})

const landmark = (name, lat, lng) => ({
  type: 'Feature',
  properties: { name, osm_value: 'attraction', city: 'Hong Kong', district: 'Sai Kung District' },
  geometry: { type: 'Point', coordinates: [lng, lat] },
})

test('trusts OpenStreetMap over a lone place of ours with the same name far away', async () => {
  lookup.mockImplementation(
    answer({ landmarks: { features: [landmark('HKUST (Shaw Auditorium)', 22.3338, 114.263)] } }),
  )
  const { body } = await places('hkust shaw')
  expect(body.places.map((p) => [p.name, p.lat])).toEqual([['HKUST (Shaw Auditorium)', 22.3338]])
})

test('drops our pins of a landmark with an area added to its name, far from the landmark', async () => {
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES ?',
    [
      [
        ['op1', 'Ocean Park, HK', 'oceanparkhk', 'attraction', 'Kowloon', 22.3107, 114.1702, 0.8],
        ['op2', 'Ocean Park Hongkong', 'oceanparkhongkong', 'park', '', 22.3911, 114.2061, 0.8],
        ['op3', 'Ocean Park Hongkong', 'oceanparkhongkong', 'park', '', 22.3689, 114.0779, 0.8],
        ['op4', 'Ocean Park Tower', 'oceanparktower', 'attraction', '', 22.2337, 114.1705, 0.8],
      ],
    ],
  )
  lookup.mockImplementation(
    answer({ landmarks: { features: [landmark('Ocean Park Hong Kong', 22.2474, 114.1763)] } }),
  )
  const { body } = await places('ocean park')
  expect(names(body).sort()).toEqual(['Ocean Park Hong Kong', 'Ocean Park Tower'])
  await pool.query("DELETE FROM places WHERE id LIKE 'op%'")
})

test('shows a landmark with an area in its name once, though pinned twice nearby', async () => {
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES ?',
    [
      [
        ['vp1', 'Peak Trail Hong Kong', 'peaktrailhongkong', 'trail', '', 22.2885, 114.1456, 0.8],
        ['vp2', 'Peak Trail Hong Kong', 'peaktrailhongkong', 'trail', '', 22.2823, 114.1459, 0.8],
      ],
    ],
  )
  const { body } = await places('peak trail')
  expect(names(body)).toEqual(['Peak Trail Hong Kong'])
  await pool.query("DELETE FROM places WHERE id LIKE 'vp%'")
})

test('keeps two branches whose names have a shop number after a comma', async () => {
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES ?',
    [
      [
        ['sb1', 'Brew Bar, Shop 3', 'brewbarshop3', 'cafe', '', 22.28, 114.158, 0.8],
        ['sb2', 'Brew Bar, Shop 3', 'brewbarshop3', 'cafe', '', 22.284, 114.158, 0.8],
      ],
    ],
  )
  const { body } = await places('brew bar')
  expect(names(body)).toEqual(['Brew Bar, Shop 3', 'Brew Bar, Shop 3'])
  await pool.query("DELETE FROM places WHERE id LIKE 'sb%'")
})

test('keeps every branch of a chain that OpenStreetMap has elsewhere', async () => {
  lookup.mockImplementation(
    answer({ landmarks: { features: [landmark('Tim Ho Wan', 22.3, 114.17)] } }),
  )
  const { body } = await places('tim ho wan')
  expect(body.places.map((p) => p.lat).sort()).toEqual([22.285, 22.3, 22.33])
})

test('looks for landmarks near the rider first', async () => {
  await places('mall', { lat: 22.3, lng: 114.17 })
  const photonUrl = lookup.mock.calls.map(([url]) => String(url)).find((u) => u.includes('photon'))
  expect(photonUrl).toContain('lat=22.3&lon=114.17')
})

test('still answers from our own places when the landmark lookup fails', async () => {
  lookup.mockImplementation(answer({ landmarks: new Error('down') }))
  const { body } = await places('mecca')
  expect(names(body)).toEqual(['Mecca'])
  expect(body.placesError).toBeUndefined()
  expect((await places('nothing like it')).body).toEqual({ places: [], placesError: true })
})

test('skips the place lookup for exact route numbers', async () => {
  await places('101')
  expect(lookup).not.toHaveBeenCalled()
})

test('looks up street addresses apart, for longer text', async () => {
  lookup.mockImplementation(answer({ addresses: als }))
  const { body } = await addresses('ocean')
  expect(body.places[0]).toEqual({
    name: 'OCEAN PARK',
    address: '180 WONG CHUK HANG ROAD, SOUTHERN DISTRICT',
    lat: 22.24571,
    lng: 114.17458,
    kind: 'address',
  })
  await addresses('ocean')
  expect(lookup).toHaveBeenCalledTimes(1)
  expect((await addresses('oc')).body).toEqual({ places: [] })
})

test('says when the address lookup fails', async () => {
  lookup.mockImplementation(answer({ addresses: new Error('down') }))
  const res = await addresses('wong chuk hang')
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ places: [], placesError: true })
})

test('never waits for the place lookup to answer a search', async () => {
  await search('star')
  expect(lookup).not.toHaveBeenCalled()
})

test('lists each stop that shares a name, with where its buses go', async () => {
  const { body } = await search('cheung sha')
  expect(body.stops.map((s) => [s.stopId, s.towards])).toEqual([
    ['E', ['TAI KOK TSUI', 'NIGHT START']],
    ['E2', ['KENNEDY TOWN']],
  ])
})

test('finds stops and routes by their Chinese names and answers in the language asked for', async () => {
  await seedChinese(pool)
  const { body } = await api.get('/api/search').query({ q: '尖沙咀碼頭', lang: 'tc' })
  expect(body.stops.map((s) => s.name)).toContain('尖沙咀碼頭巴士總站')
  expect(body.routes.find((r) => r.route === '1A').destination).toBe('尖沙咀碼頭')
  const simplified = await api.get('/api/search').query({ q: '尖沙咀码头', lang: 'sc' })
  expect(simplified.body.stops.map((s) => s.name)).toContain('尖沙咀码头巴士总站')
  const english = await api.get('/api/search').query({ q: 'star ferry', lang: 'tc' })
  expect(english.body.stops.map((s) => s.name)).toContain('尖沙咀碼頭巴士總站')
})

const inChinese = (q, lang = 'tc') => api.get('/api/search/places').query({ q, lang })

test('finds places by their Chinese names, with Chinese-only businesses and addresses', async () => {
  await pool.query(
    `INSERT INTO places (id, name, squashed, kind, address, name_zh, squashed_zh, address_zh, lat, lng, confidence)
     VALUES ('zh1', 'Tao Heung', 'taoheung', 'restaurant', 'Nathan Rd', '稻香 Tao Heung', '稻香taoheung', '彌敦道 尖沙咀', 22.3, 114.17, 0.9),
            ('zh2', '', '', 'restaurant', '', '謝瑞麟', '謝瑞麟', '尖沙咀', 22.2981, 114.1722, 0.9)`,
  )
  const chinese = await inChinese('謝瑞麟')
  expect(chinese.body.places).toEqual([
    { name: '謝瑞麟', address: '尖沙咀', lat: 22.2981, lng: 114.1722, kind: 'restaurant' },
  ])
  const both = await inChinese('稻香')
  expect(both.body.places[0]).toMatchObject({ name: '稻香 Tao Heung', address: '彌敦道 尖沙咀' })
  // English letters still find it, shown with its Chinese name; English mode shows English only.
  expect(names((await inChinese('tao heung')).body)).toEqual(['稻香 Tao Heung'])
  expect(names((await places('tao heung')).body)).toEqual(['Tao Heung'])
  expect((await places('謝瑞麟')).body.places).toEqual([])
})

test('asks OpenStreetMap in Chinese and shows the Chinese half of its bilingual names', async () => {
  lookup.mockImplementation(
    answer({
      landmarks: {
        features: [
          {
            geometry: { coordinates: [114.1687, 22.2937] },
            properties: {
              name: '尖沙咀鐘樓 Tsim Sha Tsui Clock Tower',
              street: '梳士巴利道 Salisbury Road',
              district: '油尖旺區 Yau Tsim Mong District',
              // Without a language OpenStreetMap names Hong Kong in both.
              state: '香港 Hong Kong',
              osm_value: 'tower',
            },
          },
        ],
      },
    }),
  )
  const { body } = await inChinese('鐘樓')
  expect(lookup.mock.calls[0][0]).not.toContain('lang=en')
  expect(body.places[0]).toMatchObject({
    name: '尖沙咀鐘樓',
    address: '梳士巴利道 油尖旺區',
    kind: 'tower',
  })
  await places('clock tower')
  expect(lookup.mock.calls.at(-1)[0]).toContain('lang=en')
})

test('gives government addresses in Chinese', async () => {
  lookup.mockImplementation(answer({ addresses: als }))
  const { body } = await api.get('/api/search/addresses').query({ q: 'ocean', lang: 'tc' })
  expect(body.places[0]).toMatchObject({ name: '海洋公園', address: '黃竹坑道180號 南區' })
})

test('under a Chinese name, an English address is kept only when it is a street', async () => {
  await pool.query(
    `INSERT INTO places (id, name, squashed, kind, address, name_zh, squashed_zh, lat, lng, confidence)
     VALUES ('zh3', 'Wing Wah', 'wingwah', 'restaurant', 'Kowloon', '榮華餅家', '榮華餅家', 22.31, 114.17, 0.9),
            ('zh4', 'Hang Heung', 'hangheung', 'restaurant', 'Un Chau St, 340', '恒香老餅家', '恒香老餅家', 22.32, 114.16, 0.9)`,
  )
  expect((await inChinese('榮華餅家')).body.places[0].address).toBe('')
  expect((await inChinese('恒香老餅家')).body.places[0].address).toBe('Un Chau St, 340')
})

test('simplified is searched as traditional and answered back in simplified', async () => {
  lookup.mockImplementation(answer({ addresses: als }))
  await pool.query(
    `INSERT INTO places (id, name, squashed, kind, address, name_zh, squashed_zh, address_zh, lat, lng, confidence)
     VALUES ('zh5', '', '', 'shop', '', '萬寧', '萬寧', '尖沙咀碼頭', 22.2981, 114.1722, 0.9)`,
  )
  const found = await inChinese('万宁', 'sc')
  expect(found.body.places[0]).toMatchObject({ name: '万宁', address: '尖沙咀码头' })
  const street = await api.get('/api/search/addresses').query({ q: 'ocean', lang: 'sc' })
  expect(street.body.places[0].name).toBe('海洋公园')
})

test('one place under two spellings is listed once, and stray symbols are dropped from names', async () => {
  await pool.query(
    `INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES
     ('dup1', '@ Ocean Park Pavilion, HK㊙', 'oceanparkpavilionhk', 'park', '', 22.2457, 114.1746, 0.9)`,
  )
  lookup.mockImplementation(
    answer({
      landmarks: {
        features: [
          {
            geometry: { coordinates: [114.1747, 22.2458] },
            properties: { name: 'Ocean Park Pavilion, HK', state: 'Hong Kong', osm_value: 'park' },
          },
        ],
      },
    }),
  )
  const { body } = await places('ocean park pavilion')
  expect(names(body)).toEqual(['Ocean Park Pavilion, HK'])
})

test('puts a place named exactly what was typed before longer names that start with it', async () => {
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence, name_zh, squashed_zh) VALUES ?',
    [
      [
        [
          'zx1',
          '',
          '',
          'hotel',
          '',
          22.2338,
          114.1707,
          0.97,
          '浪花公園萬豪酒店',
          '浪花公園萬豪酒店',
        ],
        ['zx2', '', '', 'park', '', 22.2459, 114.1755, 0.95, '浪花公園怡慶坊', '浪花公園怡慶坊'],
        ['zx3', '', '', 'park', '', 22.2332, 114.1702, 0.67, '浪花公園', '浪花公園'],
      ],
    ],
  )
  const { body } = await inChinese('浪花公園')
  expect(body.places[0].name).toBe('浪花公園')
  await pool.query("DELETE FROM places WHERE id LIKE 'zx%'")
})

test('counts "The" as part of an exact name, and puts the one pinned most often first', async () => {
  const row = (id, name, kind, lat, confidence) => [
    id,
    name,
    name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    kind,
    '',
    lat,
    114.16,
    confidence,
    null,
    null,
  ]
  await pool.query(
    'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence, name_zh, squashed_zh) VALUES ?',
    [
      [
        row('zp1', 'Summit', 'campus_building', 22.2767, 0.97),
        row('zp2', 'Summit Florist', 'florist', 22.2768, 0.9),
        row('zp3', 'The Summit', 'mountain', 22.2673, 0.77),
        row('zp4', 'The Summit', 'mountain', 22.2674, 0.78),
        row('zp5', '@the summit', 'travel_and_transportation', 22.2675, 0.77),
      ],
    ],
  )
  const { body } = await places('summit')
  expect(names(body).slice(0, 2)).toEqual(['The Summit', 'Summit'])
  await pool.query("DELETE FROM places WHERE id LIKE 'zp%'")
})
