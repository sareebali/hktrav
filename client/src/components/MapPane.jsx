import { lazy, Suspense, useContext } from 'react'
import { createPortal } from 'react-dom'
import { PaneContext } from '../lib/pane.js'

const MapView = lazy(() => import('./MapView.jsx'))

export function LazyMap(props) {
  return (
    <Suspense fallback={<div className="map skeleton" />}>
      <MapView {...props} />
    </Suspense>
  )
}

// Fills the desktop map pane from whichever page is open. Renders nothing on phones.
export default function MapPane(props) {
  const pane = useContext(PaneContext)
  return pane && createPortal(<LazyMap {...props} />, pane)
}
