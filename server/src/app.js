import cors from 'cors'
import express from 'express'

export function createApp({ db, planner } = {}) {
  const app = express()
  app.locals.db = db
  app.locals.planner = planner
  app.use(cors({ origin: process.env.CORS_ORIGIN || false }))
  app.use(express.json())

  app.get('/api/health', (req, res) => res.json({ ok: true }))

  app.use((req, res) => res.status(404).json({ error: 'Not found' }))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    console.error(err)
    res.status(500).json({ error: 'Internal server error' })
  })
  return app
}
