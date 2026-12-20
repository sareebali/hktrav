import { expect, test } from 'vitest'
import { between } from '../../src/lib/shape.js'

const north = (metres) => 22.3 + metres / 111320
const east = (metres) => 114.17 + metres / 102800
// An L: north for 1 km, then east for 1 km.
const ell = [
  [north(0), east(0)],
  [north(500), east(0)],
  [north(1000), east(0)],
  [north(1000), east(500)],
  [north(1000), east(1000)],
]
const at = (lat, lng) => ({ lat, lng })

test('follows the route between two stops, round the corner', () => {
  const path = between(ell, at(north(200), east(10)), at(north(1010), east(700)))
  expect(path).toEqual([[north(200), east(10)], ell[1], ell[2], ell[3], [north(1010), east(700)]])
})

test('takes the first pass of a loop for the boarding stop', () => {
  const loop = [...ell, [north(0), east(1000)], [north(0), east(5)]]
  const path = between(loop, at(north(0), east(0)), at(north(600), east(0)))
  expect(path).toEqual([[north(0), east(0)], ell[1], [north(600), east(0)]])
})

test('gives up when a stop is far from the route', () => {
  expect(between(ell, at(north(200), east(0)), at(north(3000), east(3000)))).toBeNull()
})
