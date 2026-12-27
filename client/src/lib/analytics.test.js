import { expect, test } from 'vitest'
import { withoutPlaces } from './analytics.js'

const sent = (path) => withoutPlaces({ type: 'pageview', url: `https://hktrav.test${path}` })

test('drops coordinates, place names and searches', () => {
  expect(sent('/plan?fromLat=22.3&fromLng=114.17&toName=Home#x')).toEqual({
    type: 'pageview',
    url: 'https://hktrav.test/plan',
  })
  expect(sent('/search?q=home').url).toBe('https://hktrav.test/search')
})

test('drops which stop was opened but keeps the route', () => {
  expect(sent('/stop/KMB/ABC123').url).toBe('https://hktrav.test/stop')
  expect(sent('/route/KMB/1/I/1?stop=3').url).toBe('https://hktrav.test/route/KMB/1/I/1')
})
