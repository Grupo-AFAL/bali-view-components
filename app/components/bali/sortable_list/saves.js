// Where each item's saves stand: how many are still out, how many failed, and the way back a
// refusal left waiting while the item was held. Per item and in the module, not on a controller:
// SortableJS saves a drop from the list the item LEFT, so two moves of one item can be saved by two
// controllers, and the drag that holds an item ends on the list where it began.

const pending = new WeakMap()
const failures = new WeakMap()
const waiting = new WeakMap()

// The item's saves still out after `change`: +1 when one is queued, -1 when it settles.
export function countPending (item, change) {
  const count = Math.max(0, (pending.get(item) ?? 0) + change)
  if (count > 0) pending.set(item, count)
  else pending.delete(item)
  return count
}

// A move remembers this number when it is made: a higher one by the time it is sent means an
// earlier move of the item failed meanwhile, and putting the item back undid this move too.
export function failuresOf (item) {
  return failures.get(item) ?? 0
}

export function recordFailure (item) {
  failures.set(item, failuresOf(item) + 1)
}

// For a refusal that lands while SortableJS holds the item: `putBack` runs when letGo is called
// for it. While one waits a second is dropped: the first failure discards every move of the item
// queued behind it, and its way back leads to where the server has the item.
export function putBackAfterLetGo (item, putBack) {
  if (!waiting.has(item)) waiting.set(item, putBack)
}

// Runs the way back waiting for the item, if any, and gives back what it returned.
export function letGo (item) {
  const putBack = waiting.get(item)
  waiting.delete(item)
  return putBack?.()
}
