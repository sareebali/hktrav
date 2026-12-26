import 'maplibre-gl/dist/maplibre-gl.css'
import { Map as MapLibre, Marker, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  accuracyRadius,
  fitPoints,
  labelField,
  layers,
  styleUrl,
  toFeatures,
} from '../lib/mapLayers.js'
import * as live from '../lib/liveLocation.js'
import { metres } from '../lib/nearestStop.js'
import { getLang, t } from '../i18n/index.js'

const HONG_KONG = [114.1694, 22.3193]
const TAP = 44
const CREDIT_SHOWN = 5000
const GLIDE = 1000
const CLOSE = 16
const JUMP = 1000
// Room around framed points for the controls on the right, and a card along the bottom with
// a bus and its label just above it.
const FRAME_PADDING = { top: 56, right: 72, bottom: 250, left: 48 }
// Bundlers move the library away from the worker file it expects beside it.
setWorkerUrl(workerUrl)

const media = (query) => window.matchMedia?.(query)
const reducedMotion = () => Boolean(media('(prefers-reduced-motion: reduce)')?.matches)

function readTheme() {
  const chosen = document.documentElement.dataset.theme
  if (chosen) return chosen
  return media('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
}

// Follows both the theme button and the system setting.
function subscribeTheme(change) {
  const observer = new MutationObserver(change)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const dark = media('(prefers-color-scheme: dark)')
  dark?.addEventListener('change', change)
  return () => {
    observer.disconnect()
    dark?.removeEventListener('change', change)
  }
}

const point = (at) => ({
  type: 'FeatureCollection',
  features: at
    ? [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [at.lng, at.lat] },
        },
      ]
    : [],
})

// Moves a marker on from where it was over a second, or jumps when motion is reduced or the
// gap is too big to be travel. Returns a way to stop it.
function slide(from, to, apply) {
  if (!from || reducedMotion() || metres(from, to) > JUMP) {
    apply(to)
    return () => {}
  }
  let frame
  const began = performance.now()
  const step = (now) => {
    const k = Math.min(1, (now - began) / GLIDE)
    apply({
      ...to,
      lat: from.lat + (to.lat - from.lat) * k,
      lng: from.lng + (to.lng - from.lng) * k,
    })
    if (k < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
  return () => cancelAnimationFrame(frame)
}

function busElement() {
  const element = document.createElement('div')
  element.className = 'bus'
  element.innerHTML =
    '<span class="bus-heading"></span><span class="bus-body"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 11h14M8 21v-3M16 21v-3"/><circle cx="8.5" cy="14.5" r="1"/><circle cx="15.5" cy="14.5" r="1"/></svg></span><span class="bus-label"></span>'
  return element
}

function bounds(points) {
  const lngs = points.map((p) => p[0])
  const lats = points.map((p) => p[1])
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ]
}

export default function MapView({
  credit,
  lines = [],
  walks = [],
  dots = [],
  buses = [],
  frame,
  focus,
  onDotClick,
  onMove,
  onLocate,
  children,
}) {
  const mapRef = useRef(null)
  const meRef = useRef(null)
  const following = useRef(false)
  const [follow, setFollow] = useState(false)
  const [off, setOff] = useState(false)
  const [broken, setBroken] = useState(false)
  const theme = useSyncExternalStore(subscribeTheme, readTheme)
  const features = toFeatures({ lines, walks, dots })
  const latest = useRef({})
  useLayoutEffect(() => {
    latest.current = { features, theme, onDotClick, onMove }
  })

  // Made with its element, so a browser that cannot draw it is known before anything else runs.
  const attach = useCallback((box) => {
    if (!box) return
    let map
    try {
      map = new MapLibre({
        container: box,
        style: styleUrl(readTheme()),
        center: HONG_KONG,
        zoom: 11,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: { compact: true },
      })
    } catch {
      setBroken(true)
      return
    }
    map.touchZoomRotate?.disableRotation()
    mapRef.current = map

    // MapLibre only folds the credits once the map is dragged; OpenStreetMap asks that they are
    // seen when the map first appears, so they stay open a few seconds before folding to a button.
    let fold
    map.on('load', () => {
      fold = setTimeout(() => {
        box.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      }, CREDIT_SHOWN)
    })

    // A new style wipes what was drawn, so everything is added again after each one.
    map.on('style.load', () => {
      for (const layer of map.getStyle().layers) {
        // Road shields show numbers, not names, and keep them.
        const field = JSON.stringify(layer.layout?.['text-field'] ?? '')
        if (field.includes('name'))
          map.setLayoutProperty(layer.id, 'text-field', labelField(getLang()))
      }
      const { features, theme } = latest.current
      for (const [id, data] of Object.entries(features))
        map.addSource(id, { type: 'geojson', data })
      map.addSource('me', { type: 'geojson', data: point(meRef.current?.shown) })
      for (const layer of layers(theme)) map.addLayer(layer)
      meRef.current?.draw()
    })
    map.on('dragstart', () => {
      following.current = false
      setFollow(false)
    })
    // Dots are small, so a tap anywhere within a finger's width picks the nearest one.
    map.on('click', ({ point, lngLat }) => {
      const reach = TAP / 2
      const near = map.queryRenderedFeatures(
        [
          [point.x - reach, point.y - reach],
          [point.x + reach, point.y + reach],
        ],
        { layers: ['dots'] },
      )
      if (!near.length) return
      const away = (f) => {
        const at = map.project(f.geometry.coordinates)
        return Math.hypot(at.x - point.x, at.y - point.y)
      }
      const { key, label } = near.reduce((a, b) => (away(b) < away(a) ? b : a)).properties
      if (latest.current.onDotClick) latest.current.onDotClick(key)
      else if (label) new Popup({ closeButton: false }).setLngLat(lngLat).setText(label).addTo(map)
    })
    map.on('mouseenter', 'dots', () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', 'dots', () => (map.getCanvas().style.cursor = ''))
    map.on('moveend', () => {
      const { lat, lng } = map.getCenter()
      latest.current.onMove?.({ lat, lng, zoom: map.getZoom() })
    })

    // The pane and the sheet change size after the map is made.
    const resize = typeof ResizeObserver === 'function' && new ResizeObserver(() => map.resize())
    if (resize) resize.observe(box)
    return () => {
      clearTimeout(fold)
      if (resize) resize.disconnect()
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Your live position: a dot that glides between fixes, with a beam the way the phone faces.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const element = document.createElement('div')
    element.className = 'me'
    element.innerHTML = '<div class="me-beam"></div><div class="me-dot"></div>'
    const beam = element.firstChild
    const marker = new Marker({ element })
    let stopSliding = () => {}
    let turned = 0
    let last = null
    const me = { shown: null }
    meRef.current = me

    me.draw = () => {
      const at = me.shown
      if (!at) return
      marker.setLngLat([at.lng, at.lat])
      if (!marker.added) marker.addTo(map)
      marker.added = true
      map.getSource('me')?.setData(point(at))
      if (map.getLayer('me-accuracy'))
        map.setPaintProperty(
          'me-accuracy',
          'circle-radius',
          accuracyRadius(at.lat, at.accuracy ?? 0),
        )
    }
    const glide = (to) => {
      stopSliding()
      stopSliding = slide(me.shown, to, (at) => {
        me.shown = at
        me.draw()
      })
    }
    const face = (heading) => {
      element.classList.toggle('me-facing', heading != null)
      if (heading == null) return
      // Turn the short way, so 350° to 10° doesn't spin the long way round.
      turned += ((((heading - turned) % 360) + 540) % 360) - 180
      beam.style.transform = `rotate(${turned}deg)`
    }
    const update = ({ coords, heading, error }) => {
      setOff(Boolean(error))
      if (error) {
        marker.remove()
        marker.added = false
        me.shown = null
        last = null
      }
      face(heading)
      if (!coords || coords === last) return
      last = coords
      glide(coords)
      if (!following.current) return
      const view = { center: [coords.lng, coords.lat] }
      if (me.zoomIn) view.zoom = Math.max(map.getZoom(), CLOSE)
      me.zoomIn = false
      if (reducedMotion()) map.jumpTo(view)
      else map.easeTo({ ...view, duration: GLIDE })
    }
    update(live.read())
    const leave = live.subscribe(update)
    return () => {
      leave()
      stopSliding()
      marker.remove()
      meRef.current = null
    }
  }, [])

  const locate = () => {
    live.start()
    onLocate?.()
    following.current = true
    setFollow(true)
    const me = meRef.current
    if (!me) return
    me.zoomIn = true
    const { coords } = live.read()
    const map = mapRef.current
    if (!coords || !map) return
    const view = { center: [coords.lng, coords.lat], zoom: Math.max(map.getZoom(), CLOSE) }
    me.zoomIn = false
    if (reducedMotion()) map.jumpTo(view)
    else map.easeTo(view)
  }

  // Buses keep their own markers, so each one slides on from where it was drawn last.
  const busMarkers = useRef(new Map())
  const busData = JSON.stringify(buses)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const shown = busMarkers.current
    const next = JSON.parse(busData)
    for (const [key, bus] of shown) {
      if (next.some((b) => b.key === key)) continue
      bus.stop()
      bus.marker.remove()
      shown.delete(key)
    }
    for (const { key, lat, lng, bearing, label, waiting } of next) {
      let bus = shown.get(key)
      if (!bus) {
        const element = busElement()
        bus = { element, marker: new Marker({ element }), at: null, stop: () => {} }
        shown.set(key, bus)
      }
      bus.element.classList.toggle('bus-waiting', Boolean(waiting))
      bus.element.querySelector('.bus-label').textContent = label ?? ''
      bus.element.querySelector('.bus-heading').style.transform = `rotate(${bearing ?? 0}deg)`
      const first = !bus.at
      bus.stop()
      bus.stop = slide(bus.at, { lat, lng }, (at) => {
        bus.at = at
        bus.marker.setLngLat([at.lng, at.lat])
      })
      if (first) bus.marker.addTo(map)
    }
  }, [busData])
  useEffect(() => {
    const shown = busMarkers.current
    return () => {
      for (const bus of shown.values()) {
        bus.stop()
        bus.marker.remove()
      }
      shown.clear()
    }
  }, [])

  const shownTheme = useRef(theme)
  useEffect(() => {
    if (!mapRef.current || shownTheme.current === theme) return
    shownTheme.current = theme
    mapRef.current.setStyle(styleUrl(theme), { diff: false })
  }, [theme])

  const data = JSON.stringify(features)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    for (const [id, collection] of Object.entries(JSON.parse(data)))
      map.getSource(id)?.setData(collection)
  }, [data])

  // A third value asks to centre again on the same place.
  const [lat, lng, again] = focus ?? []
  const focused = lat !== undefined
  useEffect(() => {
    const map = mapRef.current
    if (!map || !focused) return
    const view = { center: [lng, lat], zoom: 16 }
    if (reducedMotion()) map.jumpTo(view)
    else map.easeTo(view)
  }, [focused, lat, lng, again])

  // A page can ask for a few points to be kept in view, such as a stop and its next bus. It is
  // framed again only when the key changes, so a moving bus doesn't keep pulling the camera.
  const framing = useRef(frame)
  useLayoutEffect(() => {
    framing.current = frame
  })
  const frameKey = frame?.key
  useEffect(() => {
    const map = mapRef.current
    const points = framing.current?.points.map((p) => [p.lng, p.lat])
    if (!map || !points?.length) return
    map.fitBounds(bounds(points), {
      padding: FRAME_PADDING,
      maxZoom: CLOSE,
      animate: !reducedMotion(),
    })
  }, [frameKey])

  const fit = JSON.stringify(fitPoints({ lines, walks, dots }))
  useEffect(() => {
    const map = mapRef.current
    if (!map || focused || framing.current) return
    const points = JSON.parse(fit)
    if (points.length) {
      map.fitBounds(bounds(points), { padding: 48, maxZoom: 16, animate: !reducedMotion() })
    }
  }, [focused, fit])

  if (broken) return <div className="map map-unavailable">{t('map.unavailable')}</div>

  const zoom = (direction) => mapRef.current?.[direction]({ animate: !reducedMotion() })
  return (
    <div className="map">
      <div ref={attach} className="map-canvas" />
      {credit === 'landsd' && (
        <div className="map-credit">
          <img src="/credit/landsd.jpg" alt={t('map.landsd')} width="20" height="20" />
          {t('map.landsdCredit')}
        </div>
      )}
      <div className="map-controls">
        <button
          type="button"
          className="map-control"
          aria-label={t('map.zoomInLabel')}
          onClick={() => zoom('zoomIn')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          className="map-control"
          aria-label={t('map.zoomOutLabel')}
          onClick={() => zoom('zoomOut')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          className="map-control"
          aria-label={t('map.locate')}
          aria-pressed={follow}
          onClick={locate}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
      </div>
      {children}
      {off && follow && (
        <p className="map-hint map-alert" role="status">
          {t('map.locationOff')}
        </p>
      )}
    </div>
  )
}
