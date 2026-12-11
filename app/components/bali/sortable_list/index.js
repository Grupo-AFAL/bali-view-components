import { Controller } from '@hotwired/stimulus'
import { patch } from '@rails/request.js'
import { optionalPeer } from '../../../assets/javascripts/bali/utils/optional-peer.js'
import { enqueue } from '../../../assets/javascripts/bali/utils/serial-queue.js'
import { anchorOf, neighborIds, restore } from './placement.js'
import { countPending, failuresOf, letGo, putBackAfterLetGo, recordFailure } from './saves.js'

// Hardcoded instead of letting `dispatch` default to `this.identifier`, so the
// public event name stays put when a host registers this controller under a
// different identifier.
const EVENT_PREFIX = 'bali:sortable-list'

// The id Bali::AppLayout gives its toast stack, and the target of a server's own
// `turbo_stream.append "toast-notifications"`.
const TOAST_CONTAINER_ID = 'toast-notifications'

// A save that never settles would hold its board's queue, and every later drop would wait
// behind it as "saving": past this the request is dropped and the move goes back as if the
// network had failed.
const SAVE_TIMEOUT_MS = 20000

export class SortableListController extends Controller {
  static values = {
    resourceName: String,
    positionParamName: { type: String, default: 'position' },
    listParamName: { type: String, default: 'list_id' },
    responseKind: { type: String, default: 'html' },
    animation: { type: Number, default: 150 },
    handle: String,
    groupName: String,
    pull: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false }
  }

  async connect () {
    // Found now: a list taken off the page while its save is in flight has lost its sibling by
    // the time the save fails, and still has a failure to report.
    this.failureToast = failureToastOf(this.element)
    this.setupKeyboardReordering()

    const sortablejs = await import('sortablejs').catch(optionalPeer('sortablejs'))
    // Removed during the await, nothing would destroy it; moved, the other connect builds it.
    if (!sortablejs || this.sortable || !this.element.isConnected) return
    const { default: Sortable } = sortablejs

    this.sortable = new Sortable(this.element, {
      group: { name: this.groupNameValue, pull: this.pullValue },
      animation: this.animationValue,
      handle: this.handleValue || undefined,
      fallbackOnBody: true,
      swapThreshold: 0.65,
      disabled: this.disabledValue,
      onChoose: this.onChoose,
      onUnchoose: this.onUnchoose,
      onEnd: this.onEnd,
      onMove: this.onMove
    })
  }

  // SortableJS's destroy() ends a drag in progress in ANY list: it runs a drop that clears
  // the state all instances share, and that drag stops where it is, never announced nor
  // persisted. A list nested in the dragged item disconnects on every move, so while an item
  // is held the instance stays, and the connect that follows reuses it. A list that leaves
  // for good while an item is held keeps its instance: the price of that guard.
  disconnect () {
    this.element.removeEventListener('keydown', this.onKeydown)
    if (!this.sortable || this.sortable.constructor.dragged) return

    this.sortable.destroy()
    this.sortable = null
  }

  // Keyboard alternative to the drag (#1028, WCAG 2.1.1): each direct item
  // becomes focusable. ArrowUp/ArrowDown moves the focused item one slot, and
  // ArrowLeft/ArrowRight takes it to the end of the previous/next list of its
  // group — persisting and dispatching exactly like a drop. Arrows only act when
  // the ITEM ELEMENT itself has focus, so nested inputs and selects keep their
  // own arrow behaviour.
  setupKeyboardReordering () {
    if (this.disabledValue) return

    this.items().forEach((item) => {
      if (!item.hasAttribute('tabindex')) item.setAttribute('tabindex', '0')
    })
    this.element.addEventListener('keydown', this.onKeydown)
  }

  onKeydown = (event) => {
    // An item that left a nested list for an ancestor one is the ancestor's own item by the time
    // the same keydown bubbles up to it, and would move a second time.
    if (event.defaultPrevented) return
    // Alt or Cmd with Left/Right is the browser's Back and Forward, and Cmd with Up/Down jumps to
    // an end of the page: a chord is someone else's shortcut, never a move.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    const item = event.target
    if (!item.classList || !item.classList.contains('sortable-item')) return
    if (item.parentElement !== this.element) return

    const destination = this.keyboardDestination(event.key, item)
    if (!destination) return

    event.preventDefault()

    const oldIndex = this.items().indexOf(item)
    const anchor = anchorOf(item)
    const failuresBefore = failuresOf(item)
    destination.list.insertBefore(item, destination.before)
    // Moving the element took the focus off it.
    item.focus()

    this.moved({
      item,
      from: this.element,
      to: destination.list,
      oldIndex,
      newIndex: itemsOf(destination.list).indexOf(item),
      anchor,
      failuresBefore
    })
  }

  // The list an arrow takes the item to, and the sibling it goes before (null: the end), or
  // nothing when the item stays where it is.
  keyboardDestination (key, item) {
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      const up = key === 'ArrowUp'
      const sibling = up ? item.previousElementSibling : item.nextElementSibling
      if (!sibling || !sibling.classList.contains('sortable-item')) return null

      return { list: this.element, before: up ? sibling : sibling.nextElementSibling }
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (!this.canLeave(item)) return null

      const list = this.nearestEnabledList(item, key === 'ArrowLeft' ? -1 : 1)
      return list ? { list, before: null } : null
    }

    return null
  }

  // The nearest list of the group before or after this one in document order that takes items. A
  // disabled list in between is passed over, as a drag crosses it on its way to the next one; this
  // one is where the count starts (a disabled list never listens). Read off the attributes: a list
  // whose controller has not connected yet is still on the board. Never one inside the item, which
  // travels with it, nor one the page does not show (`display: none`, a tab that is not open), out
  // of a pointer's reach even when another board shares the group name.
  nearestEnabledList (item, step) {
    if (!this.groupNameValue) return null

    const lists = Array.from(document.querySelectorAll(`[data-controller~="${this.identifier}"]`))
      .filter((list) => list.getAttribute(`data-${this.identifier}-group-name-value`) === this.groupNameValue)
      .filter((list) => list === this.element || (this.canEnter(list) && isShown(list) && !item.contains(list)))
    const index = lists.indexOf(this.element)
    return index < 0 ? null : lists[index + step] ?? null
  }

  // The keyboard goes around SortableJS, so the rules a drag meets there are checked here: the
  // list's `pull` and the item's own (onMove) on the way out, and a disabled list on the way in.
  canLeave (item) {
    return this.pullValue && item.dataset.sortableItemPull !== 'false'
  }

  // Read the way Stimulus reads the list's own `disabled` value, which is what turns SortableJS
  // off there: only "false" and "0" leave a hand-written attribute enabled.
  canEnter (list) {
    const disabled = list.getAttribute(`data-${this.identifier}-disabled-value`)
    return disabled === null || disabled === '0' || disabled.toLowerCase() === 'false'
  }

  items () {
    return itemsOf(this.element)
  }

  // SortableJS holds the item from the press, before any drag starts, to the release, and calls
  // onEnd once the item is in its new place. Where it was is read at the press, and so are the
  // failures of its saves: a refusal that lands while the item is held waits for the release
  // (see save), and the drop the hold ends in, made under one failure less, is never sent.
  onChoose = ({ item }) => {
    // A way back still waiting here was left by a hold that SortableJS's destroy() ended, which
    // fires neither callback below (see disconnect): it goes before the press reads the item.
    this.release(item)
    this.pickedUp = { anchor: anchorOf(item), failuresBefore: failuresOf(item) }
  }

  // A press let go without a drag gets no onEnd.
  onUnchoose = ({ item }) => {
    if (!this.sortable.constructor.active) this.release(item)
  }

  // What the press read goes into the move before another press can replace it, and only once: a
  // later path that forgets its own anchor gets none, and its failed move stays put, instead of
  // going back to where an old drag started.
  onEnd = ({ item, from, to, oldIndex, newIndex }) => {
    const pickedUp = this.pickedUp
    this.pickedUp = undefined
    this.moved({ item, from, to, oldIndex, newIndex, ...pickedUp })
    // After the drop is reported: a board that counts by difference counts the drop SortableJS
    // reports, then the way back from where it landed.
    this.release(item)
  }

  // The item is let go: a refusal that came in while it was held puts it back now.
  release (item) {
    letGo(item)?.catch((error) => window.reportError(error))
  }

  // The item has moved, and the server only confirms. `anchor` is where it was and
  // `failuresBefore` the failures of its saves when it was taken: the keyboard reads both right
  // before it moves the item, a drag at the press.
  moved ({ item, from, to, oldIndex, newIndex, anchor, failuresBefore }) {
    const toListId = to.dataset.sortableListListIdValue || ''

    this.dispatch('end', {
      prefix: EVENT_PREFIX,
      // `order` is the *source* list: SortableJS fires onEnd on the instance the
      // item left, so a listener that needs the destination has to read `to`.
      // That is why the moved element and both lists travel with the event.
      // `?.` guards the keyboard path racing SortableJS's async import.
      detail: { order: this.sortable?.toArray() ?? [], toListId, item, from, to, oldIndex, newIndex }
    })

    const url = item.dataset.sortableUpdateUrl
    if (!url) return

    const move = {
      item,
      from,
      to,
      anchor,
      url,
      body: this.moveParams(item, newIndex, toListId),
      failuresBefore
    }
    markPending(item, +1)
    // The queue runs the next save past one that throws, and that keeps the error to itself: a
    // bug in a save is reported like any uncaught error instead of vanishing.
    enqueue(this.groupNameValue || this.element, () => this.save(move))
      .catch((error) => window.reportError(error))
  }

  // Read at the drop: by the time the save goes out, a later drop may have moved the neighbours.
  moveParams (item, newIndex, toListId) {
    const data = new FormData()
    data.append(this.paramName(this.positionParamNameValue), newIndex + 1)
    data.append(this.paramName(this.listParamNameValue), toListId)

    if (item.dataset.sortableItemId) {
      const { afterId, beforeId } = neighborIds(item)
      data.append(this.paramName('after_id'), afterId)
      data.append(this.paramName('before_id'), beforeId)
    }
    return data
  }

  paramName (name) {
    return this.resourceNameValue ? `${this.resourceNameValue}[${name}]` : name
  }

  async save (move) {
    const { item } = move
    try {
      // An earlier move of this item failed while this one waited: putting the item back where
      // it was before that one undid this move too, and the server never saw either.
      if (failuresOf(item) > move.failuresBefore) return

      const hadFocus = hasFocusIn(item)
      const response = await this.send(move)
      if (this.succeeded(response)) {
        if (hadFocus) await this.restoreFocus(item, response)
        return
      }

      recordFailure(item)
      // Picked up again while this save was out (onChoose). Put back now, it would jump from
      // under the pointer, and the drop SortableJS reports at the release would start from the
      // list the drag began in, which the item had left: a board's counts would end off by one.
      // It goes back once it is let go, from where that drop left it.
      if (this.sortable?.constructor.dragged === item) {
        putBackAfterLetGo(item, () => this.revert(move, response))
      } else {
        await this.revert(move, response)
      }
    } finally {
      markPending(item, -1)
    }
  }

  // A network error or the timeout leaves no response, and the move goes back like a refusal.
  //
  // The signal is built outside the `try`: Safari 15.4 to 15.6 lack AbortSignal.timeout, and
  // inside it every drop there would go back without a request. There the save has no timeout.
  async send ({ url, body }) {
    const signal = window.AbortSignal.timeout?.(SAVE_TIMEOUT_MS)
    try {
      return await patch(url, { body, responseKind: this.requestResponseKind, signal })
    } catch {
      return null
    }
  }

  // fetch follows a redirect on its own, so a session that expired mid-drag answers with the
  // sign-in page: a 200 that saved nothing. A list that asks for a turbo-stream is not
  // redirected when the save works; one that asks for HTML may be, back to its page.
  succeeded (response) {
    if (!response?.ok) return false
    return !(response.redirected && this.requestResponseKind === 'turbo-stream')
  }

  // Runs before Turbo applies a stream the refusal brought (see restoreFocus), so a stream that
  // replaces the item by id puts the server's version where the item went back to. Not when the
  // refusal came while the item was held: by the release the stream is in.
  //
  // `to` is the list the item is taken out of now. When later moves of the item went back with
  // this one, that is not this move's destination, and a listener that counts by difference
  // (a column's card count) needs the list that actually loses the item.
  async revert (move, response) {
    const { item, from, anchor } = move
    const to = item.parentElement ?? move.to
    const hadFocus = hasFocusIn(item)

    restore(item, anchor)
    this.dispatch('revert', {
      prefix: EVENT_PREFIX,
      detail: { item, from, to, status: response?.statusCode ?? 0 }
    })

    // A server that refused with a turbo-stream of its own already said why, and a generic toast
    // on top would bury it.
    if (!(await streamShown(response))) this.showDefaultToast()
    if (hadFocus) await this.restoreFocus(item, response)
  }

  // Without the container there is no toast; the item still goes back and the event still fires.
  showDefaultToast () {
    const container = document.getElementById(TOAST_CONTAINER_ID)
    if (!container || !this.failureToast) return

    container.append(this.failureToast.content.cloneNode(true))
  }

  // Putting the item back, or a turbo-stream replacing it, drops the focus on <body>, and a
  // keyboard user would start over from the top of the page. Focus the user already took
  // elsewhere stays there. Focus that was on something inside the item, a link in a card, comes
  // back to the item itself: in a replacement that link is another element.
  //
  // Turbo 8 applies a stream on the repaint after request.js resolves `patch` (StreamElement
  // awaits nextRepaint), so until then the item looks untouched. Turbo puts the focus back on an
  // element with an id; this finds the one without, by the record it shows.
  async restoreFocus (item, response) {
    if (response?.isTurboStream) await nextRepaint()

    const focused = document.activeElement
    if (focused && focused !== document.body) return

    const target = item.isConnected ? item : replacementOf(item)
    target?.focus()
  }

  // A host that writes the attribute by hand may spell it `turbo_stream`; request.js
  // only recognises `turbo-stream`, and anything else goes out with `Accept: */*` (#1730).
  get requestResponseKind () {
    return this.responseKindValue.replace(/_/g, '-')
  }

  onMove = (event, _originalEvent) => {
    const itemPullDisabled = event.dragged.dataset.sortableItemPull === 'false'

    if (itemPullDisabled && this.itemChangedSortableList(event)) {
      return false
    }
  }

  itemChangedSortableList = event => {
    return (
      event.to.dataset.sortableListListIdValue !==
      event.from.dataset.sortableListListIdValue
    )
  }
}

function itemsOf (list) {
  return Array.from(list.querySelectorAll(':scope > .sortable-item'))
}

// An element the page does not render, itself or through an ancestor, has no box at all.
function isShown (element) {
  return element.getClientRects().length > 0
}

// The component renders it right before the list, never inside: a child would be one more item
// to drag and to count.
function failureToastOf (list) {
  const sibling = list.previousElementSibling
  return sibling?.matches('template[data-sortable-list-failure-toast]') ? sibling : null
}

// Whether the refusal reached the page as a stream. request.js renders one only on a 2xx or a 422
// (0.0.9 to 0.0.13), and Rails' `head` on a turbo-stream request answers with the stream's
// content type and no body: neither one showed the user anything.
async function streamShown (response) {
  if (!response?.isTurboStream) return false
  if (!response.ok && !response.unprocessableEntity) return false

  try {
    return (await response.text).trim() !== ''
  } catch {
    return false
  }
}

// On the item or on something inside it, a link in a card: moving the item drops either.
function hasFocusIn (item) {
  return item.contains(document.activeElement)
}

// The element a turbo-stream put in the place of `item`, found by the record it shows.
function replacementOf (item) {
  const id = item.dataset.sortableItemId
  return id ? document.querySelector(`[data-sortable-item-id="${window.CSS.escape(id)}"]`) : null
}

// aria-busy holds while any save of the item is pending: a second drop of the item waits behind
// the first, and the first one settling must not clear the mark for both.
function markPending (item, change) {
  if (countPending(item, change) > 0) item.setAttribute('aria-busy', 'true')
  else item.removeAttribute('aria-busy')
}

// Turbo's own wait before it applies a stream: a frame, or a task while the page is hidden and
// frames stop.
function nextRepaint () {
  return new Promise((resolve) => {
    if (document.visibilityState === 'hidden') setTimeout(resolve, 0)
    else window.requestAnimationFrame(() => resolve())
  })
}
