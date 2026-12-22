import { useEffect, useState } from 'react'
import { t } from '../i18n/index.js'

export default function ShareButton({ title }) {
  const [note, setNote] = useState(null)

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 3000)
    return () => clearTimeout(timer)
  }, [note])

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) return await navigator.share({ title, url })
      await navigator.clipboard.writeText(url)
      setNote(t('common.linkCopied'))
    } catch (err) {
      // Closing the share menu is not a failure.
      if (err.name !== 'AbortError') setNote(t('common.shareFailed'))
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={share}>
        {t('common.share')}
      </button>
      <span className="toast" role="status">
        {note}
      </span>
    </>
  )
}
