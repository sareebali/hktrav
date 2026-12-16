import { useEffect, useState } from 'react'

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
      setNote('Link copied')
    } catch (err) {
      // Closing the share menu is not a failure.
      if (err.name !== 'AbortError') setNote('Couldn’t share the link')
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={share}>
        Share
      </button>
      <span className="toast" role="status">
        {note}
      </span>
    </>
  )
}
