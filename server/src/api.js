import cors from 'cors'
import express from 'express'
import names from './routes/names.js'
import notices from './routes/notices.js'
import plan from './routes/plan.js'
import routes from './routes/routes.js'
import search from './routes/search.js'
import stops from './routes/stops.js'
import walk from './routes/walk.js'

const RETRY_CHECK = 60 * 1000

export function createApp({ db, planner, ready } = {}) {
  const app = express()
  app.locals.db = db
  app.locals.planner = planner
  app.use(cors({ origin: process.env.CORS_ORIGIN || false }))
  app.use(express.json())

  // A database user that cannot alter tables must not take the whole API down, so a failed
  // check is logged, requests carry on, and the check is tried again a minute later.
  let schema
  let failedAt = 0
  if (ready)
    app.use((req, res, next) => {
      if (failedAt && Date.now() - failedAt > RETRY_CHECK) schema = undefined
      schema ??= ready().then(
        () => {
          failedAt = 0
        },
        (err) => {
          console.error('schema check failed', err)
          failedAt = Date.now()
        },
      )
      schema.then(() => next())
    })

  app.get('/api/health', (req, res) => res.json({ ok: true }))
  app.use('/api/routes', routes)
  app.use('/api/search', search)
  app.use('/api/stops', stops)
  app.use('/api/plan', plan)
  app.use('/api/notices', notices)
  app.use('/api/names', names)
  app.use('/api/walk', walk)

  app.use((req, res) => res.status(404).json({ error: 'Not found' }))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    if (err.status >= 400 && err.status < 500)
      return res.status(err.status).json({ error: 'Bad request' })
    console.error(err)
    res.status(500).json({ error: 'Internal server error' })
  })
  return app
}
