import { afterEach, expect, test } from 'vitest'
import en from './en.js'
import { detect, getLang, locale, setLang, t, translate } from './index.js'
import sc from './sc.js'
import tc from './tc.js'

afterEach(() => setLang('en'))

test('every language has the same keys', () => {
  const keys = (d) => Object.keys(d).sort()
  expect(keys(tc)).toEqual(keys(en))
  expect(keys(sc)).toEqual(keys(en))
})

test('every language keeps the same placeholders', () => {
  const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
  for (const [name, dictionary] of [
    ['tc', tc],
    ['sc', sc],
  ]) {
    for (const key of Object.keys(en)) {
      expect(holes(dictionary[key]), `${name} ${key}`).toEqual(holes(en[key]))
    }
  }
})

test('follows the phone: Hong Kong, Macau and Taiwan get traditional, other Chinese simplified', () => {
  expect(detect(['zh-HK', 'en'])).toBe('tc')
  expect(detect(['zh-TW'])).toBe('tc')
  expect(detect(['zh-Hant-HK'])).toBe('tc')
  expect(detect(['zh-CN'])).toBe('sc')
  expect(detect(['zh-Hans'])).toBe('sc')
  expect(detect(['zh'])).toBe('sc')
  expect(detect(['fr-FR', 'en-GB'])).toBe('en')
  expect(detect(['fr-FR', 'zh-HK'])).toBe('tc')
  expect(detect([])).toBe('en')
})

test('fills placeholders, picks the singular form and falls back to English', () => {
  expect(translate('en', 'eta.min', { n: 3 })).toBe('3 min')
  expect(translate('tc', 'eta.min', { n: 3 })).toBe('3 分鐘')
  expect(translate('en', 'stop.moreRoutes', { n: 1 })).toBe('and 1 more route')
  expect(translate('en', 'stop.moreRoutes', { n: 4 })).toBe('and 4 more routes')
  expect(translate('tc', 'no.such.key')).toBe('no.such.key')
  expect(translate('en', 'search.noMatch', {})).toContain('{q}')
})

test('remembers the choice and marks the page language', () => {
  setLang('tc')
  expect(getLang()).toBe('tc')
  expect(t('nav.nearby')).toBe('附近')
  expect(document.documentElement.lang).toBe('zh-HK')
  expect(localStorage.getItem('lang:v1')).toBe('tc')
  expect(locale()).toBe('zh-HK')
  setLang('sc')
  expect(document.documentElement.lang).toBe('zh-CN')
  setLang('nonsense')
  expect(getLang()).toBe('sc')
})
