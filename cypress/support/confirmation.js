// For the specs of a move the server only confirms: sortable-list.cy.js and kanban-board.cy.js.

// Answers when the test releases it, at the step the test names. A fixed delay races the steps
// the test takes meanwhile, and on a slow runner the answer lands before them. `answer` does the
// answering: `req.reply(…)` for a stub, `req.continue()` for the dummy's own answer.
export const hold = (route, answer, alias) => {
  let release
  const released = new Promise((resolve) => { release = resolve })
  cy.intercept(route, (req) => released.then(() => answer(req))).as(alias)
  return () => release()
}

// For the checks made while a reply is held. Cypress fails a held request at its
// defaultCommandTimeout (4 s), the same time a failing check gives up at: this one gives up
// first, so the failure names the check, not the hold.
export const WHILE_HELD = { timeout: 2500 }

// Every toast the page showed, kept after it closed: a toast closes itself at 3 s, inside the
// 4 s Cypress retries for, so a count of the toasts on the page misses one that came and went.
export const recordToasts = (alias = 'toastsShown') => cy.get('#toast-notifications').then(($container) => {
  const shown = []
  const observer = new $container[0].ownerDocument.defaultView.MutationObserver((records) => {
    records.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
      if (node.nodeType === 1) shown.push(node.textContent.replace(/\s+/g, ' ').trim())
    }))
  })
  observer.observe($container[0], { childList: true })
  cy.wrap(shown).as(alias)
})

// Every `bali:sortable-list:end` the page dispatched, in order, as `@ends`.
export const recordEnds = () => cy.document().then((doc) => {
  const ends = []
  doc.addEventListener('bali:sortable-list:end', (e) => ends.push(e.detail))
  cy.wrap(ends).as('ends')
})

export const bodyOf = (request) => typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)

// A touch pointer drives SortableJS's fallback drag, the one synthetic events can finish (see
// kanban-board.cy.js). The pointer lets go over the lower part of the item `onto`, and the
// dragged item lands after it.
export const drag = (id, onto) => carry(id, onto).then(({ drop }) => drop())

// The same drag up to the point of letting go, for a test that acts while the item is held: it
// yields `drop`, which lets go where the pointer is.
export const carry = (id, onto) => cy.window().then((win) => {
  const dragged = win.document.querySelector(`[data-sortable-item-id="${id}"]`)
  const target = win.document.querySelector(`[data-sortable-item-id="${onto}"]`)
  const sleep = (ms) => new win.Promise((resolve) => win.setTimeout(resolve, ms))
  const pointer = (type, el, x, y) => el.dispatchEvent(new win.PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 1
  }))
  const from = dragged.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  const x = from.x + from.width / 2
  const y = to.y + to.height * 0.8

  pointer('pointerdown', dragged, x, from.y + from.height / 2)
  return sleep(150)
    .then(() => { pointer('pointermove', win.document, x + 10, from.y + from.height); return sleep(150) })
    .then(() => { pointer('pointermove', win.document, to.x + to.width / 2, y); return sleep(200) })
    .then(() => ({ drop: () => pointer('pointerup', win.document, to.x + to.width / 2, y) }))
})
