import { useSyncExternalStore } from 'react'
import { load, save } from './storage.js'

const KEY = 'notices:seen'
const EVENT = 'app:notices-seen'

const read = () => load(KEY, null)
const subscribe = (changed) => {
  window.addEventListener(EVENT, changed)
  return () => window.removeEventListener(EVENT, changed)
}

export const useSeenNotice = () => useSyncExternalStore(subscribe, read)

export function markSeen(id) {
  save(KEY, id)
  window.dispatchEvent(new Event(EVENT))
}
