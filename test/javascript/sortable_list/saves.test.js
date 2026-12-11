import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addPending, deferRevert, failuresOf, recordFailure, runDeferredRevert } from '../../../app/components/bali/sortable_list/saves.js'

test('addPending counts the saves of each item up and down, never below none', () => {
  const item = {}
  const other = {}

  assert.equal(addPending(item, +1), 1)
  assert.equal(addPending(item, +1), 2)
  assert.equal(addPending(other, +1), 1)
  assert.equal(addPending(item, -1), 1)
  assert.equal(addPending(item, -1), 0)
  assert.equal(addPending(item, -1), 0)
  assert.equal(addPending(item, +1), 1)
  assert.equal(addPending(other, -1), 0)
})

test('failuresOf counts the failed saves of each item, from none', () => {
  const item = {}
  const other = {}

  assert.equal(failuresOf(item), 0)
  recordFailure(item)
  recordFailure(item)
  recordFailure(other)
  assert.equal(failuresOf(item), 2)
  assert.equal(failuresOf(other), 1)
})

test('deferRevert waits until runDeferredRevert is called for the item, which gives back what it returned', () => {
  const item = {}
  const log = []

  deferRevert(item, () => { log.push('back'); return 'reverted' })
  assert.deepEqual(log, [])

  assert.equal(runDeferredRevert(item), 'reverted')
  assert.deepEqual(log, ['back'])
})

test('runDeferredRevert runs a deferred revert once, and only for its item', () => {
  const item = {}
  const other = {}
  const log = []

  deferRevert(item, () => log.push('item'))
  assert.equal(runDeferredRevert(other), undefined)
  assert.deepEqual(log, [])

  runDeferredRevert(item)
  assert.equal(runDeferredRevert(item), undefined)
  assert.deepEqual(log, ['item'])
})

// The first failure already discards every move of the item queued behind it, and its way back
// leads to where the server has the item.
test('deferRevert keeps the first revert while one waits', () => {
  const item = {}
  const log = []

  deferRevert(item, () => log.push('first'))
  deferRevert(item, () => log.push('second'))
  runDeferredRevert(item)

  assert.deepEqual(log, ['first'])
})
