import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import RemoveButton from '../components/RemoveButton.jsx'
import Spinner from '../components/Spinner.jsx'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { describe, usePlaceSearch } from '../hooks/usePlaceSearch.js'
import { useSavedPlaces } from '../hooks/useSavedPlaces.js'
import { load, save } from '../lib/storage.js'

const RECENT = 'recentPlaces:v1'
const KEEP = 5

const ICONS = {
  here: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  saved: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  recent: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  address: <path d="M5 21V5h9v16M14 9h5v12M8 9h3M8 13h3M8 17h3" />,
  place: (
    <>
      <path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
}

function Row({ icon, title, detail, onClick, onRemove }) {
  return (
    <li className={onRemove ? 'removable' : undefined}>
      <button type="button" className="pick-row" onClick={onClick}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="pick-icon">
          {ICONS[icon]}
        </svg>
        <span>
          <span className="row-title">{title}</span>
          {detail && <span className="row-detail">{detail}</span>}
        </span>
      </button>
      {onRemove && <RemoveButton label={`Remove ${title} from recent`} onClick={onRemove} />}
    </li>
  )
}

export default function PlacePickerPage() {
  const { end } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const saved = useSavedPlaces()
  const [recent, setRecent] = useState(() => load(RECENT, [], Array.isArray))
  const keepRecent = (next) => {
    save(RECENT, next)
    setRecent(next)
  }
  const [text, setText] = useState('')
  const q = text.trim()
  // The destination is looked for near the start, or near you when you are the start.
  const chosenStart = params.get('fromLat') && {
    lat: params.get('fromLat'),
    lng: params.get('fromLng'),
  }
  const geo = useGeolocation({ enabled: end === 'to' && !chosenStart })
  const near = end === 'to' ? chosenStart || geo.coords : null
  const { places, waiting, failed } = usePlaceSearch(text, near)

  const back = (place) => {
    const next = new URLSearchParams(params)
    for (const key of ['Lat', 'Lng', 'Name']) next.delete(`${end}${key}`)
    if (place) {
      next.set(`${end}Lat`, place.lat)
      next.set(`${end}Lng`, place.lng)
      next.set(`${end}Name`, place.name)
    }
    navigate(`/plan?${next}`, { replace: true })
  }
  const pick = (place) => {
    const others = recent.filter((p) => p.name !== place.name || p.lat !== place.lat)
    save(RECENT, [place, ...others].slice(0, KEEP))
    back(place)
  }

  const label = end === 'from' ? 'Choose a start' : 'Where to?'
  return (
    <>
      <div className="search-field">
        <label className="visually-hidden" htmlFor="place">
          {label}
        </label>
        <input
          id="place"
          className="search-input"
          role="combobox"
          aria-expanded={places.length > 0}
          aria-controls="place-results"
          inputMode="search"
          autoComplete="off"
          autoFocus
          placeholder={
            end === 'from' ? 'Start from a place or address' : 'Search a place or address'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && navigate(-1)}
        />
      </div>

      <div id="place-results">
        {!q && (
          <>
            <ul className="rows">
              {end === 'from' && (
                <Row
                  icon="here"
                  title="Your location"
                  detail="Where you are now"
                  onClick={() => back(null)}
                />
              )}
              {saved.places.map((p) => (
                <Row
                  key={p.label}
                  icon="saved"
                  title={p.label}
                  detail={p.name}
                  onClick={() => back(p)}
                />
              ))}
            </ul>
            {recent.length > 0 && (
              <section>
                <div className="section-head">
                  <h2>Recent</h2>
                  <button
                    type="button"
                    className="text-button"
                    aria-label="Clear recent places"
                    onClick={() => keepRecent([])}
                  >
                    Clear
                  </button>
                </div>
                <ul className="rows">
                  {recent.map((p) => (
                    <Row
                      key={`${p.name}|${p.lat}|${p.lng}`}
                      icon="recent"
                      title={p.name}
                      detail={p.address}
                      onClick={() => pick(p)}
                      onRemove={() => keepRecent(recent.filter((r) => r !== p))}
                    />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        {q.length === 1 && <p className="notice">Keep typing to see places.</p>}
        {waiting && !places.length && (
          <p className="notice">
            <Spinner />
          </p>
        )}
        {failed && !places.length && (
          <p className="notice">Couldn’t look up places. Check your connection and try again.</p>
        )}
        {q.length >= 2 && !waiting && !failed && places.length === 0 && (
          <p className="notice">No places match “{q}”. Try a building, street or landmark.</p>
        )}
        {places.length > 0 && (
          <>
            <ul className="rows">
              {places.map((p) => (
                <Row
                  key={`${p.name}|${p.lat}|${p.lng}`}
                  icon={p.kind === 'address' ? 'address' : 'place'}
                  title={p.name}
                  detail={p.address || describe(p.kind)}
                  onClick={() => pick(p)}
                />
              ))}
            </ul>
            <p className="credit">Places from Overture Maps and OpenStreetMap</p>
          </>
        )}
      </div>
    </>
  )
}
