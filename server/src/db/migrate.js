import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createPool } from './pool.js'

export async function migrate(pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  for (const statement of sql.split(';').filter((s) => s.trim())) {
    await pool.query(statement)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL, process.env.DB_SSL === 'true')
  await migrate(pool)
  await pool.end()
}
