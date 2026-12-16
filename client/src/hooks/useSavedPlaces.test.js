import { act, renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { useSavedPlaces } from './useSavedPlaces.js'

const home = { label: 'Home', name: 'MIDDLE ROAD', lat: 22.3, lng: 114.17 }

test('keeps one place per label across remounts', () => {
  const first = renderHook(() => useSavedPlaces())
  act(() => first.result.current.save(home))
  act(() => first.result.current.save({ ...home, name: 'STAR FERRY' }))
  first.unmount()
  const again = renderHook(() => useSavedPlaces())
  expect(again.result.current.places).toEqual([{ ...home, name: 'STAR FERRY' }])
  act(() => again.result.current.remove('Home'))
  expect(again.result.current.places).toEqual([])
})
