import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'

function Recentre({ point }) {
  const map = useMap()
  const [lat, lng] = point
  useEffect(() => {
    map.setView([lat, lng], 16)
  }, [map, lat, lng])
  return null
}

export default function RouteMap({ stops, focused }) {
  const located = stops.filter((s) => s.lat !== null)
  const points = located.map((s) => [s.lat, s.lng])
  const here = located.find((s) => s.seq === focused)
  if (!points.length) return null

  return (
    <MapContainer className="map" bounds={points}>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <Polyline positions={points} pathOptions={{ className: 'route-line' }} />
      {located.map((s) => (
        <CircleMarker
          key={s.seq}
          center={[s.lat, s.lng]}
          radius={s.seq === focused ? 9 : 4}
          pathOptions={{ className: s.seq === focused ? 'stop-dot stop-dot-focused' : 'stop-dot' }}
        >
          <Tooltip>{s.name}</Tooltip>
        </CircleMarker>
      ))}
      {here && <Recentre point={[here.lat, here.lng]} />}
    </MapContainer>
  )
}
