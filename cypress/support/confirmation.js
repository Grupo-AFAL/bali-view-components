// For the specs of a move the server only confirms: sortable-list.cy.js and kanban-board.cy.js
// (expectTemplatesInert also serves kanban-surfaces.cy.js).

// SortableJS arrives through a dynamic import inside the controller's connect(), so "the page
// rendered" does not mean "drag is wired". It stamps its instance on each list element under an
// expando key that starts with "Sortable": the only readiness signal the DOM gives.
export const waitForSortable = (selector) => cy.get(selector).should(($lists) => {
  $lists.each((_, list) => {
    expect(Object.keys(list).some((key) => key.startsWith('Sortable')), 'SortableJS initialized').to.equal(true)
  })
})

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
export const recordToasts = () => cy.get('#toast-notifications').then(($container) => {
  const shown = []
  const observer = new $container[0].ownerDocument.defaultView.MutationObserver((records) => {
    records.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
      if (node.nodeType === 1) shown.push(node.textContent.replace(/\s+/g, ' ').trim())
    }))
  })
  observer.observe($container[0], { childList: true })
  cy.wrap(shown).as('toastsShown')
})

// The `detail` of every `eventName` the page dispatched, in order, as `@alias`.
export const recordEvents = (eventName, alias) => cy.document().then((doc) => {
  const details = []
  doc.addEventListener(eventName, (e) => details.push(e.detail))
  cy.wrap(details).as(alias)
})

export const recordEnds = () => recordEvents('bali:sortable-list:end', 'ends')

// The fields of a multipart request, by name: `{ 'task[position]': '2', 'task[after_id]': '' }`. A
// field sent with no value is '' and one not sent is missing, and the two are not the same
// request.
export const fieldsOf = (request) => {
  const body = typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)
  const fields = {}
  for (const [, name, value] of body.matchAll(/name="([^"]+)"\r\n\r\n([\s\S]*?)\r\n--/g)) fields[name] = value
  return fields
}

// A touch pointer drives SortableJS's fallback drag, the one synthetic events can finish (see
// kanban-board.cy.js). The pointer lets go over the lower part of the item `onto`, and the
// dragged item lands after it. It yields once the item has settled: SortableJS ignores a press on
// an item still animating its drop (`animation: 150`).
export const drag = (id, onto) => carry(id, onto).then(({ drop }) => {
  drop()
  return cy.get(`[data-sortable-item-id="${id}"]`, WHILE_HELD)
    .should(($item) => expect($item[0].animated, 'drop animation over').not.to.be.ok)
})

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

// A <template> renders nothing, yet a parent's `space-y-*` or `:last-child` rule still counts it as
// a child. The boxes of `container`, of what it holds and of what follows it must be where they
// were once its templates are gone; margins are compared as well as the boxes, because one
// collapses into the next and can push nothing visible.
export const expectTemplatesInert = (container) => {
  const boxes = () => [container, ...container.children, container.nextElementSibling]
    .filter((el) => el && el.localName !== 'template')
    .map((el) => {
      const { top, bottom } = el.getBoundingClientRect()
      const { marginTop, marginBottom } = el.ownerDocument.defaultView.getComputedStyle(el)
      return { top, bottom, marginTop, marginBottom }
    })
  const withTemplates = boxes()

  container.querySelectorAll(':scope > template').forEach((template) => template.remove())

  expect(boxes()).to.deep.equal(withTemplates)
}
