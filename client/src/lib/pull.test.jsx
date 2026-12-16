import { fireEvent, renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { useOnRefresh } from './refresh.js'
import { usePullToRefresh } from './pull.js'

const drag = (from, to) => {
  fireEvent.touchStart(window, { touches: [{ clientY: from }] })
  fireEvent.touchEnd(window, { changedTouches: [{ clientY: to }] })
}

test('refreshes on a long pull from the top only', () => {
  const run = vi.fn()
  renderHook(() => useOnRefresh(run))
  renderHook(() => usePullToRefresh())
  drag(100, 150)
  expect(run).not.toHaveBeenCalled()
  drag(100, 220)
  expect(run).toHaveBeenCalledTimes(1)
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(40)
  drag(100, 260)
  expect(run).toHaveBeenCalledTimes(1)
})
