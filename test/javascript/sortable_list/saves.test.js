import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countPending, failuresOf, letGo, putBackAfterLetGo, recordFailure } from '../../../app/components/bali/sortable_list/saves.js'

test('countPending counts the saves of each item up and down, never below none', () => {
  const item = {}
  const other = {}

  assert.equal(countPending(item, +1), 1)
  assert.equal(countPending(item, +1), 2)
  assert.equal(countPending(other, +1), 1)
  assert.equal(countPending(item, -1), 1)
  assert.equal(countPending(item, -1), 0)
  assert.equal(countPending(item, -1), 0)
  assert.equal(countPending(item, +1), 1)
  assert.equal(countPending(other, -1), 0)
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

test('putBackAfterLetGo waits for the item to be let go, and letGo gives back what it returned', () => {
  const item = {}
  const log = []

  putBackAfterLetGo(item, () => { log.push('back'); return 'reverted' })
  assert.deepEqual(log, [])

  assert.equal(letGo(item), 'reverted')
  assert.deepEqual(log, ['back'])
})

test('letGo runs a waiting way back once, and only for its item', () => {
  const item = {}
  const other = {}
  const log = []

  putBackAfterLetGo(item, () => log.push('item'))
  assert.equal(letGo(other), undefined)
  assert.deepEqual(log, [])

  letGo(item)
  assert.equal(letGo(item), undefined)
  assert.deepEqual(log, ['item'])
})

// The first failure already discards every move of the item queued behind it, and its way back
// leads to where the server has the item.
test('putBackAfterLetGo keeps the first way back while one waits', () => {
  const item = {}
  const log = []

  putBackAfterLetGo(item, () => log.push('first'))
  putBackAfterLetGo(item, () => log.push('second'))
  letGo(item)

  assert.deepEqual(log, ['first'])
})
