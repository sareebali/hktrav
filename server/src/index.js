import { createApp } from './app.js'
import { createPool } from './db/pool.js'

const port = process.env.PORT || 3001
const db = createPool(process.env.DATABASE_URL, process.env.DB_SSL === 'true')
createApp({ db }).listen(port, () => console.log(`api listening on ${port}`))
