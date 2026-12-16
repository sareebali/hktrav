import request from 'supertest'
import { expect, test, vi } from 'vitest'

test('exports an app that serves requests without opening a port', async () => {
  vi.stubEnv('VERCEL', '1')
  vi.stubEnv('DATABASE_URL', 'mysql://root:dev@localhost:3306/hktrav')
  const { default: app } = await import('../src/index.js')
  const res = await request(app).get('/api/health')
  expect(res.body).toEqual({ ok: true })
})

test('the single-project function serves the same app', async () => {
  vi.stubEnv('VERCEL', '1')
  vi.stubEnv('DATABASE_URL', 'mysql://root:dev@localhost:3306/hktrav')
  const { default: app } = await import(new URL('../../api/index.js', import.meta.url).pathname)
  const res = await request(app).get('/api/health')
  expect(res.body).toEqual({ ok: true })
})
