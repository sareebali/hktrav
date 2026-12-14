import { expect, test } from 'vitest'
import { targetKey } from '../api/eta.js'
import { dropRepeats, groupByRoute, sortCards } from './nearby.js'

const route = (name, seq = 1) => ({
  co: 'KMB',
  route: name,
  bound: 'O',
  serviceType: 1,
  destination: 'X',
  operator: 'KMB',
  seq,
})
const stop = (stopId, distance, routes) => ({ co: 'KMB', stopId, name: stopId, distance, routes })

test('keeps one card per variant, at its nearest stop', () => {
  const cards = groupByRoute([
    stop('near', 50, [route('1', 4)]),
    stop('far', 300, [route('1', 5), route('2')]),
  ])
  expect(cards.map((c) => [c.route, c.stopId, c.seq, c.stop.distance])).toEqual([
    ['1', 'near', 4, 50],
    ['2', 'far', 1, 300],
  ])
})

test('sorts by next bus or by distance', () => {
  const cards = groupByRoute([
    stop('a', 10, [route('seven')]),
    stop('b', 20, [route('none')]),
    stop('c', 30, [route('two')]),
  ])
  const at = (m) => [{ eta: new Date(Date.now() + m * 60000).toISOString() }]
  const etas = new Map([
    [targetKey(cards[0]), at(7)],
    [targetKey(cards[1]), [{ eta: null, remark: '' }]],
    [targetKey(cards[2]), at(2)],
  ])
  expect(sortCards(cards, etas, 'soonest').map((c) => c.route)).toEqual(['two', 'seven', 'none'])
  expect(sortCards(cards, etas, 'nearest').map((c) => c.route)).toEqual(['seven', 'none', 'two'])
})

test('drops special departures that only repeat another card', () => {
  const special = (serviceType) => ({ ...route('98D'), serviceType })
  const cards = groupByRoute([stop('a', 10, [special(1), special(2), special(3), special(4)])])
  const at = (m) => [{ eta: `2026-12-15T00:0${m}:00+08:00` }]
  const etas = new Map([
    [targetKey(cards[0]), at(2)],
    [targetKey(cards[1]), at(2)],
    [targetKey(cards[2]), at(5)],
    [targetKey(cards[3]), []],
  ])
  expect(dropRepeats(cards, etas).map((c) => c.serviceType)).toEqual([1, 3])
  expect(dropRepeats(cards, new Map())).toHaveLength(4)
})
