// The app opens from its saved copy, so a new release would only show on the next start.
// This reloads the page once the new copy has taken over.
export function keepUpdated(workers = navigator.serviceWorker, reload = () => location.reload()) {
  if (!workers) return
  // On a first visit the copy takes over a page that is already up to date.
  let controlled = Boolean(workers.controller)
  workers.addEventListener('controllerchange', () => {
    if (controlled) reload()
    controlled = true
  })
  workers.ready.then((registration) => {
    // Browsers put off their own check, and a phone brings the app back without loading it again.
    const check = () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {})
    }
    check()
    document.addEventListener('visibilitychange', check)
  })
}
