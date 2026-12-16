import express from 'express'
import { createApp } from './api.js'
import { createPool } from './db/pool.js'
import { loadPlanner } from './services/planner.js'

const db = createPool(process.env.DATABASE_URL, process.env.DB_SSL === 'true')
// Vercel looks for an express app exported from the entry file.
const app = express().use(createApp({ db, planner: loadPlanner(db) }))

if (!process.env.VERCEL) {
  const port = process.env.PORT || 3001
  app.listen(port, () => console.log(`api listening on ${port}`))
}

export default app
