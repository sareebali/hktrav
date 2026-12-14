const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function fetchJson(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`${res.status} ${url}`)
      return await res.json()
    } catch (err) {
      if (attempt === 3) throw err
      await sleep(1000 * 2 ** attempt)
    }
  }
}
