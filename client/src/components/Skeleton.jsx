import { t } from '../i18n/index.js'

export default function Skeleton({ rows = 4 }) {
  return (
    <div role="status" aria-label={t('common.loading')}>
      <span className="spinner spinner-block" aria-hidden="true" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  )
}
