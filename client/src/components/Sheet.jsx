import { useEffect, useRef } from 'react'

export default function Sheet({ label, onClose, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    dialog.current.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="map-sheet" aria-label={label} onClose={onClose}>
      {children}
      <button type="button" className="button" onClick={onClose}>
        Close
      </button>
    </dialog>
  )
}
