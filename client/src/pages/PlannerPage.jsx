import { useContext, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { targetKey } from '../api/eta.js'
import { Countdown } from '../components/Countdown.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import JourneyCard from '../components/JourneyCard.jsx'
import LeaveTime from '../components/LeaveTime.jsx'
import MapPane, { LazyMap } from '../components/MapPane.jsx'
import Skeleton from '../components/Skeleton.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useSavedPlaces } from '../hooks/useSavedPlaces.js'
import { useWalks } from '../hooks/useWalks.js'
import { PaneContext } from '../lib/pane.js'
function readEnd(params, end) {
  const lat = Number(params.get(`${end}Lat`) || NaN)
  const lng = Number(params.get(`${end}Lng`) || NaN)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng, name: params.get(`${end}Name`) || 'Chosen point' }
}

const firstBus = ({ legs: [leg] }) => ({
  ...leg,
  stopId: leg.board.stopId,
  seq: leg.board.seq,
  partnerStopId: leg.board.partnerStopId,
  partnerBound: leg.board.partnerBound,
})

export default function PlannerPage() {
  const [params, setParams] = useSearchParams()
  const chosenFrom = readEnd(params, 'from')
  const to = readEnd(params, 'to')
  const geo = useGeolocation({ enabled: !chosenFrom })
  const from = chosenFrom ?? (geo.coords && { ...geo.coords, name: 'Your location' })
  const saved = useSavedPlaces()
  const pane = useContext(PaneContext)

  const at = Number(params.get('at')) || null
  const round = (n) => Number(n.toFixed(4))
  const path =
    from && to
      ? `/api/plan?fromLat=${round(from.lat)}&fromLng=${round(from.lng)}&toLat=${round(to.lat)}&toLng=${round(to.lng)}${at ? `&at=${at}` : ''}`
      : null
  const plan = useApi(path)
  const journeys = plan.data?.journeys
  const walkOnly = plan.data?.walkOnly
  // A new trip starts again from its fastest journey.
  const [chosen, setChosen] = useState({ path: null, index: 0 })
  const selected = chosen.path === path ? chosen.index : 0
  // Live times only say when buses come now, not at a chosen time.
  const live = useLiveEtas(at ? [] : (journeys ?? []).map(firstBus))

  const setEnds = (start, end) => {
    const next = new URLSearchParams()
    for (const [key, point] of [
      ['from', start],
      ['to', end],
    ]) {
      if (!point) continue
      next.set(`${key}Lat`, point.lat)
      next.set(`${key}Lng`, point.lng)
      next.set(`${key}Name`, point.name)
    }
    if (at) next.set('at', at)
    setParams(next, { replace: true })
  }
  const setAt = (time) => {
    const next = new URLSearchParams(params)
    if (time) next.set('at', time)
    else next.delete('at')
    setParams(next, { replace: true })
  }

  const pickLink = (end) => `/plan/pick/${end}?${params}`

  const field = (end, label, value) => (
    <Link className="place-field" to={pickLink(end)}>
      <span className="row-detail">{label}</span> <span className="row-title">{value}</span>
    </Link>
  )

  const shown = journeys?.[selected]
  const walkSteps = shown?.steps.filter((s) => s.type === 'walk') ?? []
  const streets = useWalks(walkSteps)
  const stop = (s, key) => ({ key, lat: s.lat, lng: s.lng, label: s.name })
  const map = {
    lines: shown?.legs.map((leg) => leg.path) ?? [],
    // A street path starts where the footpaths do, so it is joined to the exact points.
    walks: walkSteps.map((s, i) =>
      streets[i] ? [s.path[0], ...streets[i], s.path.at(-1)] : s.path,
    ),
    credit: streets.some(Boolean) ? 'landsd' : undefined,
    dots: [
      ...(shown?.legs.flatMap((l, i) => [stop(l.board, `b${i}`), stop(l.alight, `a${i}`)]) ?? []),
      ...[
        [from, 'start'],
        [to, 'end'],
      ].flatMap(([p, kind]) =>
        p ? [{ key: kind, kind, lat: p.lat, lng: p.lng, label: p.name }] : [],
      ),
    ],
  }
  const savedTo = to && saved.places.find((p) => p.lat === to.lat && p.lng === to.lng)

  return (
    <>
      <MapPane {...map} />
      <div className="toolbar">
        <h1>Plan a trip</h1>
      </div>
      <div className="planner-ends">
        {field('from', 'From', from?.name ?? (geo.loading ? 'Finding you…' : 'Choose a start'))}
        {field('to', 'To', to?.name ?? 'Choose a destination')}
        <button
          type="button"
          className="button"
          aria-label="Swap from and to"
          disabled={!from && !to}
          onClick={() => setEnds(to, from)}
        >
          Swap
        </button>
      </div>
      <LeaveTime at={at} onChange={setAt} />
      {saved.places.length > 0 && (
        <div className="places" role="group" aria-label="Saved places">
          {saved.places.map((p) => (
            <button key={p.label} type="button" className="button" onClick={() => setEnds(from, p)}>
              To {p.label}
            </button>
          ))}
        </div>
      )}
      {to && (
        <div className="places">
          <button
            type="button"
            className="button"
            aria-pressed={Boolean(savedTo)}
            aria-label={`${savedTo ? 'Saved' : 'Save'} ${to.name}`}
            onClick={() =>
              savedTo
                ? saved.remove(savedTo.label)
                : saved.save({ label: to.name, name: to.name, lat: to.lat, lng: to.lng })
            }
          >
            {savedTo ? 'Saved' : 'Save'}
          </button>
        </div>
      )}
      {!pane && to && (
        <div className="planner-map">
          <LazyMap {...map} />
        </div>
      )}
      {path && (
        <>
          {plan.loading && <Skeleton />}
          {plan.error && <ErrorState message="Couldn’t plan this trip." onRetry={plan.retry} />}
          {walkOnly && (
            <p className="notice">
              You’re close enough to walk: about {walkOnly.minutes} min (
              {Math.round(walkOnly.metres)} m).
            </p>
          )}
          {journeys && !journeys.length && !walkOnly && (
            <EmptyState>
              {at
                ? 'No buses that run at that time make this trip within walking distance. Try another time, or a nearby landmark.'
                : 'No buses running now make this trip within walking distance. Try again later, or a nearby landmark.'}
            </EmptyState>
          )}
          <StaleNotice live={live} />
          <ul className={live.stale ? 'rows is-stale' : 'rows'}>
            {journeys?.map((journey, i) => {
              const etas = live.byKey.get(targetKey(firstBus(journey)))
              return (
                <li key={journey.legs.map((l) => `${l.co}${l.route}${l.bound}`).join()}>
                  <JourneyCard
                    journey={journey}
                    destination={to?.name}
                    selected={selected === i}
                    onSelect={() => setChosen({ path, index: i })}
                  >
                    {etas &&
                      (etas[0]?.eta ? (
                        <span className="journey-next">
                          Next {journey.legs[0].route} <Countdown eta={etas[0]} small />
                        </span>
                      ) : (
                        <span className="journey-next journey-next-none">
                          {journey.legs[0].route}: <Countdown eta={etas[0]} small />
                        </span>
                      ))}
                  </JourneyCard>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
