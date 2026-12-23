import { afterEach, expect, test } from 'vitest'
import { isList, load } from './storage.js'

afterEach(() => localStorage.clear())

test('a list holding null, a number or text is not a list of saved things', () => {
  expect(isList([{ a: 1 }, { b: 2 }])).toBe(true)
  expect(isList([])).toBe(true)
  for (const bad of [[null], [1], ['x'], [{}, null], {}, 'x', null]) expect(isList(bad)).toBe(false)
})

test('load falls back when the stored list has a null in it', () => {
  localStorage.setItem('k', '[null]')
  expect(load('k', [], isList)).toEqual([])
  localStorage.setItem('k', '[{"id":1}]')
  expect(load('k', [], isList)).toEqual([{ id: 1 }])
})
