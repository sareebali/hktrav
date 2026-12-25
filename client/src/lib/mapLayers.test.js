import { expect, test } from 'vitest'
import { accuracyRadius, fitPoints, labelField, layers, styleUrl, toFeatures } from './mapLayers.js'

test('turns lat,lng pairs into GeoJSON lng,lat order', () => {
  const { lines, walks } = toFeatures({ lines: [[[22.3, 114.1]]], walks: [[[22.4, 114.2]]] })
  expect(lines.features[0].geometry.coordinates).toEqual([[114.1, 22.3]])
  expect(walks.features[0].geometry.coordinates).toEqual([[114.2, 22.4]])
})

test('keeps each dot’s key, label, kind and focus in its properties', () => {
  const { dots } = toFeatures({
    dots: [
      { key: 'end', lat: 1, lng: 2, label: 'Here', kind: 'end' },
      { key: 'a', lat: 3, lng: 4, label: 'Stop A', focused: true },
    ],
  })
  expect(dots.features.map((f) => f.properties)).toEqual([
    { key: 'end', label: 'Here', kind: 'end', focused: false },
    { key: 'a', label: 'Stop A', kind: 'stop', focused: true },
  ])
  expect(dots.features[1].geometry.coordinates).toEqual([4, 3])
})

test('picks the light or dark map', () => {
  expect(styleUrl('light')).toBe('https://tiles.openfreemap.org/styles/positron')
  expect(styleUrl('dark')).toBe('https://tiles.openfreemap.org/styles/dark')
})

test('draws walks dotted and buses solid, under the dots', () => {
  const ids = layers('light').map((l) => l.id)
  expect(ids.indexOf('walk')).toBeLessThan(ids.indexOf('dots'))
  expect(ids.indexOf('bus')).toBeLessThan(ids.indexOf('dots'))
  const walk = layers('light').find((l) => l.id === 'walk')
  expect(walk.paint['line-dasharray']).toEqual([0, 2])
  expect(walk.layout['line-cap']).toBe('round')
  const bus = layers('dark').find((l) => l.id === 'bus')
  expect(bus.paint['line-color']).toBe('#4fd1c5')
  expect(bus.paint['line-dasharray']).toBeUndefined()
})

test('fits to the lines when there are any, otherwise to the dots', () => {
  const dots = [{ key: 'a', lat: 1, lng: 2 }]
  expect(fitPoints({ lines: [[[5, 6]]], walks: [[[7, 8]]], dots })).toEqual([
    [6, 5],
    [8, 7],
  ])
  expect(fitPoints({ dots })).toEqual([[2, 1]])
})

test('labels the map in the language chosen, falling back to the local name', () => {
  expect(labelField('en')).toEqual([
    'coalesce',
    ['get', 'name:en'],
    ['get', 'name:latin'],
    ['get', 'name'],
  ])
  expect(labelField('tc')[1]).toEqual(['get', 'name:zh-Hant'])
  expect(labelField('sc')[1]).toEqual(['get', 'name:zh-Hans'])
  expect(labelField('sc').at(-1)).toEqual(['get', 'name'])
})

test('sizes the accuracy circle in metres on the ground at every zoom', () => {
  const [, , , zoom0, pixels0, zoom24, pixels24] = accuracyRadius(0, 100)
  // At zoom 0 the equator's 40,075 km fills 512 pixels.
  expect(zoom0).toBe(0)
  expect(pixels0).toBeCloseTo(100 / (40075016.686 / 512))
  expect(zoom24).toBe(24)
  expect(pixels24 / pixels0).toBeCloseTo(2 ** 24)
  // Ground shrinks away from the equator, so the same metres take more pixels.
  expect(accuracyRadius(60, 100)[4]).toBeCloseTo(pixels0 * 2)
})

test('keeps the accuracy circle under the route lines', () => {
  const ids = layers('light').map((l) => l.id)
  expect(ids[0]).toBe('me-accuracy')
})
