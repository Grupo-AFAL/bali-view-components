import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enqueue, pendingCount } from '../../../app/assets/javascripts/bali/utils/serial-queue.js'

const settle = () => new Promise((resolve) => setImmediate(resolve))

function deferred () {
  const parts = {}
  parts.promise = new Promise((resolve) => { parts.resolve = resolve })
  return parts
}

test('runs tasks of one key in order, one at a time', async () => {
  const log = []
  const first = deferred()

  const one = enqueue('board', () => { log.push('start 1'); return first.promise })
  const two = enqueue('board', async () => { log.push('start 2') })

  await settle()
  assert.deepEqual(log, ['start 1'])

  first.resolve()
  await Promise.all([one, two])
  assert.deepEqual(log, ['start 1', 'start 2'])
})

test('a rejected task does not stop the next one', async () => {
  const failing = enqueue('board', () => Promise.reject(new Error('rejected by the server')))
  const next = enqueue('board', async () => 'saved')

  await assert.rejects(failing, /rejected by the server/)
  assert.equal(await next, 'saved')
})

test('a task that throws before returning a promise does not stop the next one', async () => {
  const failing = enqueue('board', () => { throw new Error('boom') })
  const next = enqueue('board', async () => 'saved')

  await assert.rejects(failing, /boom/)
  assert.equal(await next, 'saved')
})

test('different keys do not wait for each other', async () => {
  const blocked = deferred()
  const element = {}

  const slow = enqueue('board', () => blocked.promise)
  const other = enqueue(element, async () => 'done')

  assert.equal(await other, 'done')
  blocked.resolve()
  await slow
})

test('forgets a key once its chain is done, but not while something newer is queued', async () => {
  await settle()
  const idle = pendingCount()
  const first = deferred()
  const second = deferred()

  const one = enqueue('cleanup', () => first.promise)
  const two = enqueue('cleanup', () => second.promise)
  assert.equal(pendingCount(), idle + 1)

  first.resolve()
  await one
  await settle()
  assert.equal(pendingCount(), idle + 1)

  second.resolve()
  await two
  await settle()
  assert.equal(pendingCount(), idle)
})
