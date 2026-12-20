import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import MapView from './MapView.jsx'

const maps = []
let broken = false
let reduced = false

vi.mock('maplibre-gl', () => {
  class FakeMap {
    constructor(options) {
      if (broken) throw new Error('no WebGL')
      this.options = options
      this.handlers = {}
      this.sources = {}
      this.layers = []
      this.calls = []
      maps.push(this)
    }
    on(event, layer, fn) {
      const key = fn ? `${event}:${layer}` : event
      this.handlers[key] = fn ?? layer
    }
    emit(key, arg) {
      this.handlers[key]?.(arg)
    }
    addSource(id, source) {
      this.sources[id] = { ...source, setData: (data) => (this.sources[id].data = data) }
    }
    queryRenderedFeatures(box, { layers }) {
      this.calls.push(['query', box, layers])
      return this.rendered ?? []
    }
    getStyle() {
      return {
        layers: [
          { id: 'place', layout: { 'text-field': '{name}' } },
          { id: 'shield', layout: { 'text-field': '{ref}' } },
        ],
      }
    }
    setLayoutProperty(id, name, value) {
      this.calls.push(['setLayoutProperty', id, name, value])
    }
    getSource(id) {
      return this.sources[id]
    }
    addLayer(layer) {
      this.layers.push(layer.id)
    }
    setStyle(url) {
      this.calls.push(['setStyle', url])
      this.sources = {}
      this.layers = []
    }
    record(name) {
      return (...args) => this.calls.push([name, ...args])
    }
    fitBounds = this.record('fitBounds')
    jumpTo = this.record('jumpTo')
    easeTo = this.record('easeTo')
    zoomIn = this.record('zoomIn')
    zoomOut = this.record('zoomOut')
    resize() {}
    remove() {}
    getCenter() {
      return { lat: 22.3, lng: 114.17 }
    }
    getZoom() {
      return 15
    }
    getCanvas() {
      return { style: {} }
    }
  }
  class Popup {
    setLngLat() {
      return this
    }
    setText() {
      return this
    }
    addTo() {
      return this
    }
    remove() {}
  }
  return { Map: FakeMap, Popup, setWorkerUrl() {} }
})

beforeEach(() => {
  maps.length = 0
  broken = false
  reduced = false
  window.matchMedia = (query) => ({
    matches: query.includes('reduce') ? reduced : false,
    addEventListener() {},
    removeEventListener() {},
  })
})
afterEach(() => {
  delete document.documentElement.dataset.theme
})

const line = [
  [22.3, 114.1],
  [22.31, 114.12],
]
const walk = [
  [22.29, 114.1],
  [22.3, 114.1],
]
const dots = [{ key: 'a', lat: 22.3, lng: 114.1, label: 'Stop A' }]

function loaded(props) {
  const view = render(<MapView {...props} />)
  const [map] = maps
  act(() => map.emit('style.load'))
  return { ...view, map }
}

test('draws bus, walk and dot layers from the props', () => {
  const { map } = loaded({ lines: [line], walks: [walk], dots })
  expect(map.layers).toEqual(expect.arrayContaining(['bus', 'walk', 'dots']))
  expect(map.sources.walks.data.features).toHaveLength(1)
  expect(map.sources.lines.data.features[0].geometry.coordinates[0]).toEqual([114.1, 22.3])
})

test('labels the map in English', () => {
  const { map } = loaded({ dots })
  const changed = map.calls.filter(([name]) => name === 'setLayoutProperty')
  expect(changed.map(([, id]) => id)).toEqual(['place'])
  const [[, , , value]] = changed
  expect(value[1]).toEqual(['get', 'name:en'])
})

test('fits the camera to the lines', () => {
  const { map } = loaded({ lines: [line], walks: [walk], dots })
  const [, bounds] = map.calls.find(([name]) => name === 'fitBounds')
  expect(bounds).toEqual([
    [114.1, 22.29],
    [114.12, 22.31],
  ])
})

test('swaps between the light and dark maps with the theme and redraws', async () => {
  const { map } = loaded({ lines: [line], dots })
  expect(map.options.style).toContain('positron')
  await act(async () => {
    document.documentElement.dataset.theme = 'dark'
    await new Promise((r) => setTimeout(r))
  })
  expect(map.calls).toContainEqual(['setStyle', 'https://tiles.openfreemap.org/styles/dark'])
  act(() => map.emit('style.load'))
  expect(map.layers).toContain('bus')
  expect(map.sources.lines.data.features).toHaveLength(1)
})

test('tells the page which dot was tapped, with a finger-sized target', () => {
  const onDotClick = vi.fn()
  const { map } = loaded({ dots, onDotClick })
  map.rendered = [
    { properties: { key: 'far' }, geometry: { coordinates: [114.2, 22.4] } },
    { properties: { key: 'a' }, geometry: { coordinates: [114.1, 22.3] } },
  ]
  map.project = ([lng]) => ({ x: lng === 114.1 ? 101 : 120, y: 100 })
  map.emit('click', { point: { x: 100, y: 100 }, lngLat: { lng: 114.1, lat: 22.3 } })
  expect(map.calls).toContainEqual([
    'query',
    [
      [78, 78],
      [122, 122],
    ],
    ['dots'],
  ])
  expect(onDotClick).toHaveBeenCalledWith('a')
})

test('reports where the map was moved to', () => {
  const onMove = vi.fn()
  const { map } = loaded({ dots, onMove })
  map.emit('moveend')
  expect(onMove).toHaveBeenCalledWith({ lat: 22.3, lng: 114.17, zoom: 15 })
})

test('has zoom buttons, and a my location button when the page can locate', async () => {
  const onLocate = vi.fn()
  const { map } = loaded({ dots, onLocate })
  await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  await userEvent.click(screen.getByRole('button', { name: 'Show my location' }))
  expect(map.calls.map(([name]) => name)).toContain('zoomIn')
  expect(onLocate).toHaveBeenCalled()
})

test('says the map is unavailable when the browser cannot draw it', () => {
  broken = true
  render(<MapView dots={dots} />)
  expect(screen.getByText('Map unavailable')).toBeInTheDocument()
})

test('jumps instead of gliding when motion is reduced', () => {
  reduced = true
  const { map } = loaded({ focus: [22.3, 114.1], dots })
  expect(map.calls.map(([name]) => name)).toContain('jumpTo')
  expect(map.calls.map(([name]) => name)).not.toContain('easeTo')
})

test('centres again on the same place when asked again', () => {
  const view = render(<MapView dots={dots} focus={[22.3, 114.1, 1]} />)
  const [map] = maps
  view.rerender(<MapView dots={dots} focus={[22.3, 114.1, 2]} />)
  expect(map.calls.filter(([name]) => name === 'easeTo')).toHaveLength(2)
})

test('leaves the view alone when new dots arrive around a focus', () => {
  const view = render(<MapView dots={dots} focus={[22.3, 114.1]} />)
  const [map] = maps
  const more = [...dots, { key: 'b', lat: 22.31, lng: 114.11, label: 'Stop B' }]
  view.rerender(<MapView dots={more} focus={[22.3, 114.1]} />)
  expect(map.calls.map(([name]) => name)).toEqual(['easeTo'])
})

test('credits the Lands Department when its walking routes are drawn', () => {
  loaded({ dots, credit: 'landsd' })
  expect(screen.getByRole('img', { name: 'Lands Department' })).toHaveAttribute(
    'src',
    '/credit/landsd.jpg',
  )
  expect(screen.getByText('Map from Lands Department')).toBeInTheDocument()
})

test('folds the map credits to a button a few seconds after the map loads', () => {
  vi.useFakeTimers()
  const { container, map } = loaded({ dots })
  const credit = document.createElement('details')
  credit.className = 'maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show'
  container.querySelector('.map-canvas').append(credit)
  act(() => map.emit('load'))
  act(() => vi.advanceTimersByTime(4000))
  expect(credit).toHaveClass('maplibregl-compact-show')
  act(() => vi.advanceTimersByTime(1000))
  expect(credit).not.toHaveClass('maplibregl-compact-show')
  vi.useRealTimers()
})
