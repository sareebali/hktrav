import { act, renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { useRecentSearches } from './useRecentSearches.js'

test('keeps the last 8, newest first, without duplicates', () => {
  const { result, unmount } = renderHook(() => useRecentSearches())
  for (let i = 0; i < 10; i++) act(() => result.current.add({ key: `${i}` }))
  act(() => result.current.add({ key: '5' }))
  expect(result.current.items.map((i) => i.key)).toEqual(['5', '9', '8', '7', '6', '4', '3', '2'])
  unmount()
  const again = renderHook(() => useRecentSearches())
  expect(again.result.current.items).toHaveLength(8)
  act(() => again.result.current.clear())
  expect(again.result.current.items).toEqual([])
})

test('ignores corrupt storage', () => {
  localStorage.setItem('recent:v1', '{bad')
  expect(renderHook(() => useRecentSearches()).result.current.items).toEqual([])
})
