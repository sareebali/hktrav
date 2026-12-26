import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import RouteMap from './RouteMap.jsx'

const live = vi.hoisted(() => ({ coords: null, listeners: new Set() }))
vi.mock('../lib/liveLocation.js', () => ({
  read: () => ({ coords: live.coords }),
  subscribe(listener) {
    live.listeners.add(listener)
    return () => live.listeners.delete(listener)
  },
}))

const drawn = vi.hoisted(() => ({ props: null }))
// Stands in for the map, keeping what it was asked to draw.
const drawnView = (props) => {
  drawn.props = props
  return <div>{props.children}</div>
}

const north = (m) => 22.3 + m / 111320
const path = Array.from({ length: 31 }, (_, i) => [north(i * 100), 114.17])
const stops = [
  { seq: 1, name: 'FIRST', lat: north(0), lng: 114.17 },
  { seq: 2, name: 'MIDDLE', lat: north(1500), lng: 114.17 },
  { seq: 3, name: 'LAST', lat: north(3000), lng: 114.17 },
]
const inMinutes = (n) => ({ eta: new Date(Date.now() + n * 60000 - 1000).toISOString() })
const etas = [inMinutes(2), inMinutes(7), inMinutes(15)]

function show(props = {}) {
  return render(
    <RouteMap
      View={drawnView}
      map={{ lines: [path] }}
      path={path}
      stops={stops}
      stop={stops[2]}
      live={{ error: null }}
      etas={etas}
      onSelect={() => {}}
      {...props}
    />,
  )
}

beforeEach(() => {
  localStorage.clear()
  live.coords = null
  drawn.props = null
})

test('shows the chosen stop with its next two buses', () => {
  show()
  expect(screen.getByRole('region', { name: 'LAST' })).toBeInTheDocument()
  expect(screen.getByText('Next bus: 2 min · then 7 min')).toBeInTheDocument()
})

test('says how far you are from the stop, with the walk', () => {
  live.coords = { lat: north(2600), lng: 114.17, accuracy: 10 }
  show()
  expect(screen.getByText('You’re 400 m away · about 7 min walk')).toBeInTheDocument()
})

test('uses the page’s location until the live one comes', () => {
  show({ fallback: { lat: north(3000), lng: 114.17 } })
  expect(screen.getByText('You’re at this stop')).toBeInTheDocument()
})

test('draws the next two buses where they probably are, with their minutes', () => {
  show({ etas: [inMinutes(2), inMinutes(7)] })
  const buses = drawn.props.buses
  expect(buses.map((b) => b.label)).toEqual(['2 min', '7 min'])
  // Two minutes at about 300 m a minute is 600 m before the stop.
  expect((buses[0].lat - 22.3) * 111320).toBeCloseTo(2405, -1)
  expect(screen.getByText('Bus positions are estimated from arrival times.')).toBeInTheDocument()
})

test('the live buses can be turned off, and stay off', () => {
  const view = show()
  const toggle = screen.getByRole('switch', { name: 'Live buses' })
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  fireEvent.click(toggle)
  expect(drawn.props.buses).toEqual([])
  view.unmount()
  show()
  expect(screen.getByRole('switch', { name: 'Live buses' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
  expect(drawn.props.buses).toEqual([])
})

test('tapping a stop on the map chooses it', () => {
  const onSelect = vi.fn()
  show({ onSelect })
  act(() => drawn.props.onDotClick('2'))
  expect(onSelect).toHaveBeenCalledWith(2)
})

test('gives the operator’s note alone when there is no time', () => {
  show({ etas: [{ eta: null, remark: '' }] })
  expect(screen.getByText('No buses scheduled')).toBeInTheDocument()
  expect(screen.queryByText(/Next bus/)).not.toBeInTheDocument()
})

test('keeps the stop and its next bus in view, framed once the bus is known', () => {
  const view = show({ etas: undefined })
  expect(drawn.props.frame).toEqual({ key: '3|', points: [stops[2]] })
  view.rerender(
    <RouteMap
      View={drawnView}
      map={{ lines: [path], focus: [1, 2] }}
      path={path}
      stops={stops}
      stop={stops[2]}
      live={{ error: null }}
      etas={etas}
      onSelect={() => {}}
    />,
  )
  const { frame, focus } = drawn.props
  expect(frame.key).toBe('3|bus')
  expect(frame.points).toHaveLength(2)
  expect(frame.points[1].lat).toBeCloseTo(drawn.props.buses[0].lat)
  expect(focus).toBeUndefined()
})

test('moves the times on with the stop list, every 15 seconds, while the buses glide each second', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'))
  const eta = [{ eta: '2026-12-27T10:02:05Z' }]
  show({ etas: eta })
  expect(screen.getByText('Next bus: 3 min')).toBeInTheDocument()
  const before = drawn.props.buses[0].lat
  act(() => vi.advanceTimersByTime(6000))
  expect(screen.getByText('Next bus: 3 min')).toBeInTheDocument()
  expect(drawn.props.buses[0].lat).not.toBe(before)
  act(() => vi.advanceTimersByTime(9000))
  expect(screen.getByText('Next bus: 2 min')).toBeInTheDocument()
  vi.useRealTimers()
})
