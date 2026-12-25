import { renderHook, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { useGeolocation } from './useGeolocation.js'

const live = vi.hoisted(() => ({ allow: vi.fn() }))
vi.mock('../lib/liveLocation.js', () => live)

test('lets the maps follow you once a page has been given your location', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 22.3, longitude: 114.17 } }) },
  })
  const { result } = renderHook(() => useGeolocation())
  await waitFor(() => expect(result.current.coords).toEqual({ lat: 22.3, lng: 114.17 }))
  expect(live.allow).toHaveBeenCalled()
})
