import { expect, test } from 'vitest'
import { landmarkName, outsideItsArea } from '../../src/lib/areas.js'

test('takes the areas off a landmark’s name', () => {
  expect(landmarkName('Ocean Park, HK Island')).toBe('ocean park')
  expect(landmarkName('@ Ocean Park, HK')).toBe('ocean park')
  expect(landmarkName('Ocean Park Hongkong')).toBe('ocean park')
  expect(landmarkName('Times Square Causeway Bay Hongkong')).toBe('times square')
  expect(landmarkName('Mui Wu - Lantau Island')).toBe('mui wu')
})

test('leaves names that say no area alone', () => {
  expect(landmarkName('Brew Bar, Shop 3')).toBe(false)
  expect(landmarkName('Ocean Park')).toBe(false)
  expect(landmarkName('Lamma Island')).toBe(false)
})

test('knows a pin is outside the area its name gives', () => {
  // Real Overture pins: one in Kowloon Tong, one in the harbour, one in Tsuen Wan.
  expect(outsideItsArea('Mui Wu - Lantau Island', { lat: 22.3337, lng: 114.1759 })).toBe(true)
  expect(outsideItsArea('Cheung Sha Beach, Lantau Island', { lat: 22.2896, lng: 114.2087 })).toBe(
    true,
  )
  expect(outsideItsArea('Ocean Park, HK Island', { lat: 22.3689, lng: 114.0779 })).toBe(true)
  expect(
    outsideItsArea('Tiger Roar Rock River Lantau Islands', { lat: 22.2507, lng: 114.1919 }),
  ).toBe(true)
  expect(outsideItsArea('Shui Hau Wan, Lantau Island', { lat: 22.222, lng: 113.92 })).toBe(false)
  expect(outsideItsArea('Ocean Park, HK', { lat: 22.3107, lng: 114.1702 })).toBe(false)
  expect(outsideItsArea('Lantau Peak', { lat: 22.249, lng: 113.92 })).toBe(false)
})
