import { named } from './lang.js'

export const variantColumns = (
  lang = 'en',
) => `r.co, r.route, r.bound, r.service_type AS serviceType,
  ${named(lang, 'r.orig')} AS origin, ${named(lang, 'r.dest')} AS destination, r.operator`

// Joint routes are listed once, under KMB.
export const notCtbDuplicate = `NOT (r.co = 'CTB' AND EXISTS (SELECT 1 FROM routes k
  WHERE k.co = 'KMB' AND k.route = r.route AND k.operator LIKE '%+CTB'))`

const parts = (route) => route.match(/^(\D*)(\d*)(.*)$/).slice(1)

// Plain numbers first (1, 1A, 2, 10), then lettered series (A41, N8).
export function compareVariants(a, b) {
  const [aPrefix, aNum, aSuffix] = parts(a.route)
  const [bPrefix, bNum, bSuffix] = parts(b.route)
  return (
    aPrefix.localeCompare(bPrefix) ||
    aNum - bNum ||
    aSuffix.localeCompare(bSuffix) ||
    b.co.localeCompare(a.co) ||
    a.bound.localeCompare(b.bound) ||
    a.serviceType - b.serviceType
  )
}
