import '@fontsource-variable/atkinson-hyperlegible-next'
import { Analytics } from '@vercel/analytics/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { withoutPlaces } from './lib/analytics.js'
import { keepUpdated } from './lib/updates.js'
import './styles/tokens.css'
import './styles/base.css'

// The first release cached tiles in a form that took up megabytes each.
window.caches?.delete('tiles')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <Analytics beforeSend={withoutPlaces} />
  </StrictMode>,
)

keepUpdated()
