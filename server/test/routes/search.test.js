import { readFileSync } from 'node:fs'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { createApp } from '../../src/api.js'
import { testPool } from '../helpers/db.js'
import { seed } from '../helpers/seed.js'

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

test('looks up places for longer text', async () => {
  lookup.mockImplementation(answer({ addresses: als }))
  const { body } = await places('ocean')
  expect(body.places[0]).toEqual({
    name: 'OCEAN PARK',
    address: '180 WONG CHUK HANG ROAD, SOUTHERN DISTRICT',
    lat: 22.24571,
    lng: 114.17458,
    kind: 'address',
  })
  await places('ocean')
  expect(lookup).toHaveBeenCalledTimes(2)
})

test('lists Hong Kong landmarks before addresses, once each, in English', async () => {
  lookup.mockImplementation(answer({ landmarks: photon, addresses: als }))
  const { body } = await places('times square')
  expect(body.places.map((p) => p.name)).toEqual([
    'Times Square',
    'OCEAN PARK',
    'BARRACK BLOCK A EAST WING',
    'BARRACK BLOCK A WEST WING',
  ])
  expect(body.places[0]).toEqual({
    name: 'Times Square',
    address: 'Matheson Street, Wan Chai District',
    lat: 22.2783587,
    lng: 114.1821064,
    kind: 'commercial',
  })
})

test('still lists addresses when the landmark lookup fails', async () => {
  lookup.mockImplementation(answer({ landmarks: new Error('down'), addresses: als }))
  const { body } = await places('ocean park')
  expect(body.places[0].name).toBe('OCEAN PARK')
  expect(body.placesError).toBeUndefined()
})

test('looks for landmarks near the rider first', async () => {
  await places('mall', { lat: 22.3, lng: 114.17 })
  const photonUrl = lookup.mock.calls.map(([url]) => String(url)).find((u) => u.includes('photon'))
  expect(photonUrl).toContain('lat=22.3&lon=114.17')
})

test('skips the place lookup for short text and exact route numbers', async () => {
  await places('ab')
  await places('101')
  expect(lookup).not.toHaveBeenCalled()
})

test('says when the place lookup fails', async () => {
  lookup.mockRejectedValue(new Error('down'))
  const res = await places('wong chuk hang')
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
