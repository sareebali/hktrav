import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import ErrorState from '../components/ErrorState.jsx'
import { LazyMap } from '../components/MapPane.jsx'
import StopSheet from '../components/StopSheet.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { t } from '../i18n/index.js'

// How far around the centre to load stops at each zoom; past this the map is too crowded.
function radiusFor(zoom) {
  if (zoom >= 16) return 400
  if (zoom >= 15) return 800
  if (zoom >= 14) return 1500
  return null
}
// Three decimals is about 100 m, so a nudge of the map doesn't reload.
const round = (n) => Number(Number(n).toFixed(3))
const stopKey = (s) => `${s.co}|${s.stopId}`

export default function MapPage() {
  const { search } = useLocation()
  const navigate = useNavigate()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [params] = useSearchParams()
  const chosen = params.get('lat') && params.get('lng')
  const geo = useGeolocation({ enabled: !chosen })
  const here = chosen
    ? { lat: Number(params.get('lat')), lng: Number(params.get('lng')) }
    : geo.coords

  const [view, setView] = useState(null)
  const [centring, setCentring] = useState(0)
  const [picked, setPicked] = useState(null)
  const centre = view ?? (here && { ...here, zoom: 16 })
  const radius = centre && radiusFor(centre.zoom)
  const nearby = useApi(
    radius
      ? `/api/stops/nearby?lat=${round(centre.lat)}&lng=${round(centre.lng)}&radius=${radius}`
      : null,
  )
  // Keep the last stops on the map while the next ones load.
  const [stops, setStops] = useState([])
  if (nearby.data && nearby.data !== stops) setStops(nearby.data)

  // The desktop layout already keeps the map beside the list.
  if (desktop) return <Navigate to={{ pathname: '/', search }} replace />

  // Where you are is drawn by the map itself, so only a chosen point gets a dot here.
  const place = chosen && {
    key: 'place',
    kind: 'end',
    label: params.get('name') || t('map.chosen'),
    lat: here.lat,
    lng: here.lng,
  }
  const dots = [
    ...(place ? [place] : []),
    ...(radius ? stops : []).map((s) => ({
      key: stopKey(s),
      kind: 'stop',
      lat: s.lat,
      lng: s.lng,
      label: s.name,
      focused: picked && stopKey(picked) === stopKey(s),
    })),
  ]
  const locate = () => {
    if (chosen) navigate('/map')
    else geo.refresh()
    setCentring((n) => n + 1)
  }

  return (
    <>
      <h1 className="visually-hidden">
        {chosen ? t('map.titleNear', { name: params.get('name') }) : t('map.title')}
      </h1>
      {geo.error && !chosen && (
        <div className="notice">
          <p>{t('nearby.off')}</p>
          <button type="button" className="button" onClick={geo.refresh}>
            {t('nearby.useMine')}
          </button>
          <Link className="button" to="/search?pick=nearby">
            {t('nearby.searchPlace')}
          </Link>
        </div>
      )}
      {nearby.error && <ErrorState message={t('map.loadFailed')} onRetry={nearby.retry} />}
      <div className="map-explore">
        <LazyMap
          dots={dots}
          focus={here ? [here.lat, here.lng, centring] : undefined}
          onMove={setView}
          onLocate={locate}
          onDotClick={(key) => setPicked(stops.find((s) => stopKey(s) === key) ?? null)}
        />
        {chosen ? (
          <p className="map-hint map-place">
            {t('nearby.near', { name: params.get('name') || t('nearby.thisPoint') })} ·{' '}
            <Link to="/map">{t('nearby.useMine')}</Link>
          </p>
        ) : (
          centre && !radius && <p className="map-hint">{t('map.zoomIn')}</p>
        )}
        {picked && (
          <StopSheet key={stopKey(picked)} stop={picked} onClose={() => setPicked(null)} />
        )}
      </div>
    </>
  )
}
