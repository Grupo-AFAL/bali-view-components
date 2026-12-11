// Just enough of an element list for the placement code, which only touches the properties
// listed here. insertBefore follows the DOM: it takes the node out of its current parent
// first, a null reference appends, and a reference that is the node itself is its next sibling.
// An item is connected while the list it sits in is, as in the DOM.
function fakeItem (id) {
  return {
    dataset: id == null ? {} : { sortableItemId: id },
    parentElement: null,
    get isConnected () {
      return this.parentElement?.isConnected ?? false
    },
    get previousElementSibling () {
      return this.parentElement?.children[this.parentElement.children.indexOf(this) - 1] ?? null
    },
    get nextElementSibling () {
      return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null
    },
    remove () {
      detach(this)
    }
  }
}

function detach (node) {
  const parent = node.parentElement
  if (!parent) return
  parent.children.splice(parent.children.indexOf(node), 1)
  node.parentElement = null
}

// An id of null builds an item without `data-sortable-item-id`.
export function fakeList (...ids) {
  const list = {
    children: [],
    isConnected: true,
    insertBefore (node, reference) {
      if (reference === node) reference = node.nextElementSibling
      detach(node)
      const index = reference ? this.children.indexOf(reference) : this.children.length
      if (index === -1) throw new Error('reference is not a child of this list')
      this.children.splice(index, 0, node)
      node.parentElement = this
    },
    append (node) {
      this.insertBefore(node, null)
    },
    ids () {
      return this.children.map((child) => child.dataset.sortableItemId ?? null)
    },
    item (id) {
      return this.children.find((child) => child.dataset.sortableItemId === id)
    }
  }
  ids.forEach((id) => list.append(fakeItem(id)))
  return list
}
