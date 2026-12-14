const BASE = import.meta.env.VITE_API_URL ?? ''

export async function apiGet(path) {
  // Long enough to sit through a free-tier cold start.
  const res = await fetch(BASE + path, { signal: AbortSignal.timeout(60000) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || res.statusText)
  return body
}
