import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useNow } from './useNow.js'

afterEach(() => vi.useRealTimers())

test('clocks started at different moments tick together, so times on one screen agree', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-27T10:00:03Z'))
  const first = renderHook(() => useNow(15000))
  act(() => vi.advanceTimersByTime(5000))
  const second = renderHook(() => useNow(15000))
  // Both move on at 10:00:15, not 15 s after each one started.
  act(() => vi.advanceTimersByTime(7000))
  expect(first.result.current).toBe(Date.parse('2026-12-27T10:00:15Z'))
  expect(second.result.current).toBe(first.result.current)
  act(() => vi.advanceTimersByTime(15000))
  expect(second.result.current).toBe(Date.parse('2026-12-27T10:00:30Z'))
  expect(first.result.current).toBe(second.result.current)
})
