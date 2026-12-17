import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import MapView from './MapView.jsx'

// An opaque tile counts as several megabytes against the browser's storage quota.
test('asks for tiles in a way their real size can be seen', () => {
  const { container } = render(<MapView />)
  const tile = container.querySelector('img.leaflet-tile')
  expect(tile.getAttribute('crossorigin')).toBe('anonymous')
})
