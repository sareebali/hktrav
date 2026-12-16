import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { targetKey } from '../api/eta.js'
import { useLiveEtas } from './useLiveEtas.js'

const targets = [{ co: 'KMB', stopId: 'S', route: '1A', bound: 'O', serviceType: 1 }]
let fetch
let visibility

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  fetch = vi.fn(async () =>
    Response.json({
      data: [{ route: '1A', dir: 'O', service_type: 1, seq: 1, eta_seq: 1, eta: null }],
    }),
  )
  vi.stubGlobal('fetch', fetch)
})

const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = (state) => {
  visibility = state
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

test('fetches on mount and every 30 seconds', async () => {
  const { result } = renderHook(() => useLiveEtas(targets))
  await advance(0)
  expect(result.current.byKey.get(targetKey(targets[0]))).toHaveLength(1)
  expect(result.current.updatedAt).not.toBeNull()
  await advance(29000)
  expect(fetch).toHaveBeenCalledTimes(1)
  await advance(1000)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('pauses while hidden and refetches on return', async () => {
  renderHook(() => useLiveEtas(targets))
  await advance(0)
  show('hidden')
  await advance(90000)
  expect(fetch).toHaveBeenCalledTimes(1)
  show('visible')
  await advance(0)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('refetches when the connection returns', async () => {
  renderHook(() => useLiveEtas(targets))
  await advance(0)
  act(() => {
    window.dispatchEvent(new Event('online'))
  })
  await advance(0)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('keeps the last times when a refresh fails', async () => {
  const { result } = renderHook(() => useLiveEtas(targets))
  await advance(0)
  fetch.mockRejectedValue(new Error('down'))
  await advance(30000)
  expect(result.current.byKey.get(targetKey(targets[0]))).toHaveLength(1)
  expect(result.current.error).toBeTruthy()
})

test('does nothing without targets', async () => {
  renderHook(() => useLiveEtas([]))
  await advance(60000)
  expect(fetch).not.toHaveBeenCalled()
})

test('flags times older than 90 seconds', async () => {
  const { result } = renderHook(() => useLiveEtas(targets))
  await advance(0)
  expect(result.current.stale).toBe(false)
  fetch.mockRejectedValue(new Error('down'))
  await advance(105000)
  expect(result.current.stale).toBe(true)
})
