import { Link, Navigate, useLocation } from 'react-router'
import { LazyMap } from '../components/MapPane.jsx'
import ErrorState from '../components/ErrorState.jsx'
import Skeleton from '../components/Skeleton.jsx'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { useNearbyPlace } from '../hooks/useNearbyPlace.js'
import { nearbyDots } from '../lib/nearby.js'

export default function MapPage() {
  const { search } = useLocation()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const { chosen, name, coords, geo, nearby } = useNearbyPlace()

  // The desktop layout already keeps the map beside the list.
  if (desktop) return <Navigate to={{ pathname: '/', search }} replace />

  return (
    <>
      <div className="toolbar">
        <h1>{chosen ? `Map near ${name || 'this point'}` : 'Map near you'}</h1>
        {chosen && (
          <Link className="button" to="/map">
            Use my location
          </Link>
        )}
      </div>
      {geo.error && !chosen && (
        <div className="notice">
          <p>We can&rsquo;t see your location. Turn it on, or look up where you are.</p>
          <button type="button" className="button" onClick={geo.refresh}>
            Use my location
          </button>
          <Link className="button" to="/search?pick=nearby">
            Search a place or stop
          </Link>
        </div>
      )}
      {nearby.error && <ErrorState message="Couldn’t load nearby stops." onRetry={nearby.retry} />}
      {!nearby.data && !nearby.error && !geo.error && <Skeleton />}
      {nearby.data && (
        <div className="map-full">
          <LazyMap dots={nearbyDots(coords, nearby.data)} />
        </div>
      )}
    </>
  )
}
