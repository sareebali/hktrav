import { useState } from 'react'
import { requestRefresh } from '../lib/refresh.js'
import { t } from '../i18n/index.js'

export default function RefreshButton() {
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    setBusy(true)
    await requestRefresh()
    setBusy(false)
  }

  return (
    <button
      type="button"
      className="button icon-button"
      aria-label={t('common.refresh')}
      title={t('common.refresh')}
      aria-busy={busy}
      onClick={refresh}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4" />
      </svg>
    </button>
  )
}
