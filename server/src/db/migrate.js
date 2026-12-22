import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createPool } from './pool.js'

export async function migrate(pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  for (const statement of sql.split(';').filter((s) => s.trim())) {
    // MySQL has no IF NOT EXISTS for indexes or columns, so ones already made are passed over.
    await pool.query(statement).catch((err) => {
      if (err.code !== 'ER_DUP_KEYNAME' && err.code !== 'ER_DUP_FIELDNAME') throw err
    })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL, process.env.DB_SSL === 'true')
  await migrate(pool)
  await pool.end()
}
