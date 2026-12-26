import { expect, test } from 'vitest'
import { nearestStop } from './nearestStop.js'

const stops = [
  { seq: 1, lat: 22.3, lng: 114.17 },
  { seq: 2, lat: 22.31, lng: 114.17 },
  { seq: 3, lat: null, lng: null },
]

test('picks the closest stop', () => {
  expect(nearestStop(stops, { lat: 22.309, lng: 114.17 })).toBe(2)
})

test('picks the closest stop however far away you are, and none without a location', () => {
  expect(nearestStop(stops, { lat: 22.4, lng: 114.17 })).toBe(2)
  expect(nearestStop(stops, null)).toBeNull()
})
