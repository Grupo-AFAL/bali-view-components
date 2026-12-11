// Where a dropped item sits, without touching the DOM beyond its tree: enough to tell the
// server which visible items surround it (a filtered board does not show the ones between), and
// to put the item back where it was when the server refuses the move.

// `record_id:` on SortableList::Item and Kanban::Card writes data-sortable-item-id.
const idOf = (sibling) => sibling?.dataset?.sortableItemId ?? ''

// The server places a card by these two ids: positions counted in the browser are wrong as soon
// as a filter hides part of the list.
export function neighborIds (item) {
  return {
    afterId: idOf(item.previousElementSibling),
    beforeId: idOf(item.nextElementSibling)
  }
}

// Taken before the move. Siblings, not an index: another drop can land in the list while this
// save is in flight, and an index would put the item back in a slot that no longer matches.
export function anchorOf (item) {
  return {
    list: item.parentElement,
    prev: item.previousElementSibling,
    next: item.nextElementSibling
  }
}

// A sibling that moved elsewhere (or is the item itself) says nothing about where to go back.
const stillIn = (list, sibling, item) => sibling && sibling !== item && sibling.parentElement === list

// After the sibling it followed; else before the one that followed it; else at the end. Returns
// false, and leaves everything as it is, when the list left the document (a refresh or a
// navigation replaced the board and there is nowhere to go back to) or the item did (a
// turbo-stream or a broadcast put a new one in its place, and the stale one would show twice),
// and when there is no anchor at all: the caller still has a failure to report.
export function restore (item, { list, prev, next } = {}) {
  if (!list?.isConnected || !item.isConnected) return false

  if (stillIn(list, prev, item)) {
    list.insertBefore(item, prev.nextElementSibling)
  } else if (stillIn(list, next, item)) {
    list.insertBefore(item, next)
  } else {
    list.append(item)
  }
  return true
}
