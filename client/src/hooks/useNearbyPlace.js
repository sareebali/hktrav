import { useSearchParams } from 'react-router'
import { useApi } from './useApi.js'
import { useGeolocation } from './useGeolocation.js'

// The place the nearby list and the map are about: a chosen point, else where the phone is.
export function useNearbyPlace() {
  const [params] = useSearchParams()
  const chosen = Boolean(params.get('lat') && params.get('lng'))
  const geo = useGeolocation({ enabled: !chosen })
  const coords = chosen ? { lat: params.get('lat'), lng: params.get('lng') } : geo.coords
  // Four decimals is about 10 m, so GPS jitter doesn't refetch.
  const round = (n) => Number(Number(n).toFixed(4))
  const path = coords && `/api/stops/nearby?lat=${round(coords.lat)}&lng=${round(coords.lng)}`
  const nearby = useApi(path)
  return { chosen, name: params.get('name'), coords, geo, nearby }
}
