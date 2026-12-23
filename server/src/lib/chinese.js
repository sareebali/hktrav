import { Converter as toSimple } from 'opencc-js/t2cn'
import { Converter as toTrad } from 'opencc-js/cn2t'

const simplify = toSimple({ from: 'hk', to: 'cn' })
const traditional = toTrad({ from: 'cn', to: 'hk' })

// OpenStreetMap, Overture and the address lookup write Hong Kong names in traditional characters,
// so a simplified search is turned into those to match, and what is found is turned back.
export async function inSimplified(lookup, text) {
  const places = await lookup(traditional(text))
  return places.map((p) => ({ ...p, name: simplify(p.name), address: simplify(p.address) }))
}
