import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { useApi } from './useApi.js'

test('reports the server error and refetches on retry', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ error: 'nope' }, { status: 500 }))
    .mockResolvedValue(Response.json({ ok: 1 }))
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(() => useApi('/api/x'))
  await waitFor(() => expect(result.current.error?.message).toBe('nope'))
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.data).toEqual({ ok: 1 }))
  expect(result.current.error).toBeNull()
})

test('stays idle without a path', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(() => useApi(null))
  expect(result.current.loading).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
})
