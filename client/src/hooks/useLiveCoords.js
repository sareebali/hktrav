import { useSyncExternalStore } from 'react'
import { read, subscribe } from '../lib/liveLocation.js'

// Only a new position re-renders; the compass turning does not.
export const useLiveCoords = () => useSyncExternalStore(subscribe, () => read().coords)
