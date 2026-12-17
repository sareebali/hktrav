import { useSyncExternalStore } from 'react'
import { load, save } from './storage.js'

const KEY = 'notices:seenAt'
const EVENT = 'app:notices-seen'

const read = () => load(KEY, null)
const subscribe = (changed) => {
  window.addEventListener(EVENT, changed)
  return () => window.removeEventListener(EVENT, changed)
}

export const useSeenNotice = () => useSyncExternalStore(subscribe, read)

// A time rather than an id, so a bell holding an older list still counts as read.
export function markSeen(time) {
  save(KEY, Date.parse(time))
  window.dispatchEvent(new Event(EVENT))
}
