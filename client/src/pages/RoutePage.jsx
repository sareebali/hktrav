import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { targetKey, variantKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import MapPane, { LazyMap } from '../components/MapPane.jsx'
import RouteMap from '../components/RouteMap.jsx'
import OperatorBadge from '../components/OperatorBadge.jsx'
import ShareButton from '../components/ShareButton.jsx'
import Sheet from '../components/Sheet.jsx'
import Skeleton from '../components/Skeleton.jsx'
import StopTimeline, { stopTarget } from '../components/StopTimeline.jsx'
import Timetable from '../components/Timetable.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import { nearestStop } from '../lib/nearestStop.js'
import { recordVisit } from '../lib/visits.js'
import { t } from '../i18n/index.js'

const link = (v) => `/route/${v.co}/${v.route}/${v.bound}/${v.serviceType}`

function RouteView() {
  const { co, route, bound, serviceType } = useParams()
  const [params] = useSearchParams()
  const asked = Number(params.get('stop'))
  const detail = useApi(`/api/routes/${co}/${route}/${bound}/${serviceType}`)
  const list = useApi(`/api/routes/${co}/${route}`)
  const geo = useGeolocation({ enabled: !asked })
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [tapped, setTapped] = useState(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [timesOpen, setTimesOpen] = useState(false)

  const data = detail.data
  const stops = data?.stops ?? []
  const fromLink = stops.some((s) => s.seq === asked) ? asked : null
  // Wait for the location before choosing, so the open stop doesn't jump.
  const expanded =
    tapped ?? fromLink ?? (geo.loading ? null : (nearestStop(stops, geo.coords) ?? stops[0]?.seq))
  const open = stops.find((s) => s.seq === expanded)
  const variant = data && {
    co: data.co,
    route: data.route,
    bound: data.bound,
    serviceType: data.serviceType,
    destination: data.destination,
    operator: data.operator,
  }
  const target = open && stopTarget(variant, open)
  const live = useLiveEtas(target ? [target] : [])

  const counted = useRef(false)
  const loaded = detail.data && variantKey(detail.data)
  useEffect(() => {
    if (!loaded || counted.current) return
    counted.current = true
    recordVisit(loaded)
  }, [loaded])

  if ([400, 404].includes(detail.error?.status)) return <EmptyState>{t('route.notFound')}</EmptyState>
  if (detail.error) {
    return <ErrorState message={t('route.loadFailed')} onRetry={detail.retry} />
  }
  if (!data) return <Skeleton rows={6} />

  const variants = list.data?.variants ?? []
  const others = variants.filter((v) => v.bound !== data.bound)
  const reverse = others.find((v) => v.serviceType === data.serviceType) ?? others[0]
  const sameWay = variants.filter((v) => v.bound === data.bound)

  const located = stops.filter((s) => s.lat !== null)
  const here = located.find((s) => s.seq === expanded)
  const path = data.shape ?? located.map((s) => [s.lat, s.lng])
  const map = {
    lines: [path],
    dots: located.map((s) => ({
      key: s.seq,
      lat: s.lat,
      lng: s.lng,
      label: s.name,
      focused: s.seq === expanded,
    })),
    focus: here && [here.lat, here.lng],
  }

  return (
    <>
      <h1 className="route-title">
        <span className="route-number">{data.route}</span> {t('route.to', { destination: data.destination })}
      </h1>
      <div className="route-header">
        <div>
          <OperatorBadge operator={data.operator} />
        </div>
        <div className="route-actions">
          {reverse && (
            <Link className="button" to={link(reverse)} replace>
              <span aria-hidden="true">⇄&nbsp;</span>{t('route.reverse', { origin: data.origin })}
            </Link>
          )}
          {!desktop && (
            <button type="button" className="button" onClick={() => setMapOpen(true)}>
              {t('common.map')}
            </button>
          )}
          <button
            type="button"
            className="button"
            aria-expanded={timesOpen}
            onClick={() => setTimesOpen(!timesOpen)}
          >
            {t('route.timetable')}
          </button>
          <ShareButton title={t('route.shareTitle', { route: data.route, destination: data.destination })} />
        </div>
        {sameWay.length > 1 && (
          <nav className="segmented" aria-label={t('route.variants')}>
            {sameWay.map((v) => (
              <Link
                key={v.serviceType}
                to={link(v)}
                replace
                aria-current={v.serviceType === data.serviceType ? 'page' : undefined}
              >
                {v.serviceType === 1 ? t('route.regular') : t('route.special', { n: v.serviceType })}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {timesOpen && (
        <Timetable path={`/api/routes/${co}/${route}/${bound}/${serviceType}/timetable`} />
      )}
      {(desktop || mapOpen) && (
        <RouteMapIn
          View={desktop ? MapPane : LazyMap}
          sheet={!desktop}
          onClose={() => setMapOpen(false)}
          map={map}
          path={path}
          stops={stops}
          stop={open}
          live={live}
          etas={target && live.byKey.get(targetKey(target))}
          fallback={geo.coords}
          onSelect={setTapped}
        />
      )}

      <StopTimeline
        variant={variant}
        stops={stops}
        expanded={expanded}
        onExpand={setTapped}
        live={live}
      />
    </>
  )
}

// On a phone the map opens in a sheet; on a desktop it fills the pane beside the list.
function RouteMapIn({ sheet, onClose, ...props }) {
  if (!sheet) return <RouteMap {...props} />
  return (
    <Sheet label={t('route.map')} onClose={onClose}>
      <RouteMap {...props} />
    </Sheet>
  )
}

// Keyed so that switching direction starts from a clean slate.
export default function RoutePage() {
  const { co, route, bound, serviceType } = useParams()
  return <RouteView key={`${co}|${route}|${bound}|${serviceType}`} />
}
