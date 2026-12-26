import { afterAll, beforeEach, expect, test } from 'vitest'
import { importOverture } from '../../src/import/overture.js'
import { testPool } from '../helpers/db.js'

const pool = await testPool()
beforeEach(async () => {
  await pool.query('TRUNCATE TABLE places')
  await pool.query('TRUNCATE TABLE place_sources')
})
afterAll(() => pool.end())

const rows = [
  {
    id: 'a',
    name: 'Mecca Halal Foods',
    kind: 'restaurant',
    street: 'Un Chau St, 340號, Fung Cheng Building, 地下4 舖',
    locality: 'Cheung Sha Wan',
    lat: 22.33753,
    lng: 114.15665,
    confidence: 0.95,
  },
  {
    id: 'b',
    name: 'Chungking Mansions 重慶大廈',
    kind: 'shopping',
    street: null,
    locality: '尖沙咀',
    lat: 22.2965,
    lng: 114.1724,
    confidence: 0.9,
  },
]
const stored = async () =>
  (await pool.query('SELECT id, name, squashed, kind, address FROM places ORDER BY id'))[0]

test('stores places in English with a squashed name for matching', async () => {
  const result = await importOverture(pool, { release: '2026-12-16.0', read: async () => rows })
  expect(result).toEqual({ release: '2026-12-16.0', places: 2 })
  expect(await stored()).toEqual([
    {
      id: 'a',
      name: 'Mecca Halal Foods',
      squashed: 'meccahalalfoods',
      kind: 'restaurant',
      address: 'Un Chau St, 340, Fung Cheng Building, 4',
    },
    {
      id: 'b',
      name: 'Chungking Mansions',
      squashed: 'chungkingmansions',
      kind: 'shopping',
      address: '',
    },
  ])
})

test('tidies what removing the Chinese leaves, and keeps long names to size', async () => {
  const odd = [
    { ...rows[0], id: 'c', name: 'Hana-Musubi (花結)' },
    { ...rows[0], id: 'd', name: 'A'.repeat(260), street: 'B'.repeat(400) },
    { ...rows[0], id: 'e', name: 'Mecca', street: '欽州街37號西九龍中心', locality: '深水埗' },
  ]
  await importOverture(pool, { release: '2026-12-16.0', read: async () => odd })
  const [c, d, e] = await stored()
  expect(e.address).toBe('')
  expect(c.name).toBe('Hana-Musubi')
  expect(d.name).toHaveLength(200)
  expect(d.address).toHaveLength(300)
})

test('skips a release it already has', async () => {
  let reads = 0
  const read = async () => {
    reads += 1
    return rows
  }
  await importOverture(pool, { release: '2026-12-16.0', read })
  expect(await importOverture(pool, { release: '2026-12-16.0', read })).toEqual({
    release: '2026-12-16.0',
    skipped: true,
  })
  expect(reads).toBe(1)
})

test('keeps the old places when a release comes back empty', async () => {
  await importOverture(pool, { release: '2026-12-16.0', read: async () => rows })
  await expect(
    importOverture(pool, { release: '2027-01-20.0', read: async () => [] }),
  ).rejects.toThrow('no places')
  expect(await stored()).toHaveLength(2)
})

test('refuses a release name that is not one', async () => {
  await expect(importOverture(pool, { release: "x'; DROP" })).rejects.toThrow('release')
})

test('drops places on a default spot unless their address is a real one', async () => {
  const spot = { lat: 22.2826, lng: 114.158, kind: 'restaurant', confidence: 0.8 }
  const there = (id, name, street, locality = null) => ({ id, name, street, locality, ...spot })
  const crowd = Array.from({ length: 8 }, (_, i) => there(`x${i}`, `Place ${i}`, 'Hong Kong'))
  const read = async () => [
    ...crowd,
    {
      ...there('lost', 'HKUST Shaw Auditorium', null, 'Clear Water Bay'),
      lat: 22.28268,
      lng: 114.15812,
    },
    there('street', 'Wing Shop', 'Des Voeux Rd Central'),
    there('number', 'Number Shop', 'Shop 12, Hong Kong'),
    { ...rows[1], id: 'alone' },
  ]
  await importOverture(pool, { release: '2026-12-16.0', read })
  expect((await stored()).map((p) => p.id)).toEqual(['alone', 'number', 'street'])
})

test('reads a release again when the rules for keeping places have changed', async () => {
  await pool.query(
    "INSERT INTO place_sources (source, version) VALUES ('overture', '2026-12-16.0')",
  )
  const result = await importOverture(pool, { release: '2026-12-16.0', read: async () => rows })
  expect(result).toEqual({ release: '2026-12-16.0', places: 2 })
})

test('keeps Chinese names and addresses as written, including places with no English name', async () => {
  const chinese = [
    { ...rows[0], id: 'z1', name: '稻香', street: '彌敦道100號', locality: '尖沙咀' },
    { ...rows[0], id: 'z2', name: 'Carpenter Tan 譚木匠', street: 'Nathan Rd', locality: '尖沙咀' },
  ]
  await importOverture(pool, { release: '2026-12-16.0', read: async () => chinese })
  const [saved] = await pool.query(
    'SELECT id, name, squashed, name_zh, squashed_zh, address_zh FROM places ORDER BY id',
  )
  expect(saved).toEqual([
    {
      id: 'z1',
      name: '',
      squashed: '',
      name_zh: '稻香',
      squashed_zh: '稻香',
      address_zh: '彌敦道100號 尖沙咀',
    },
    {
      id: 'z2',
      name: 'Carpenter Tan',
      squashed: 'carpentertan',
      name_zh: 'Carpenter Tan 譚木匠',
      squashed_zh: 'carpentertan譚木匠',
      address_zh: '尖沙咀',
    },
  ])
})

test('leaves out pins of a landmark far from the landmark', async () => {
  const pin = (id, lat, lng) => ({
    id,
    name: 'Ocean Park',
    kind: 'amusement_park',
    street: '180 Wong Chuk Hang Rd',
    locality: 'Hong Kong',
    lat,
    lng,
    confidence: 0.9,
  })
  const park = [
    pin('op1', 22.234, 114.172),
    pin('op2', 22.236, 114.172),
    pin('op3', 22.238, 114.17),
  ]
  const stray = pin('op4', 22.391, 114.206)
  const beach = {
    ...pin('b1', 22.2896, 114.2087),
    name: 'Cheung Sha Beach, Lantau Island',
    kind: 'beach',
  }
  await importOverture(pool, {
    release: '2026-12-16.0',
    read: async () => [...park, stray, beach],
  })
  const [stored] = await pool.query('SELECT id FROM places ORDER BY id')
  expect(stored.map((p) => p.id)).toEqual(['op1', 'op2', 'op3'])
})
