import { DuckDBInstance } from '@duckdb/node-api'
import { transaction } from '../db/write.js'
import { english, tidyAddress } from '../lib/english.js'
import { fetchJson } from './http.js'

// Overture Maps' open places data, drawn from Meta, Microsoft and others, released monthly.
const CATALOG = 'https://stac.overturemaps.org/catalog.json'
const RELEASE = /^\d{4}-\d{2}-\d{2}\.\d+$/
// Below this Overture is mostly guessing that a place exists.
const CONFIDENCE = 0.4

async function readPlaces(release) {
  const db = await DuckDBInstance.create(':memory:')
  const conn = await db.connect()
  try {
    await conn.run('INSTALL httpfs; LOAD httpfs;')
    const result = await conn.runAndReadAll(`
      SELECT id, names.primary AS name, basic_category AS kind,
        addresses[1].freeform AS street, addresses[1].locality AS locality,
        bbox.ymin AS lat, bbox.xmin AS lng, confidence
      FROM read_parquet('s3://overturemaps-us-west-2/release/${release}/theme=places/type=place/*',
        hive_partitioning = 1)
      WHERE bbox.xmin BETWEEN 113.82 AND 114.44 AND bbox.ymin BETWEEN 22.15 AND 22.57
        AND addresses[1].country = 'HK' AND confidence >= ${CONFIDENCE}
        AND coalesce(operating_status, 'open') = 'open'
        AND regexp_matches(names.primary, '[A-Za-z]')`)
    return result.getRowObjectsJS()
  } finally {
    conn.closeSync()
  }
}

// Numbers alone, once the Chinese street name is gone, would only mislead.
function address({ street, locality }) {
  return [tidyAddress(street), tidyAddress(locality)].find((a) => /[A-Za-z]/.test(a)) ?? ''
}

export async function importOverture(pool, { release, read = readPlaces } = {}) {
  release ??= (await fetchJson(CATALOG)).latest
  if (!RELEASE.test(release)) throw new Error(`not an Overture release: ${release}`)
  const [[had]] = await pool.query("SELECT version FROM place_sources WHERE source = 'overture'")
  if (had?.version === release) return { release, skipped: true }

  const places = (await read(release))
    .map((p) => {
      // Brackets that held only Chinese are left empty.
      const name = english(p.name)
        .replace(/\(\s*\)|\[\s*\]/g, '')
        .trim()
        .slice(0, 200)
      return [
        p.id,
        name,
        name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        p.kind,
        address(p).slice(0, 300),
        p.lat,
        p.lng,
        p.confidence,
      ]
    })
    .filter(([, name, squashed]) => name && squashed)
  if (!places.length) throw new Error(`Overture ${release} returned no places`)

  await transaction(pool, async (conn) => {
    await conn.query('DELETE FROM places')
    for (let i = 0; i < places.length; i += 1000) {
      await conn.query(
        'INSERT INTO places (id, name, squashed, kind, address, lat, lng, confidence) VALUES ?',
        [places.slice(i, i + 1000)],
      )
    }
    await conn.query("REPLACE INTO place_sources (source, version) VALUES ('overture', ?)", [
      release,
    ])
  })
  return { release, places: places.length }
}
