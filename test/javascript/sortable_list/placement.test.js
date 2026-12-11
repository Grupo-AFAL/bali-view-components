import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchorOf, neighborIds, restore } from '../../../app/components/bali/sortable_list/placement.js'
import { fakeList } from './fake_list.js'

test('neighborIds reads the ids around the item and blanks the edges', () => {
  const list = fakeList('a', 'b', 'c', null, 'e')

  assert.deepEqual(neighborIds(list.item('b')), { afterId: 'a', beforeId: 'c' })
  assert.deepEqual(neighborIds(list.item('a')), { afterId: '', beforeId: 'b' })
  assert.deepEqual(neighborIds(list.item('e')), { afterId: '', beforeId: '' })
  assert.deepEqual(neighborIds(list.item('c')), { afterId: 'b', beforeId: '' })
  assert.deepEqual(neighborIds(fakeList('only').item('only')), { afterId: '', beforeId: '' })
})

test('anchorOf records the list and the siblings the item has before the move', () => {
  const list = fakeList('a', 'b', 'c')
  const anchor = anchorOf(list.item('b'))

  assert.equal(anchor.list, list)
  assert.equal(anchor.prev, list.item('a'))
  assert.equal(anchor.next, list.item('c'))
})

test('restore goes after the original previous sibling even if indexes shifted', () => {
  const board = fakeList('a', 'b', 'c', 'd')
  const other = fakeList('z')
  const item = board.item('b')
  const anchor = anchorOf(item)

  other.append(item)
  board.insertBefore(other.item('z'), board.item('a'))
  assert.deepEqual(board.ids(), ['z', 'a', 'c', 'd'])

  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['z', 'a', 'b', 'c', 'd'])
  assert.equal(item.parentElement, board)
  assert.deepEqual(other.ids(), [])
})

test('restore goes after a previous sibling that is now the last one', () => {
  const board = fakeList('a', 'b', 'c')
  const away = fakeList()
  const item = board.item('b')
  const anchor = anchorOf(item)

  away.append(item)
  away.append(board.item('c'))

  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['a', 'b'])
})

test('restore leaves an item that never moved where it is', () => {
  const board = fakeList('a', 'b', 'c')
  const item = board.item('b')

  assert.equal(restore(item, anchorOf(item)), true)
  assert.deepEqual(board.ids(), ['a', 'b', 'c'])
})

test('restore falls back to next, then to the end of the list', () => {
  const board = fakeList('a', 'b', 'c', 'd')
  const away = fakeList()
  const item = board.item('c')
  const anchor = anchorOf(item)
  away.append(item)

  away.append(board.item('b'))
  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['a', 'c', 'd'])

  away.append(item)
  away.append(board.item('d'))
  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['a', 'c'])
})

test('restore ignores an anchor that is the item itself', () => {
  const board = fakeList('a', 'b')
  const item = board.item('a')

  assert.equal(restore(item, { list: board, prev: item, next: item }), true)
  assert.deepEqual(board.ids(), ['b', 'a'])
})

test('restore puts back an item that was first, before its next sibling', () => {
  const board = fakeList('a', 'b', 'c')
  const away = fakeList()
  const item = board.item('a')
  const anchor = anchorOf(item)
  away.append(item)

  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['a', 'b', 'c'])
})

test('restore is a no-op on a detached list', () => {
  const board = fakeList('a', 'b', 'c')
  const away = fakeList()
  const item = board.item('b')
  const anchor = anchorOf(item)
  away.append(item)
  board.isConnected = false

  assert.equal(restore(item, anchor), false)
  assert.deepEqual(board.ids(), ['a', 'c'])
  assert.equal(item.parentElement, away)
})

// Swapping the two precedences in restore would land b after x: the sibling it followed wins
// over the one that followed it.
test('restore prefers the previous sibling over the next one', () => {
  const board = fakeList('a', 'b', 'c', 'd')
  const other = fakeList('x')
  const away = fakeList()
  const item = board.item('b')
  const anchor = anchorOf(item)

  away.append(item)
  board.insertBefore(other.item('x'), board.item('c'))
  assert.deepEqual(board.ids(), ['a', 'x', 'c', 'd'])

  assert.equal(restore(item, anchor), true)
  assert.deepEqual(board.ids(), ['a', 'b', 'x', 'c', 'd'])
})

// A turbo-stream or a broadcast replaced the item while its save was in flight, and the list
// stayed: putting the stale element back would show the card twice.
test('restore is a no-op on a detached item', () => {
  const board = fakeList('a', 'b', 'c')
  const away = fakeList()
  const item = board.item('b')
  const anchor = anchorOf(item)
  away.append(item)
  item.remove()

  assert.equal(restore(item, anchor), false)
  assert.deepEqual(board.ids(), ['a', 'c'])
  assert.equal(item.parentElement, null)
})

// A move that reached the save without an anchor (a path that forgot to take one): the item
// stays where it is, and the failure is still reported instead of throwing on the way.
test('restore is a no-op without an anchor', () => {
  const board = fakeList('a', 'b', 'c')
  const item = board.item('b')

  assert.equal(restore(item, undefined), false)
  assert.deepEqual(board.ids(), ['a', 'b', 'c'])
})
