import { Link } from 'react-router'
import { targetKey } from '../api/eta.js'
import { useFavourites } from '../hooks/useFavourites.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import RouteCard from './RouteCard.jsx'
import StaleNotice from './StaleNotice.jsx'

const PLACES = [
  ['Central', 22.284, 114.158],
  ['Tsim Sha Tsui', 22.2937, 114.1687],
  ['Mong Kok', 22.3193, 114.1694],
  ['Causeway Bay', 22.2802, 114.1847],
  ['Sha Tin', 22.3822, 114.1876],
  ['Airport', 22.316, 113.9365],
]

export default function LocationOff() {
  const { items } = useFavourites()
  const live = useLiveEtas(items)

  return (
    <>
      {items.length > 0 && (
        <>
          <h2>Saved buses</h2>
          <StaleNotice live={live} />
          <ul className={live.stale ? 'rows is-stale' : 'rows'}>
            {items.map((item) => (
              <li key={item.id}>
                <RouteCard
                  card={item}
                  etas={live.byKey.get(targetKey(item))}
                  unavailable={Boolean(live.error)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>Buses near a busy place</h2>
      <ul className="places">
        {PLACES.map(([name, lat, lng]) => (
          <li key={name}>
            <Link className="button" to={`/?${new URLSearchParams({ lat, lng, name })}`}>
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
