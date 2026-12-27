import { expect, test, vi } from 'vitest'
import { keepUpdated } from './updates.js'

function fakeWorkers(controller) {
  const registration = { update: vi.fn(() => Promise.resolve()) }
  const workers = Object.assign(new EventTarget(), {
    controller,
    ready: Promise.resolve(registration),
  })
  return {
    workers,
    registration,
    takeOver: () => workers.dispatchEvent(new Event('controllerchange')),
  }
}

test('reloads when a new release takes over', () => {
  const { workers, takeOver } = fakeWorkers({})
  const reload = vi.fn()
  keepUpdated(workers, reload)
  takeOver()
  expect(reload).toHaveBeenCalledOnce()
})

test('does not reload on a first visit, only for a later release', () => {
  const { workers, takeOver } = fakeWorkers(null)
  const reload = vi.fn()
  keepUpdated(workers, reload)
  takeOver()
  expect(reload).not.toHaveBeenCalled()
  takeOver()
  expect(reload).toHaveBeenCalledOnce()
})

test('looks for a release on opening and on coming back', async () => {
  const { workers, registration } = fakeWorkers({})
  keepUpdated(workers, vi.fn())
  await workers.ready
  expect(registration.update).toHaveBeenCalledTimes(1)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(registration.update).toHaveBeenCalledTimes(2)
})

test('does nothing where saved copies are not supported', () => {
  expect(() => keepUpdated(undefined)).not.toThrow()
})
