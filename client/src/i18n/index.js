import { useSyncExternalStore } from 'react'
import en from './en.js'
import { KIND_NAMES } from './kinds.js'
import sc from './sc.js'
import tc from './tc.js'

const DICTIONARIES = { en, tc, sc }
const KEY = 'lang:v1'

export const LANGUAGES = [
  { code: 'en', name: 'English', html: 'en', locale: 'en-GB' },
  { code: 'tc', name: '繁體中文', html: 'zh-HK', locale: 'zh-HK' },
  { code: 'sc', name: '简体中文', html: 'zh-CN', locale: 'zh-CN' },
]
const find = (code) => LANGUAGES.find((l) => l.code === code)

// Traditional characters for Hong Kong, Macau and Taiwan, simplified for the rest of Chinese.
export function detect(languages) {
  for (const tag of languages) {
    const t = tag.toLowerCase()
    if (/^zh-(hk|mo|tw|hant)/.test(t)) return 'tc'
    if (t.startsWith('zh')) return 'sc'
    if (t.startsWith('en')) return 'en'
  }
  return 'en'
}

function initial() {
  try {
    const saved = localStorage.getItem(KEY)
    if (find(saved)) return saved
  } catch {
    // Storage blocked: follow the phone.
  }
  return detect(globalThis.navigator?.languages ?? [])
}

let current = initial()
const listeners = new Set()
const show = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = find(current).html
}
show()

export const getLang = () => current
export const locale = () => find(current).locale

export function setLang(code) {
  if (!find(code) || code === current) return
  current = code
  try {
    localStorage.setItem(KEY, code)
  } catch {
    // The choice applies until the page closes.
  }
  show()
  for (const listener of listeners) listener()
}

export function translate(lang, key, vars = {}) {
  const dictionary = DICTIONARIES[lang]
  const form = vars.n === 1 && dictionary[`${key}.one`] ? `${key}.one` : key
  const text = dictionary[form] ?? en[form] ?? en[key] ?? key
  return text.replace(/\{(\w+)\}/g, (hole, name) => (name in vars ? vars[name] : hole))
}

export const t = (key, vars) => translate(current, key, vars)

// The name of a kind of place in the chosen language, or nothing where English is all there is.
export const kindName = (kind) => KIND_NAMES[current]?.[kind]

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useLang = () => useSyncExternalStore(subscribe, getLang)
