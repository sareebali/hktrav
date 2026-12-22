import { Link } from 'react-router'
import { targetKey } from '../api/eta.js'
import { useFavourites } from '../hooks/useFavourites.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import RouteCard from './RouteCard.jsx'
import StaleNotice from './StaleNotice.jsx'
import { t } from '../i18n/index.js'
import { useLocalNames } from '../hooks/useLocalNames.js'

const PLACES = [
  ['place.central', 22.284, 114.158],
  ['place.tsimShaTsui', 22.2937, 114.1687],
  ['place.mongKok', 22.3193, 114.1694],
  ['place.causewayBay', 22.2802, 114.1847],
  ['place.shaTin', 22.3822, 114.1876],
  ['place.airport', 22.316, 113.9365],
]

export default function LocationOff() {
  const { items } = useFavourites()
  const named = useLocalNames(items)
  const live = useLiveEtas(items)

  return (
    <>
      {items.length > 0 && (
        <>
          <h2>{t('nearby.savedBuses')}</h2>
          <StaleNotice live={live} />
          <ul className={live.stale ? 'rows is-stale' : 'rows'}>
            {items.map((item, i) => (
              <li key={item.id}>
                <RouteCard
                  card={named[i]}
                  etas={live.byKey.get(targetKey(item))}
                  unavailable={Boolean(live.error)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>{t('nearby.busyPlaces')}</h2>
      <ul className="places">
        {PLACES.map(([key, lat, lng]) => (
          <li key={key}>
            <Link className="button" to={`/?${new URLSearchParams({ lat, lng, name: t(key) })}`}>
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
