import { expect, test } from 'vitest'
import { dropStrays } from '../../src/import/strays.js'

const park = (name, lat, lng, extra = {}) => ({
  name,
  zh: null,
  kind: 'amusement_park',
  lat,
  lng,
  ...extra,
})
const near = (i) => park('Ocean Park', 22.234 + i * 0.002, 114.172)
const names = (list) => list.map((p) => `${p.name}@${p.lat}`)

test('drops pins of a landmark far from where most of its pins are', () => {
  const real = [near(0), near(1), near(2), park('Ocean Park Hong Kong', 22.233, 114.172)]
  const strays = [
    park('Ocean Park Hongkong', 22.391, 114.206),
    park('@ Ocean Park, HK', 22.3107, 114.1702),
    park('Ocean Park', 22.4412, 114.1653),
  ]
  expect(names(dropStrays([...real, ...strays]))).toEqual(names(real))
})

test('counts Chinese and bilingual names of the same landmark together', () => {
  const real = [
    park('', 22.2332, 114.1702, { zh: '海洋公園' }),
    park('Ocean Park Hong Kong', 22.2331, 114.172, { zh: '香港海洋公園 Ocean Park Hong Kong' }),
    near(0),
  ]
  const stray = park('', 22.3186, 114.1643, { zh: '海洋公園' })
  expect(names(dropStrays([...real, stray]))).toEqual(names(real))
})

test('leaves a name found all over Hong Kong alone, like a playground', () => {
  const playgrounds = Array.from({ length: 12 }, (_, i) =>
    park('Playground', 22.25 + (i % 4) * 0.05, 114.1 + Math.floor(i / 4) * 0.05, { kind: 'park' }),
  )
  playgrounds.push(park('Playground', 22.2501, 114.1001, { kind: 'park' }))
  expect(dropStrays(playgrounds)).toHaveLength(13)
})

test('leaves shops and restaurants alone, since chains have branches everywhere', () => {
  const cafes = [0, 1, 2].map((i) => park('Brew Bar', 22.28 + i * 0.001, 114.158, { kind: 'cafe' }))
  const elsewhere = park('Brew Bar', 22.38, 114.19, { kind: 'cafe' })
  expect(dropStrays([...cafes, elsewhere])).toHaveLength(4)
})

test('leaves a long trail’s pins alone when none of them crowd together', () => {
  const trail = [113.86, 113.89, 113.95, 113.99].map((lng) =>
    park('Lantau Trail', 22.25, lng, { kind: 'recreational_trail_or_path' }),
  )
  expect(dropStrays(trail)).toHaveLength(4)
})

test('drops a pin whose name gives an area it is nowhere near', () => {
  const beach = park('Cheung Sha Beach, Lantau Island', 22.2896, 114.2087, { kind: 'beach' })
  const real = park('Shui Hau Wan, Lantau Island', 22.222, 113.92, { kind: 'beach' })
  expect(names(dropStrays([beach, real]))).toEqual(names([real]))
})

test('counts the landmark’s own parts towards where it really is', () => {
  const real = [near(0), near(1), { ...near(2), zh: 'Ocean Park 海洋公園' }]
  const strays = [0, 1, 2].map((i) => park('Ocean Park', 22.31 + i * 0.001, 114.17))
  const parts = [
    park('Ocean Park Tower', 22.234, 114.171),
    park('Ocean Park Water World', 22.236, 114.168, { kind: 'water_park' }),
    park('', 22.2362, 114.1675, { zh: '海洋公園後門' }),
  ]
  const kept = dropStrays([...real, ...strays, ...parts])
  expect(names(kept)).toEqual(names([...real, ...parts]))
})

test('leaves big places like trails and country parks alone, which spread far', () => {
  const trail = [0, 0.001, 0.002, 0.1].map((d) =>
    park('Wilson Trail', 22.3 + d, 114.2, { kind: 'recreational_trail_or_path' }),
  )
  expect(dropStrays(trail)).toHaveLength(4)
})

test('does not group places by what is left of a Chinese name, like "8" or "A"', () => {
  const blocks = [0, 0.001, 0.002, 0.003].map((d) =>
    park('A', 22.31 + d, 114.17, { kind: 'historic_site' }),
  )
  const far = park('A', 22.45, 114.17, { kind: 'historic_site' })
  expect(dropStrays([...blocks, far])).toHaveLength(5)
})

test('needs more than one pin of the landmark itself where it is said to be', () => {
  const lots = [0.05, 0.1, 0.15, 0.2].map((d) =>
    park('Car Park', 22.25 + d, 114.2, { kind: 'park' }),
  )
  const parts = [0, 1, 2].map((i) =>
    park(`Car Park ${i}`, 22.25, 114.2 + i * 0.001, { kind: 'parking' }),
  )
  const one = park('Car Park', 22.25, 114.2, { kind: 'park' })
  expect(dropStrays([...lots, ...parts, one])).toHaveLength(8)
})

test('does not chain unrelated names through one place that has both', () => {
  const lots = [0.05, 0.1, 0.15, 0.2].map((d) =>
    park('Car Park', 22.25 + d, 114.2, { kind: 'park' }),
  )
  const science = [0, 1, 2].map((i) => park('', 22.43, 114.207 + i * 0.001, { zh: '科學園' }))
  const both = park('Car Park', 22.43, 114.207, { zh: '科學園Car Park' })
  expect(dropStrays([...lots, ...science, both])).toHaveLength(8)
})

test('leaves country parks alone, which Overture calls parks but spread for kilometres', () => {
  const pins = [0, 0.001, 0.002].map((d) =>
    park('Tai Tam Country Park', 22.27 + d, 114.21, { kind: 'park' }),
  )
  const south = park('Tai Tam Country Park', 22.24, 114.2213, { kind: 'park' })
  const chinese = [0, 0.001, 0.002, 0.03].map((d) =>
    park('', 22.27 - d, 114.21, { zh: '大潭郊野公園', kind: 'park' }),
  )
  expect(dropStrays([...pins, south, ...chinese])).toHaveLength(8)
})

test('drops a landmark pinned away from the small place its name is in, even alone', () => {
  const real = [
    park('Shek O Beach', 22.2292, 114.2511, { kind: 'beach', zh: '石澳泳灘 Shek O Beach' }),
    park('Repulse Bay Beach', 22.236, 114.197, { kind: 'beach' }),
    park('Tian Tan Big Buddha - Ngong Ping 360', 22.2558, 113.9035, {
      kind: 'buddhist_place_of_worship',
    }),
    park('Ngong Ping 360', 22.2903, 113.9385, { kind: 'buddhist_place_of_worship' }),
  ]
  const strays = [
    park('Shek O Beach', 22.3021, 114.173, { kind: 'beach' }),
    park('', 22.4231, 114.2298, { kind: 'beach', zh: '石澳泳灘' }),
    park('Repulse Bay Beach', 22.2659, 114.134, { kind: 'beach' }),
    park('Big Buddha, Hong Kong', 22.3196, 114.1704, { kind: 'historic_site' }),
    park('The Big Buddha - Ngong Ping', 22.3003, 114.1763, { kind: 'buddhist_place_of_worship' }),
    park('', 22.2985, 114.1811, { kind: 'mountain', zh: '天壇大佛' }),
  ]
  expect(names(dropStrays([...real, ...strays]))).toEqual(names(real))
})

test('leaves shops named after a place alone, and the other Ngong Ping in Sai Kung', () => {
  const kept = [
    park('Repulse Bay Seafood', 22.31, 114.17, { kind: 'restaurant' }),
    park('Ngong Ping, Sai Kung', 22.3908, 114.2528, { kind: 'mountain' }),
    park('Shek O Country Park', 22.25, 114.235, { kind: 'park' }),
    park('', 22.3912, 114.2527, { kind: 'mountain', zh: '馬鞍山昂坪平原' }),
    park('23 Repulse Bay Road', 22.2607, 114.1923, { kind: 'historic_site' }),
  ]
  expect(dropStrays(kept)).toHaveLength(5)
})
