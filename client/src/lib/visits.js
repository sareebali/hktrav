import { load, save } from './storage.js'

const KEY = 'visits:v1'

export const readVisits = () => load(KEY, {}, (v) => typeof v === 'object')

export function recordVisit(key) {
  const visits = readVisits()
  save(KEY, { ...visits, [key]: (visits[key] ?? 0) + 1 })
}
