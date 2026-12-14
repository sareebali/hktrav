import { afterEach, expect, test, vi } from 'vitest'
import { fetchJson } from '../../src/import/http.js'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('retries three times before giving up', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn().mockResolvedValue(new Response('no', { status: 500 }))
  vi.stubGlobal('fetch', fetch)
  const result = expect(fetchJson('http://x.test')).rejects.toThrow('500')
  await vi.advanceTimersByTimeAsync(7000)
  await result
  expect(fetch).toHaveBeenCalledTimes(4)
})

test('returns the body once a retry succeeds', async () => {
  vi.useFakeTimers()
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error('reset'))
    .mockResolvedValue(Response.json({ ok: 1 }))
  vi.stubGlobal('fetch', fetch)
  const result = fetchJson('http://x.test')
  await vi.advanceTimersByTimeAsync(1000)
  expect(await result).toEqual({ ok: 1 })
})
