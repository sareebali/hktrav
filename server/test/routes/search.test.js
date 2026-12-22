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
