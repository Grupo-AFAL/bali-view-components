import { WHILE_HELD, bodyOf, carry, drag, hold as holdRequest, recordToasts } from '../support/confirmation'

// #1028 — SortableList had no E2E spec (16 components with JS had no coverage;
// this is one of the highest-risk ones: reordering persists with a PATCH). Covers
// the mouse path (SortableJS) and the new keyboard alternative (WCAG 2.1.1):
// focus on the item + ArrowUp/ArrowDown move it one place and persist just like
// a drop.
describe('SortableList', () => {
  const items = () => cy.get('.sortable-list-component > .sortable-item')

  beforeEach(() => {
    cy.visit('/bali/sortable_list/default')
    cy.intercept('PATCH', '/sortable_list*', { statusCode: 200, body: '' }).as('reorder')
    items().should('have.length', 5)
  })

  describe('keyboard reordering (#1028)', () => {
    it('makes every item focusable', () => {
      items().each(($item) => {
        cy.wrap($item).should('have.attr', 'tabindex', '0')
      })
    })

    it('moves the focused item down with ArrowDown and persists like a drop', () => {
      items().first().should('contain.text', 'Item 1')

      items().first().focus().type('{downArrow}')

      items().eq(0).should('contain.text', 'Item 2')
      items().eq(1).should('contain.text', 'Item 1')
      // Focus travels with the item: the user can keep moving it.
      cy.focused().should('contain.text', 'Item 1')

      cy.wait('@reorder').its('request.url').should('match', /\/sortable_list/)
    })

    it('moves the focused item up with ArrowUp', () => {
      items().eq(2).should('contain.text', 'Item 3')

      items().eq(2).focus().type('{upArrow}')

      items().eq(1).should('contain.text', 'Item 3')
      cy.wait('@reorder')
    })

    it('does nothing at the edges', () => {
      items().first().focus().type('{upArrow}')
      items().last().focus().type('{downArrow}')

      items().eq(0).should('contain.text', 'Item 1')
      items().eq(4).should('contain.text', 'Item 5')
      cy.get('@reorder.all').should('have.length', 0)
    })

    it('announces the drop through the bali:sortable-list:end event', () => {
      cy.window().then((win) => {
        const seen = []
        win.document.addEventListener('bali:sortable-list:end', (e) => seen.push(e.detail))
        cy.wrap(seen).as('events')
      })

      items().first().focus().type('{downArrow}')

      cy.wait('@reorder')
      cy.get('@events').should((events) => {
        expect(events).to.have.length(1)
        expect(events[0].oldIndex).to.eq(0)
        expect(events[0].newIndex).to.eq(1)
      })
    })

    // `after_id` and `before_id` only travel with items that carry `data-sortable-item-id`: a list
    // without them sends what it sent before 3.32.
    it('sends only the position and the list when the items carry no id', () => {
      items().first().focus().type('{downArrow}')

      cy.wait('@reorder').then(({ request }) => {
        const body = typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)
        expect(body).to.match(/name="position"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="list_id"\r\n\r\n\r\n/)
        expect(body).not.to.match(/after_id|before_id/)
      })
    })

    it('leaves a disabled list inert', () => {
      cy.visit('/bali/sortable_list/default?disabled=true')
      items().should('have.length', 5)
      // No tabindex means no focus, and no focus means no keyboard: the disabled
      // list stays out of the tab order.
      items().each(($item) => {
        cy.wrap($item).should('not.have.attr', 'tabindex')
      })
    })
  })

  // ArrowLeft/ArrowRight take an item to the end of the previous/next list of its group, in
  // document order (kanban-board.cy.js covers the board). In `nested` the second list of the group
  // sits inside the root's last item.
  describe('keyboard across the lists of a group', () => {
    const root = '[data-sortable-list-list-id-value="root"]'
    const nested = '[data-sortable-list-list-id-value="item-5"]'
    const texts = (selector) => cy.get(`${selector} > .sortable-item`).then(($items) =>
      Cypress._.map($items, (el) => el.firstChild.textContent.trim()))

    beforeEach(() => {
      cy.visit('/bali/sortable_list/nested')
      cy.intercept('PATCH', '/sortable_list*', { statusCode: 204 }).as('move')
      cy.document().then((doc) => {
        const ends = []
        doc.addEventListener('bali:sortable-list:end', (e) => ends.push(e.detail))
        cy.wrap(ends).as('ends')
      })
    })

    // The next list of the group in document order is the one inside it: appending the item there
    // throws, and the arrow would fail on the page.
    it('never moves an item into a list nested inside it', () => {
      cy.get(`${root} > .sortable-item:has(${nested})`).focus().type('{rightArrow}')

      cy.get(`${root} > .sortable-item`).should('have.length', 6).last().find(nested).should('exist')
      cy.get('@ends').should('have.length', 0)

      cy.get(`${root} > .sortable-item`).first().focus().type('{rightArrow}')
      texts(nested).should('deep.equal', ['Nested Item 0', 'Nested Item 1', 'Nested Item 2', 'Nested Item 3', 'Nested Item 4', 'Item 0'])
      cy.wait('@move')
      cy.get('@ends').should('have.length', 1)
    })

    // Lists without a group do not trade items with a drag, nor with the arrows.
    it('moves nothing across lists without a group', () => {
      cy.get('.sortable-list-component').invoke('attr', 'data-sortable-list-group-name-value', '')

      cy.get(`${root} > .sortable-item`).first().focus().type('{rightArrow}')

      texts(nested).should('deep.equal', ['Nested Item 0', 'Nested Item 1', 'Nested Item 2', 'Nested Item 3', 'Nested Item 4'])
      cy.get('@ends').should('have.length', 0)
      cy.get(`${nested} > .sortable-item`).first().focus().type('{downArrow}')
      cy.wait('@move')
      cy.get('@move.all').should('have.length', 1)
      cy.get('@ends').should((ends) => {
        expect(ends).to.have.length(1)
        expect(ends[0].to.dataset.sortableListListIdValue, 'the control move').to.equal('item-5')
      })
    })

    // The keydown already went through the nested list when it reaches the root, where the item
    // has just landed: handled there again, it would go on to the list before the root.
    it('moves an item one list per arrow', () => {
      cy.get(root).then(($root) => {
        const before = $root[0].ownerDocument.createElement('div')
        before.dataset.controller = 'sortable-list'
        before.dataset.sortableListGroupNameValue = 'nested'
        before.dataset.sortableListListIdValue = 'before'
        $root[0].before(before)
      })

      cy.get(`${nested} > .sortable-item`).first().focus().type('{leftArrow}')

      cy.get(`${root} > .sortable-item`).last().should('contain.text', 'Nested Item 0')
      cy.get('[data-sortable-list-list-id-value="before"]').children().should('have.length', 0)
      cy.focused().should('contain.text', 'Nested Item 0')
      cy.wait('@move')
      cy.get('@ends').should((ends) => {
        expect(ends).to.have.length(1)
        expect(ends[0].from.dataset.sortableListListIdValue, 'from').to.equal('item-5')
        expect(ends[0].to.dataset.sortableListListIdValue, 'to').to.equal('root')
      })
    })
  })

  // A handle shows that it drags, except on an item whose move is saving: index.css gives that
  // item `cursor: progress`, and its handle inherits it.
  it('shows the grab cursor on a handle, and progress while its item saves', () => {
    const cursorOf = ($el) => $el[0].ownerDocument.defaultView.getComputedStyle($el[0]).cursor
    cy.visit('/bali/sortable_list/with_handle')

    cy.get('.sortable-item .handle').first().should(($handle) => expect(cursorOf($handle), 'idle').to.equal('grab'))
    items().first().invoke('attr', 'aria-busy', 'true')
    cy.get('.sortable-item .handle').first().should(($handle) => expect(cursorOf($handle), 'saving').to.equal('progress'))
    cy.get('.sortable-item .handle').eq(1).should(($handle) => expect(cursorOf($handle), 'another item').to.equal('grab'))
  })

  // A pointerdown is enough to make SortableJS hold an item (`.sortable-chosen`): the native
  // drag that follows is what Cypress cannot start (see below).
  describe('disconnect (#1409)', () => {
    const sortableOf = (list) => list.ownerDocument.defaultView.Stimulus
      .getControllerForElementAndIdentifier(list, 'sortable-list')?.sortable
    const press = { button: 0, pointerType: 'mouse', eventConstructor: 'PointerEvent' }

    beforeEach(() => {
      cy.get('.sortable-list-component').should(($lists) => {
        $lists.each((_, list) => expect(sortableOf(list)).to.exist)
      })
    })

    it('destroys its Sortable when the list leaves the page', () => {
      cy.get('.sortable-list-component').then(($list) => {
        const Sortable = sortableOf($list[0]).constructor
        $list[0].remove()
        cy.wrap($list[0]).should((list) => expect(Sortable.get(list)).to.equal(null))
      })
    })

    it('builds a new one when the list comes back', () => {
      cy.get('.sortable-list-component').then(($list) => {
        const list = $list[0]
        const parent = list.parentNode
        const Sortable = sortableOf(list).constructor
        list.remove()
        cy.wrap(list).should((l) => expect(Sortable.get(l)).to.equal(null)).then(() => parent.append(list))
        cy.wrap(list).should((l) => {
          expect(Sortable.get(l)).to.be.an('object')
          expect(sortableOf(l)).to.equal(Sortable.get(l))
        })
      })
    })

    // SortableJS moves the item it drags, and a list nested in that item disconnects and
    // connects again on every move: destroying it then would let go of the item.
    it('keeps holding an item whose nested list moves with it', () => {
      const root = '[data-sortable-list-list-id-value="root"]'
      const holder = `${root} > .sortable-item:has([data-sortable-list-list-id-value="item-5"])`
      cy.visit('/bali/sortable_list/nested')
      cy.get('.sortable-list-component').should('have.length', 2).and(($lists) => {
        $lists.each((_, list) => expect(sortableOf(list)).to.exist)
      })

      cy.get(`${holder} > p`).trigger('pointerdown', press)
      cy.get(holder).should('have.class', 'sortable-chosen').then(($item) => {
        $item[0].parentNode.insertBefore($item[0], $item[0].previousElementSibling)
      })
      // Without it the disconnect may not have run by the pointerup (docs/reference/testing-traps.md).
      cy.wait(0)
      cy.document().trigger('pointerup', press)

      cy.get(holder).should('not.have.class', 'sortable-chosen')
    })
  })

  // The item moves at once and the server only confirms. Two lists of one group whose items carry
  // ids, `response_kind: :turbo_stream`, and a #toast-notifications on the page.
  describe('confirmation', () => {
    const item = (id, options) => cy.get(`[data-sortable-item-id="${id}"]`, options)
    const list = (id) => `[data-sortable-list-list-id-value="${id}"]`
    const expectIds = (listId, ids, options) => cy.get(`${list(listId)} > .sortable-item`, options).should(($items) => {
      expect(Cypress._.map($items, (el) => el.dataset.sortableItemId), listId).to.deep.equal(ids)
    })
    const toasts = () => cy.get('#toast-notifications > *')
    const save = (response, alias = 'save') =>
      cy.intercept({ method: 'PATCH', pathname: '/sortable_list' }, response).as(alias)
    const style = (el) => el.ownerDocument.defaultView.getComputedStyle(el)
    const DEFAULT_TOAST = "Couldn't save the move"
    const hold = (response, alias = 'save') =>
      holdRequest({ method: 'PATCH', pathname: '/sortable_list' }, (req) => req.reply(response), alias)

    beforeEach(() => {
      cy.visit('/bali/sortable_list/confirmation')
      cy.get('.sortable-list-component').should(($lists) => {
        $lists.each((_, el) => {
          expect(Object.keys(el).some((key) => key.startsWith('Sortable')), 'SortableJS initialized').to.equal(true)
        })
      })
      cy.window().then((win) => {
        const reverts = []
        win.document.addEventListener('bali:sortable-list:revert', (e) => reverts.push(e.detail))
        cy.wrap(reverts).as('reverts')
      })
      recordToasts()
    })

    it('keeps the move and clears aria-busy on 204', () => {
      const release = hold({ statusCode: 204 })

      item(1).focus().type('{downArrow}')

      item(1, WHILE_HELD).should('have.attr', 'aria-busy', 'true')
      item(1, WHILE_HELD).should(($item) => expect(style($item[0]).cursor, 'cursor while saving').to.equal('progress'))
      item(1, WHILE_HELD).should(($item) => expect(Number(style($item[0]).opacity), 'dimmed while saving').to.be.closeTo(0.6, 0.01))
      cy.then(release)
      cy.wait('@save').its('request.headers.accept').should('contain', 'text/vnd.turbo-stream.html')
      item(1).should('not.have.attr', 'aria-busy')
      item(1).should(($item) => expect(style($item[0]).opacity, 'opacity once saved').to.equal('1'))
      item(1).should(($item) => expect(style($item[0]).cursor, 'cursor once saved').to.equal('grab'))
      expectIds('todo', ['2', '1', '3'])
      cy.get('@toastsShown').should('deep.equal', [])
      cy.get('@reverts').should('have.length', 0)
    })

    it('puts the item back and shows the default toast on 422 without a stream', () => {
      save({ statusCode: 422, body: '' })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      toasts().should('have.class', 'alert-error')
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].status).to.equal(422)
        expect(reverts[0].item.dataset.sortableItemId).to.equal('1')
        expect(reverts[0].from.dataset.sortableListListIdValue).to.equal('todo')
        expect(reverts[0].to.dataset.sortableListListIdValue).to.equal('todo')
      })
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      // Putting it back took it out of the page for an instant, and that drops the focus.
      cy.focused().should('have.attr', 'data-sortable-item-id', '1')
    })

    // The anchor of a drag is taken when SortableJS starts it: by onEnd the item is already in the
    // other list.
    it('puts a dragged item back in the list it left', () => {
      save({ statusCode: 422, body: '' })

      drag(2, 5)

      cy.wait('@save').then(({ request }) => {
        expect(bodyOf(request)).to.match(/name="task\[list_id\]"\r\n\r\ndone\r\n/)
      })
      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].from.dataset.sortableListListIdValue).to.equal('todo')
        expect(reverts[0].to.dataset.sortableListListIdValue).to.equal('done')
      })
    })

    // The arrow takes its anchor before it moves the item: by onEnd the item sits in the other list.
    it('puts an item the arrow took to the next list back where it was, with the focus', () => {
      save({ statusCode: 422, body: '' })

      item(2).focus().type('{rightArrow}')

      cy.wait('@save').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[list_id\]"\r\n\r\ndone\r\n/)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n3\r\n/)
        expect(body).to.match(/name="task\[after_id\]"\r\n\r\n5\r\n/)
        expect(body).to.match(/name="task\[before_id\]"\r\n\r\n\r\n/)
      })
      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      item(2).should('not.have.attr', 'aria-busy')
      cy.focused().should('have.attr', 'data-sortable-item-id', '2')
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].from.dataset.sortableListListIdValue, 'from').to.equal('todo')
        expect(reverts[0].to.dataset.sortableListListIdValue, 'to').to.equal('done')
      })
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
    })

    // The move to the second list fails while the move back waits behind it: the item goes back
    // from the first list, where it is now, not from the one the failed move had taken it to. A
    // column counting by difference needs the list that actually loses the item.
    it('reports the list the item leaves when queued moves go back with it', () => {
      const release = hold({ statusCode: 422, body: '' })

      drag(2, 5)
      expectIds('done', ['4', '5', '2'], WHILE_HELD)
      // SortableJS ignores a press on an item still animating its drop (`animation: 150`).
      item(2, WHILE_HELD).should(($item) => expect($item[0].animated, 'drop animation over').not.to.be.ok)
      drag(2, 1)
      cy.get(`${list('todo')} > [data-sortable-item-id="2"]`, WHILE_HELD).should('exist')
      cy.then(release)

      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      item(2).should('not.have.attr', 'aria-busy')
      cy.get('@save.all').should('have.length', 1)
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].from.dataset.sortableListListIdValue, 'from').to.equal('todo')
        expect(reverts[0].to.dataset.sortableListListIdValue, 'to').to.equal('todo')
      })
    })

    // The refusal lands while the user carries the item again. Put back then, it would leave the
    // pointer for the list it came from, and the drop that follows would be counted from a list it
    // had already left, then sent. It goes back once it is let go, and that drop is never sent.
    it('puts a refused item back once the drag that holds it ends, and drops that drag', () => {
      const release = hold({ statusCode: 422, body: '' })

      drag(2, 5)
      expectIds('done', ['4', '5', '2'], WHILE_HELD)
      item(2, WHILE_HELD).should(($item) => expect($item[0].animated, 'drop animation over').not.to.be.ok)
      carry(2, 3).then(({ drop }) => {
        expectIds('todo', ['1', '3', '2'], WHILE_HELD)
        cy.then(release)
        cy.wait('@save')
        // The refusal is in: the move it settled is no longer pending, and nothing moved.
        item(2).should('not.have.attr', 'aria-busy')
        expectIds('todo', ['1', '3', '2'])
        cy.get('@reverts').should('have.length', 0)
        cy.get('@toastsShown').should('deep.equal', [])
        cy.then(drop)
      })

      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      // The drop's own save settled too: had it gone out, it would be counted by now.
      item(2).should('not.have.attr', 'aria-busy')
      cy.get('@save.all').should('have.length', 1)
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].from.dataset.sortableListListIdValue, 'from').to.equal('todo')
        expect(reverts[0].to.dataset.sortableListListIdValue, 'to: where the drop left it').to.equal('todo')
      })
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
    })

    // A press that never becomes a drag holds the item too, and lets it go with no drop at all.
    it('puts a refused item back once a press on it ends without a drag', () => {
      const release = hold({ statusCode: 422, body: '' })
      const press = { button: 0, pointerType: 'mouse', eventConstructor: 'PointerEvent' }

      drag(2, 5)
      expectIds('done', ['4', '5', '2'], WHILE_HELD)
      item(2, WHILE_HELD).should(($item) => expect($item[0].animated, 'drop animation over').not.to.be.ok)
      item(2, WHILE_HELD).trigger('pointerdown', press)
      item(2, WHILE_HELD).should('have.class', 'sortable-chosen')
      cy.then(release)
      cy.wait('@save')
      item(2).should('not.have.attr', 'aria-busy')
      expectIds('done', ['4', '5', '2'])
      cy.get('@reverts').should('have.length', 0)
      cy.document().trigger('pointerup', press)

      item(2).should('not.have.class', 'sortable-chosen')
      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      cy.get('@save.all').should('have.length', 1)
      cy.get('@reverts').should('have.length', 1)
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
    })

    // SortableJS's destroy(), on any Sortable of the page, ends a hold without a release: the
    // refused item goes back the next time it is picked up, before that press reads where it is.
    it('puts a refused item back when it is picked up again after a hold that never ended', () => {
      const release = hold({ statusCode: 422, body: '' })
      const press = { button: 0, pointerType: 'mouse', eventConstructor: 'PointerEvent' }

      drag(2, 5)
      expectIds('done', ['4', '5', '2'], WHILE_HELD)
      item(2, WHILE_HELD).should(($item) => expect($item[0].animated, 'drop animation over').not.to.be.ok)
      item(2, WHILE_HELD).trigger('pointerdown', press)
      cy.then(release)
      cy.wait('@save')
      item(2).should('not.have.attr', 'aria-busy')
      cy.get(list('done')).then(($list) => {
        const Sortable = $list[0].ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier($list[0], 'sortable-list').sortable.constructor
        new Sortable($list[0].ownerDocument.createElement('div')).destroy()
      })
      cy.document().trigger('pointerup', press)
      expectIds('done', ['4', '5', '2'])
      cy.get('@reverts').should('have.length', 0)

      item(2).trigger('pointerdown', press)

      expectIds('todo', ['1', '2', '3'])
      expectIds('done', ['4', '5'])
      cy.get('@reverts').should('have.length', 1)
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      cy.document().trigger('pointerup', press)
      cy.get('@save.all').should('have.length', 1)
    })

    it("shows only the server's toast when the 422 brings a turbo-stream", () => {
      save({
        statusCode: 422,
        headers: { 'content-type': 'text/vnd.turbo-stream.html; charset=utf-8' },
        body: '<turbo-stream action="append" target="toast-notifications"><template>' +
          '<div class="alert" data-testid="server-toast">Task 1 is locked</div></template></turbo-stream>'
      })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      cy.get('@reverts').should('have.length', 1)
      expectIds('todo', ['1', '2', '3'])
      cy.get('[data-testid="server-toast"]').should('exist')
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', ['Task 1 is locked'])
    })

    // Rails' `head :unprocessable_content` on a turbo-stream request answers with the stream's
    // content type and no body: the server said nothing, so the default toast does.
    it('shows the default toast when the refusal is an empty turbo-stream', () => {
      save({ statusCode: 422, headers: { 'content-type': 'text/vnd.turbo-stream.html' }, body: '' })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
    })

    // request.js renders a stream only on a 2xx or a 422: this one never reaches the page.
    it('shows the default toast when request.js leaves the stream unrendered', () => {
      save({
        statusCode: 403,
        headers: { 'content-type': 'text/vnd.turbo-stream.html; charset=utf-8' },
        body: '<turbo-stream action="append" target="toast-notifications"><template>' +
          '<div class="alert" data-testid="server-toast">Not yours</div></template></turbo-stream>'
      })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      cy.get('[data-testid="server-toast"]').should('not.exist')
    })

    it('reverts on a network error (forceNetworkError)', () => {
      save({ forceNetworkError: true })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].status).to.equal(0)
      })
    })

    // A session that expired mid-drag: fetch follows the redirect to the sign-in page and gets a
    // 200 that saved nothing. A 303 is what turns the PATCH into the GET a sign-in page answers.
    it('treats a redirected 200 as a failure for turbo-stream', () => {
      save((req) => req.redirect('/session_expired', 303))
      cy.intercept({ method: 'GET', pathname: '/session_expired' }, {
        statusCode: 200, headers: { 'content-type': 'text/html' }, body: '<p>Sign in</p>'
      }).as('signIn')

      item(1).focus().type('{downArrow}')

      cy.wait('@signIn')
      expectIds('todo', ['1', '2', '3'])
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].status, 'the redirected answer').to.equal(200)
      })
    })

    it('sends one PATCH and lands back at the start when the first of two queued moves of the same item fails', () => {
      const release = hold({ statusCode: 422, body: '' })

      item(1).focus().type('{downArrow}{downArrow}')

      expectIds('todo', ['2', '3', '1'], WHILE_HELD)
      cy.then(release)
      cy.wait('@save')
      expectIds('todo', ['1', '2', '3'])
      // Both moves settled: had the second gone out, it would be counted by now.
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@save.all').should('have.length', 1)
      cy.get('@reverts').should('have.length', 1)
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])

      // Only the moves queued before the failure are dropped: the next one is saved.
      save({ statusCode: 204 }, 'retry')
      item(1).focus().type('{downArrow}')
      cy.wait('@retry')
      item(1).should('not.have.attr', 'aria-busy')
      expectIds('todo', ['2', '1', '3'])
    })

    // A broadcast or a refresh replaced the board while the save was in flight. The list is off
    // the page when the refusal arrives: its events reach no listener on the document, and
    // restore leaves it as it was, the item still where the drop put it.
    it('does not throw when the list is removed while the PATCH is in flight', () => {
      const release = hold({ statusCode: 422, body: '' })
      const heard = []
      let removed

      item(1).focus().type('{downArrow}')
      cy.get(list('todo'), WHILE_HELD).then(($list) => {
        removed = $list[0]
        removed.addEventListener('bali:sortable-list:revert', (e) => heard.push(e.detail.item.isConnected))
        removed.remove()
      })
      cy.then(release)

      cy.wait('@save')
      cy.wrap(heard).should('deep.equal', [false])
      cy.then(() => {
        const ids = Cypress._.map(removed.querySelectorAll(':scope > .sortable-item'), (el) => el.dataset.sortableItemId)
        expect(ids, 'the removed list').to.deep.equal(['2', '1', '3'])
      })
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      item(1).should('not.exist')

      // The queue of the group kept going.
      save({ statusCode: 204 }, 'next')
      item(4).focus().type('{downArrow}')
      cy.wait('@next')
      expectIds('done', ['5', '4'])
    })

    // The 20 s timeout, without waiting 20 s: the signal the save gets is already aborted.
    it('puts the item back when the save times out', () => {
      save({ statusCode: 204 })
      cy.window().then((win) => {
        cy.stub(win.AbortSignal, 'timeout').callsFake(() => win.AbortSignal.abort()).as('signalTimeout')
      })

      item(1).focus().type('{downArrow}')

      expectIds('todo', ['1', '2', '3'])
      item(1).should('not.have.attr', 'aria-busy')
      cy.get('@signalTimeout').should('have.been.calledOnceWith', 20000)
      cy.get('@save.all').should('have.length', 0)
      cy.get('@toastsShown').should('deep.equal', [DEFAULT_TOAST])
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].status).to.equal(0)
      })
    })

    // Safari 15.4 to 15.6 have no AbortSignal.timeout: there the save goes out without one.
    it('saves without a timeout where the browser has none', () => {
      save({ statusCode: 204 })
      cy.window().then((win) => { win.AbortSignal.timeout = undefined })

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      item(1).should('not.have.attr', 'aria-busy')
      expectIds('todo', ['2', '1', '3'])
      cy.get('@reverts').should('have.length', 0)
      cy.get('@toastsShown').should('deep.equal', [])
    })

    // A page without the toast stack: nothing shows the failure, and the item still goes back.
    it('puts the item back and fires the event on a page without #toast-notifications', () => {
      save({ statusCode: 422, body: '' })
      cy.get('#toast-notifications').then(($container) => $container.remove())

      item(1).focus().type('{downArrow}')

      cy.wait('@save')
      item(1).should('not.have.attr', 'aria-busy')
      expectIds('todo', ['1', '2', '3'])
      cy.get('@reverts').should((reverts) => {
        expect(reverts).to.have.length(1)
        expect(reverts[0].status).to.equal(422)
      })
      cy.get('.alert').should('not.exist')
      // The save got past the toast it had nowhere to show, to the focus it gives back.
      cy.focused().should('have.attr', 'data-sortable-item-id', '1')
    })

    it('sends after_id and before_id from the visible neighbours', () => {
      save({ statusCode: 204 })

      item(1).focus().type('{downArrow}')
      cy.wait('@save').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="task\[list_id\]"\r\n\r\ntodo\r\n/)
        expect(body).to.match(/name="task\[after_id\]"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="task\[before_id\]"\r\n\r\n3\r\n/)
      })

      // At the top there is nothing before it.
      item(3).focus().type('{upArrow}{upArrow}')
      cy.wait('@save')
      cy.wait('@save').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[after_id\]"\r\n\r\n\r\n/)
        expect(body).to.match(/name="task\[before_id\]"\r\n\r\n2\r\n/)
      })
    })

    // The server re-rendered the list it saved into. Turbo gives the focus back to an element with
    // an id; these items have none, and the keyboard user would be left on <body>.
    it('gives the focus to the item a turbo-stream put in its place', () => {
      const rendered = (id, text) => `<div class="sortable-item" tabindex="0" data-sortable-item-id="${id}" ` +
        `data-sortable-update-url="/sortable_list?item=${id}">${text}</div>`
      save({
        statusCode: 200,
        headers: { 'content-type': 'text/vnd.turbo-stream.html; charset=utf-8' },
        body: '<turbo-stream action="update" target="confirmation-todo"><template>' +
          rendered(1, 'Task 1') + rendered(3, 'Task 3') + rendered(2, 'Task 2, saved') +
          '</template></turbo-stream>'
      })

      item(2).focus().type('{downArrow}')

      cy.wait('@save')
      item(2).should('contain.text', 'Task 2, saved')
      cy.focused().should('contain.text', 'Task 2, saved')
    })

    // The user tabbed into a link inside the item while its save waited behind another one. The
    // item going back, or a stream putting a new one in its place, drops that focus on <body>: the
    // item takes it.
    describe('with the focus inside the item', () => {
      const withALink = (id) => item(id).then(($item) => {
        const link = $item[0].ownerDocument.createElement('a')
        link.href = '#details'
        link.textContent = 'Details'
        $item[0].append(link)
      })
      // Item 4's save holds the queue, so item 1's starts once the link has the focus.
      const moveWithTheFocusInside = (answerForItem1) => {
        const release = holdRequest({ method: 'PATCH', pathname: '/sortable_list' }, (req) =>
          req.reply(req.url.includes('item=1') ? answerForItem1 : { statusCode: 204 }), 'save')
        withALink(1)
        item(4).focus().type('{downArrow}')
        item(1).focus().type('{downArrow}')
        item(1, WHILE_HELD).find('a').focus()
        cy.then(release)
        cy.wait('@save')
        cy.wait('@save')
      }

      it('gives the focus back to the item that went back', () => {
        moveWithTheFocusInside({ statusCode: 422, body: '' })

        expectIds('todo', ['1', '2', '3'])
        item(1).should('not.have.attr', 'aria-busy')
        cy.focused().should('have.attr', 'data-sortable-item-id', '1')
      })

      it('gives the focus to the item a turbo-stream put in its place', () => {
        moveWithTheFocusInside({
          statusCode: 200,
          headers: { 'content-type': 'text/vnd.turbo-stream.html; charset=utf-8' },
          body: '<turbo-stream action="update" target="confirmation-todo"><template>' +
            '<div class="sortable-item" tabindex="0" data-sortable-item-id="2">Task 2</div>' +
            '<div class="sortable-item" tabindex="0" data-sortable-item-id="1">Task 1, saved</div>' +
            '<div class="sortable-item" tabindex="0" data-sortable-item-id="3">Task 3</div>' +
            '</template></turbo-stream>'
        })

        item(1).should('contain.text', 'Task 1, saved')
        cy.focused().should('contain.text', 'Task 1, saved')
      })
    })

    // Tailwind 4's `space-y-*` gives every child but the last a bottom margin: a template after
    // the last list would give it one too. The margins are compared as well as the boxes, because
    // a margin collapses into the one that follows and can push nothing visible.
    it('the template does not shift a list inside a space-y parent', () => {
      cy.get('[data-testid="confirmation-lists"]').should(($stack) => {
        expect($stack.children('template[data-sortable-list-failure-toast]')).to.have.length(2)
      }).then(($stack) => {
        const stack = $stack[0]
        const boxes = () => [stack, ...stack.children, stack.nextElementSibling]
          .filter((el) => el.localName !== 'template')
          .map((el) => {
            const { top, bottom } = el.getBoundingClientRect()
            const { marginTop, marginBottom } = style(el)
            return { top, bottom, marginTop, marginBottom }
          })
        const withTemplates = boxes()

        stack.querySelectorAll(':scope > template').forEach((template) => template.remove())

        expect(boxes()).to.deep.equal(withTemplates)
      })
    })
  })

  // The MOUSE path deliberately has no test here: on desktop SortableJS uses the
  // native HTML5 drag, and neither the mousedown/mousemove sequence nor synthetic
  // dragstart/dragover/drop (with real DataTransfer and DragEvent) start it under
  // Cypress — a known limitation of native drag in tests. The contract that
  // persists the drop (PATCH + event) is covered E2E by the keyboard tests, which
  // share the same onEnd; starting the drag belongs to SortableJS and its own
  // suite covers it.
})
