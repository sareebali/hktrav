import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'

const HONG_KONG = [22.3193, 114.1694]

// The pane and the sheet change size after the map is made, so it has to re-measure.
function View({ focus, fit }) {
  const map = useMap()
  const [lat, lng] = focus ?? []
  const bounds = JSON.stringify(fit)
  useEffect(() => {
    map.invalidateSize()
    const points = JSON.parse(bounds)
    if (lat !== undefined) map.setView([lat, lng], 16)
    else if (points.length) map.fitBounds(points, { padding: [24, 24], maxZoom: 16 })
  }, [map, lat, lng, bounds])
  return null
}

export default function MapView({ lines = [], dots = [], focus }) {
  const fit = lines.length ? lines.flat() : dots.map((d) => [d.lat, d.lng])
  return (
    <MapContainer className="map" center={HONG_KONG} zoom={11}>
      <TileLayer
        crossOrigin="anonymous"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {lines.map((points, i) => (
        <Polyline key={i} positions={points} pathOptions={{ className: 'route-line' }} />
      ))}
      {dots.map((d) => (
        <CircleMarker
          key={d.key}
          center={[d.lat, d.lng]}
          radius={d.focused ? 9 : 5}
          pathOptions={{ className: d.focused ? 'stop-dot stop-dot-focused' : 'stop-dot' }}
        >
          <Tooltip>{d.label}</Tooltip>
        </CircleMarker>
      ))}
      <View focus={focus} fit={fit} />
    </MapContainer>
  )
}
