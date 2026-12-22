import { Link } from 'react-router'
import { t } from '../i18n/index.js'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label={t('brand.home')} title="HKTrav">
      <svg viewBox="4 4 24 24" aria-hidden="true">
        <path d="M16 6a10 10 0 1 1-9.4 6.6" className="brand-ring" />
        <circle cx="16" cy="16" r="3.4" className="brand-dot" />
      </svg>
    </Link>
  )
}
