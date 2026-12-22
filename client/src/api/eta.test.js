import { afterEach, expect, test, vi } from 'vitest'
import { setLang } from '../i18n/index.js'
import {
  etaUrl,
  fetchStopEtas,
  formatClock,
  formatEta,
  isScheduled,
  mergeEtas,
  normaliseEtas,
  targetKey,
} from './eta.js'

afterEach(() => setLang('en'))

const entry = (over) => ({
  route: '1A',
  dir: 'O',
  seq: 1,
  service_type: 1,
  dest_en: 'STAR FERRY',
  eta_seq: 1,
  eta: '2026-12-13T19:10:00+08:00',
  rmk_en: '',
  ...over,
})

test('builds the operator eta urls', () => {
  expect(etaUrl({ co: 'KMB', stopId: 'ABC', route: '1A', serviceType: 1 })).toBe(
    'https://data.etabus.gov.hk/v1/transport/kmb/eta/ABC/1A/1',
  )
  expect(etaUrl({ co: 'CTB', stopId: '001027', route: '1', serviceType: 1 })).toBe(
    'https://rt.data.gov.hk/v2/transport/citybus/eta/ctb/001027/1',
  )
})

test('keeps only the requested direction', () => {
  const json = { data: [entry({ dir: 'O' }), entry({ dir: 'I', eta: null, rmk_en: 'x' })] }
  expect(normaliseEtas('CTB', json, 'I')).toEqual([
    {
      co: 'CTB',
      route: '1A',
      bound: 'I',
      seq: 1,
      destination: 'STAR FERRY',
      etaSeq: 1,
      eta: null,
      remark: 'x',
      scheduled: false,
    },
  ])
})

const now = Date.parse('2026-12-13T19:00:00+08:00')
const at = (seconds) => ({ eta: new Date(now + seconds * 1000).toISOString(), remark: '' })

test('formats a countdown', () => {
  expect(formatEta(at(90), now)).toEqual({ label: '2 min', minutes: 2 })
  expect(formatEta(at(-30), now)).toEqual({ label: 'Now', minutes: 0 })
})

test('explains a missing time', () => {
  expect(formatEta({ eta: null, remark: 'Final bus has departed' }, now)).toEqual({
    label: 'Final bus has departed',
    minutes: null,
  })
  expect(formatEta({ eta: null, remark: '' }, now).label).toBe('No buses scheduled')
  expect(formatEta(undefined, now).label).toBe('No buses scheduled')
})

test('shows clock times in Hong Kong regardless of device zone', () => {
  vi.stubEnv('TZ', 'America/New_York')
  expect(formatClock('2026-12-13T19:10:00+08:00')).toBe('19:10')
  vi.unstubAllEnvs()
})

const target = (over) => ({
  co: 'KMB',
  stopId: 'S',
  route: '1A',
  bound: 'O',
  serviceType: 1,
  ...over,
})

test('uses one stop call for every KMB route there', async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      data: [
        entry({ eta_seq: 2, eta: '2026-12-13T19:20:00+08:00' }),
        entry({}),
        entry({ service_type: 2 }),
        entry({ route: '2' }),
      ],
    }),
  )
  vi.stubGlobal('fetch', fetch)
  const targets = [target({}), target({ route: '2' })]
  const byKey = await fetchStopEtas('KMB', 'S', targets)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toBe('https://data.etabus.gov.hk/v1/transport/kmb/stop-eta/S')
  expect(byKey.get(targetKey(targets[0])).map((e) => e.etaSeq)).toEqual([1, 2])
  expect(byKey.get(targetKey(targets[1]))).toHaveLength(1)
})

test('calls Citybus once per route and survives one failing', async () => {
  vi.stubGlobal('fetch', async (url) => {
    if (url.endsWith('/2')) throw new Error('down')
    return Response.json({ data: [entry({ route: '1' })] })
  })
  const targets = [target({ co: 'CTB', route: '1' }), target({ co: 'CTB', route: '2' })]
  const byKey = await fetchStopEtas('CTB', 'S', targets)
  expect(byKey.get(targetKey(targets[0]))).toHaveLength(1)
  expect(byKey.has(targetKey(targets[1]))).toBe(false)
})

test('prefers the entry for this stop position on a loop route', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ data: [entry({ seq: 1 }), entry({ seq: 9 })] }),
  )
  const loop = target({ seq: 9 })
  const byKey = await fetchStopEtas('KMB', 'S', [loop])
  expect(byKey.get(targetKey(loop)).map((e) => e.seq)).toEqual([9])
})

test('a loop route stop visited twice gets two keys', () => {
  const t = { co: 'KMB', route: '1', bound: 'O', serviceType: 1, stopId: 'S' }
  expect(targetKey({ ...t, seq: 2 })).not.toBe(targetKey({ ...t, seq: 9 }))
})

const timed = (co, minute) => ({ co, eta: `2026-12-13T19:${minute}:00+08:00`, remark: '' })

test('merges operators in time order, keeping three', () => {
  const merged = mergeEtas(
    [timed('KMB', '20'), timed('KMB', '05')],
    [timed('CTB', '10'), timed('CTB', '30'), { co: 'CTB', eta: null, remark: 'x' }],
  )
  expect(merged.map((e) => e.co)).toEqual(['KMB', 'CTB', 'KMB'])
  expect(mergeEtas([{ eta: null, remark: 'Final bus has departed' }], [])).toEqual([
    { eta: null, remark: 'Final bus has departed' },
  ])
})

const joint = () => target({ partnerStopId: 'C1', partnerBound: 'I' })

test('adds the partner operator on a joint route', async () => {
  vi.stubGlobal('fetch', async (url) =>
    Response.json({
      data: url.includes('citybus')
        ? [entry({ dir: 'I', seq: 7, eta: '2026-12-13T19:05:00+08:00' }), entry({ dir: 'O' })]
        : [entry({})],
    }),
  )
  const byKey = await fetchStopEtas('KMB', 'S', [joint()])
  expect(byKey.get(targetKey(joint())).map((e) => e.co)).toEqual(['CTB', 'KMB'])
})

test.each(['citybus', 'kmb'])('keeps the other operator when %s fails', async (down) => {
  vi.stubGlobal('fetch', async (url) => {
    if (url.includes(down)) throw new Error('down')
    return Response.json({ data: [entry({ dir: url.includes('citybus') ? 'I' : 'O' })] })
  })
  const byKey = await fetchStopEtas('KMB', 'S', [joint()])
  expect(byKey.get(targetKey(joint()))).toHaveLength(1)
})

test('takes the operator’s destination and note in the language chosen', () => {
  const json = {
    data: [
      entry({
        dest_tc: '尖沙咀碼頭',
        dest_sc: '尖沙咀码头',
        rmk_en: 'Scheduled Bus',
        rmk_tc: '預定班次',
        rmk_sc: '预定班次',
      }),
    ],
  }
  expect(normaliseEtas('KMB', json, 'O')[0]).toMatchObject({
    destination: 'STAR FERRY',
    remark: 'Scheduled Bus',
  })
  setLang('tc')
  const [eta] = normaliseEtas('KMB', json, 'O')
  expect(eta).toMatchObject({ destination: '尖沙咀碼頭', remark: '預定班次', scheduled: true })
  setLang('sc')
  expect(normaliseEtas('KMB', json, 'O')[0].remark).toBe('预定班次')
  // A language the operator left blank shows its English.
  setLang('tc')
  expect(normaliseEtas('KMB', { data: [entry({ rmk_en: 'x' })] }, 'O')[0].remark).toBe('x')
})

test('recognises a scheduled time whatever the language', () => {
  expect(isScheduled({ scheduled: true, remark: '預定班次' })).toBe(true)
  expect(isScheduled({ scheduled: false, remark: 'Scheduled Bus' })).toBe(false)
  expect(isScheduled({ remark: 'Scheduled Bus' })).toBe(true)
})

test('words countdowns and clock times in the language chosen', () => {
  setLang('tc')
  expect(formatEta(at(90), now)).toEqual({ label: '2 分鐘', minutes: 2 })
  expect(formatEta(at(-30), now).label).toBe('即將抵達')
  expect(formatEta(undefined, now).label).toBe('暫時沒有班次')
  expect(formatClock('2026-12-13T19:10:00+08:00')).toBe('19:10')
  setLang('sc')
  expect(formatEta(at(90), now).label).toBe('2 分钟')
})
