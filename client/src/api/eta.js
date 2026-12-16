const KMB = 'https://data.etabus.gov.hk/v1/transport/kmb'
const CTB = 'https://rt.data.gov.hk/v2/transport/citybus'

export const variantKey = (v) => `${v.co}|${v.route}|${v.bound}|${v.serviceType}`
export const targetKey = (t) => `${variantKey(t)}|${t.stopId}|${t.seq}`

export function etaUrl({ co, stopId, route, serviceType }) {
  return co === 'KMB'
    ? `${KMB}/eta/${stopId}/${route}/${serviceType}`
    : `${CTB}/eta/ctb/${stopId}/${route}`
}

export function normaliseEtas(co, json, bound) {
  return json.data
    .filter((e) => e.dir === bound)
    .map((e) => ({
      co,
      route: e.route,
      bound: e.dir,
      seq: e.seq,
      destination: e.dest_en,
      etaSeq: e.eta_seq,
      eta: e.eta || null,
      remark: e.rmk_en || '',
    }))
}

export function formatEta(eta, now) {
  if (!eta?.eta) return { label: eta?.remark || 'No buses scheduled', minutes: null }
  const minutes = Math.max(Math.ceil((Date.parse(eta.eta) - now) / 60000), 0)
  return { label: minutes ? `${minutes} min` : 'Now', minutes }
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Hong_Kong',
  hour: '2-digit',
  minute: '2-digit',
})

export const formatClock = (iso) => clock.format(new Date(iso))

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const soonest = (a, b) => (a.eta ? Date.parse(a.eta) : Infinity) - (b.eta ? Date.parse(b.eta) : Infinity)

function pick(json, target) {
  const all = normaliseEtas(target.co, json, target.bound).sort(soonest)
  // A loop route can list the same stop twice.
  const here = all.filter((e) => e.seq === target.seq)
  return here.length ? here : all
}

export function mergeEtas(...lists) {
  const all = lists.flat().sort(soonest)
  const timed = all.filter((e) => e.eta)
  return timed.length ? timed.slice(0, 3) : all.slice(0, 1)
}

// The Citybus stop beside this one may sit anywhere in its own stop order.
async function fetchPartner(t) {
  const url = etaUrl({ co: 'CTB', stopId: t.partnerStopId, route: t.route })
  return normaliseEtas('CTB', await getJson(url), t.partnerBound)
}

// Either operator failing still leaves the other's times.
async function withPartner(target, own) {
  if (!target.partnerStopId) return own
  const [mine, theirs] = await Promise.allSettled([own, fetchPartner(target)])
  if (mine.status === 'rejected' && theirs.status === 'rejected') throw mine.reason
  return mergeEtas(mine.value ?? [], theirs.value ?? [])
}

export async function fetchStopEtas(co, stopId, routes) {
  const targets = routes.map((r) => ({ ...r, co, stopId }))
  let ownEtas
  if (co === 'KMB') {
    const all = getJson(`${KMB}/stop-eta/${stopId}`)
    ownEtas = async (t) => {
      const { data } = await all
      const mine = data.filter((e) => e.route === t.route && e.service_type === t.serviceType)
      return pick({ data: mine }, t)
    }
  } else {
    ownEtas = async (t) => pick(await getJson(etaUrl(t)), t)
  }
  const results = await Promise.allSettled(
    targets.map(async (t) => [targetKey(t), await withPartner(t, ownEtas(t))]),
  )
  const found = results.filter((r) => r.status === 'fulfilled')
  if (!found.length) throw results[0].reason
  return new Map(found.map((r) => r.value))
}
