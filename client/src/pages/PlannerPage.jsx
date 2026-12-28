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
import { useNow } from '../hooks/useNow.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useSavedPlaces } from '../hooks/useSavedPlaces.js'
import { useWalks } from '../hooks/useWalks.js'
import { PaneContext } from '../lib/pane.js'
import { load, save } from '../lib/storage.js'
import { t } from '../i18n/index.js'
const GONE_BY = 60 * 60000
const DAY = 24 * 3600000
const SORT = 'planSort:v1'
const SORTS = [
  ['fastest', 'plan.sortFastest'],
  ['direct', 'plan.sortDirect'],
  ['cheapest', 'plan.sortCheapest'],
]

function readEnd(params, end) {
  const lat = Number(params.get(`${end}Lat`) || NaN)
  const lng = Number(params.get(`${end}Lng`) || NaN)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng, name: params.get(`${end}Name`) || t('map.chosen') }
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
  const from = chosenFrom ?? (geo.coords && { ...geo.coords, name: t('plan.yourLocation') })
  const saved = useSavedPlaces()
  const pane = useContext(PaneContext)

  const now = useNow()
  const [sort, setSort] = useState(() =>
    load(SORT, 'fastest', (v) => SORTS.some(([value]) => value === v)),
  )
  // A shared link can carry a time that has gone by; planning for it would only fail.
  const asked = Number(params.get('at')) || null
  const at = asked && asked > now - GONE_BY ? asked : null
  const round = (n) => Number(n.toFixed(4))
  const path =
    from && to
      ? `/api/plan?fromLat=${round(from.lat)}&fromLng=${round(from.lng)}&toLat=${round(to.lat)}&toLng=${round(to.lng)}${at ? `&at=${at}` : ''}${sort === 'fastest' ? '' : `&sort=${sort}`}`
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
    // 09:00 picked at 14:00 means tomorrow morning, not a time that has gone by.
    while (time && time <= Date.now() - GONE_BY) time += DAY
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
        <h1>{t('plan.title')}</h1>
      </div>
      <div className="planner-ends">
        {field(
          'from',
          t('plan.from'),
          from?.name ?? (geo.loading ? t('plan.finding') : t('plan.chooseStart')),
        )}
        {field('to', t('plan.to'), to?.name ?? t('plan.chooseDestination'))}
        <button
          type="button"
          className="button"
          aria-label={t('plan.swapLabel')}
          disabled={!to && !chosenFrom}
          onClick={() => setEnds(to, chosenFrom ?? from)}
        >
          {t('plan.swap')}
        </button>
      </div>
      <LeaveTime at={at} onChange={setAt} />
      {saved.places.length > 0 && (
        <div className="places" role="group" aria-label={t('plan.savedPlaces')}>
          {saved.places.map((p) => (
            <button key={p.label} type="button" className="button" onClick={() => setEnds(from, p)}>
              {t('plan.toLabel', { label: p.label })}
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
            aria-label={t(savedTo ? 'plan.savedLabel' : 'plan.saveLabel', { name: to.name })}
            onClick={() =>
              savedTo
                ? saved.remove(savedTo.label)
                : saved.save({ label: to.name, name: to.name, lat: to.lat, lng: to.lng })
            }
          >
            {savedTo ? t('common.saved') : t('common.save')}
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
          {plan.error && <ErrorState message={t('plan.loadFailed')} onRetry={plan.retry} />}
          {walkOnly && (
            <p className="notice">
              {t('plan.walkEnough', {
                minutes: walkOnly.minutes,
                metres: Math.round(walkOnly.metres),
              })}
            </p>
          )}
          {journeys && !journeys.length && !walkOnly && (
            <EmptyState>{at ? t('plan.noneAt') : t('plan.noneNow')}</EmptyState>
          )}
          {!walkOnly && (
            <div className="segmented plan-sort" role="group" aria-label={t('plan.sortBy')}>
              {SORTS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sort === value}
                  onClick={() => {
                    save(SORT, value)
                    setSort(value)
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </div>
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
                          {t('plan.next', { route: journey.legs[0].route })}{' '}
                          <Countdown eta={etas[0]} small />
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
