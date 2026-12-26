import { act, renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { useFavourites } from './useFavourites.js'

const item = (id) => ({ id, route: id, operator: 'KMB' })
const ids = (hook) => hook.result.current.items.map((i) => i.id)

test('persists across remounts without duplicates', () => {
  const first = renderHook(() => useFavourites())
  act(() => first.result.current.add(item('a')))
  act(() => first.result.current.add(item('a')))
  first.unmount()
  const again = renderHook(() => useFavourites())
  expect(ids(again)).toEqual(['a'])
  expect(again.result.current.has('a')).toBe(true)
  act(() => again.result.current.remove('a'))
  expect(ids(again)).toEqual([])
})

test('reorders within bounds', () => {
  const hook = renderHook(() => useFavourites())
  for (const id of ['a', 'b', 'c']) act(() => hook.result.current.add(item(id)))
  act(() => hook.result.current.move('c', -1))
  expect(ids(hook)).toEqual(['a', 'c', 'b'])
  act(() => hook.result.current.move('a', -1))
  expect(ids(hook)).toEqual(['a', 'c', 'b'])
})

test('follows changes made in another tab', () => {
  const hook = renderHook(() => useFavourites())
  localStorage.setItem('favourites:v1', JSON.stringify([item('z')]))
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'favourites:v1' }))
  })
  expect(ids(hook)).toEqual(['z'])
})

test('survives corrupt or blocked storage', () => {
  localStorage.setItem('favourites:v1', '{bad')
  const hook = renderHook(() => useFavourites())
  expect(ids(hook)).toEqual([])
  localStorage.setItem('favourites:v1', '"text"')
  expect(ids(renderHook(() => useFavourites()))).toEqual([])
  const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  act(() => hook.result.current.add(item('a')))
  expect(ids(hook)).toEqual(['a'])
  blocked.mockRestore()
})

test('skips saved entries that are not a bus', () => {
  localStorage.setItem('favourites:v1', JSON.stringify([{}, { id: 7 }, { id: 'x' }, item('a')]))
  expect(ids(renderHook(() => useFavourites()))).toEqual(['a'])
})

test('reads buses saved before ids carried the stop position', () => {
  const old = { id: 'KMB|1A|O|1|S2', stopId: 'S2', seq: 2, operator: 'KMB' }
  localStorage.setItem('favourites:v1', JSON.stringify([old, { ...old, id: 'KMB|1A|O|1|S2|2' }]))
  const { result } = renderHook(() => useFavourites())
  expect(result.current.items.map((i) => i.id)).toEqual(['KMB|1A|O|1|S2|2'])
  expect(result.current.has('KMB|1A|O|1|S2|2')).toBe(true)
})
