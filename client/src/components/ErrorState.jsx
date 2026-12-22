import { t } from '../i18n/index.js'

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="notice" role="alert">
      <p>{message}</p>
      <button type="button" className="button" onClick={onRetry}>
        {t('common.retry')}
      </button>
    </div>
  )
}
