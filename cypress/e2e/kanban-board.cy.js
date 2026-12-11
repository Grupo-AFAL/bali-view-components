import { WHILE_HELD, bodyOf, carry, drag, hold, recordToasts } from '../support/confirmation'

// Board-level Kanban anatomy (#643): a height-capped board scrolls per column,
// a :flow board scrolls horizontally, an empty column stays a visible drop
// target, and a cross-column drop still PATCHes the 1-based contract.
//
// The empty-column affordance is asserted by computed style, not by class —
// the rule lives in kanban/index.css and a class assertion would pass even if
// the sheet stopped being imported. "No affordance" computes as border-width
// 0px with style `solid` (Tailwind preflight's `border: 0 solid`), never as
// `none`, so the width is what tells the states apart.
//
// The drag is synthetic pointer events with pointerType 'touch': SortableJS
// binds `pointerdown` when PointerEvent exists, and the touch pointer type
// routes it into its fallback drag, which synthetic events can drive all the
// way to `onEnd`. Native HTML5 DnD (pointerType mouse) cannot be synthesized.
// Verified against real Chrome before being written down here.
describe('Kanban board', () => {
  // SortableJS arrives via dynamic import inside the controller's connect(),
  // so "the page rendered" does not mean "drag is wired". SortableJS stamps
  // its instance on the list element under an expando key that starts with
  // "Sortable" — polling for it is the only DOM-visible readiness signal.
  const waitForSortable = () => {
    cy.get('.kanban-column-list').first().should($el => {
      const keys = Object.keys($el[0])
      expect(keys.some(key => key.indexOf('Sortable') === 0), 'SortableJS initialized').to.eq(true)
    })
  }

  beforeEach(() => {
    cy.viewport(900, 600)
    cy.visit('/bali/kanban/scrollable_board')
    waitForSortable()
  })

  it('caps the board to the viewport and scrolls the long column internally', () => {
    // 12 cards in ~330px of board: the list must be the scroll container.
    cy.contains('.kanban-column', 'Backlog').find('.kanban-column-list').should($list => {
      const list = $list[0]
      expect(getComputedStyle(list).overflowY).to.eq('auto')
      expect(list.scrollHeight, 'list scrollHeight > clientHeight').to.be.greaterThan(list.clientHeight)
    })

    // ...and the page itself must not be what scrolls vertically.
    cy.window().then(win => {
      const doc = win.document.documentElement
      expect(doc.scrollHeight, 'page does not scroll').to.be.at.most(win.innerHeight + 1)
    })
  })

  it('lays :flow columns on one horizontally scrolling row', () => {
    cy.get('.kanban-board').should($board => {
      const board = $board[0]
      expect(getComputedStyle(board).display).to.eq('flex')
      expect(getComputedStyle(board).overflowX).to.eq('auto')
      // 5 fixed-width columns in a 900px viewport must overflow sideways.
      expect(board.scrollWidth, 'board scrollWidth > clientWidth').to.be.greaterThan(board.clientWidth)
    })

    cy.contains('.kanban-column', 'Backlog').should($col => {
      expect($col[0].getBoundingClientRect().width).to.be.closeTo(288, 2) // w-72
    })
  })

  it('shows a dashed drop affordance on the empty column, live via :has()', () => {
    cy.contains('.kanban-column', 'Done').find('.kanban-column-list').as('emptyList')

    cy.get('@emptyList').should($list => {
      const style = getComputedStyle($list[0])
      expect(style.borderTopStyle, 'dashed border').to.eq('dashed')
      expect(style.borderTopWidth, 'visible border').to.eq('1px')
      expect(parseFloat(style.minHeight), 'min-height floor').to.be.at.least(100)
    })

    // The affordance must react to the DOM, not to render time: give the list
    // a child (what SortableJS does when a drag hovers or a card lands) and it
    // must yield; empty it again and it must come back.
    cy.get('@emptyList').then($list => {
      const child = $list[0].ownerDocument.createElement('div')
      $list[0].appendChild(child)
    })
    cy.get('@emptyList').should($list => {
      expect(getComputedStyle($list[0]).borderTopWidth, 'affordance yields to content').to.eq('0px')
    })

    cy.get('@emptyList').then($list => { $list[0].firstElementChild.remove() })
    cy.get('@emptyList').should($list => {
      expect(getComputedStyle($list[0]).borderTopStyle).to.eq('dashed')
      expect(getComputedStyle($list[0]).borderTopWidth).to.eq('1px')
    })
  })

  it('PATCHes the 1-based position and target status when a card lands on an empty column', () => {
    // The fallback drag positions the ghost with document.elementFromPoint, so
    // source and target must both be inside the viewport — at 900px the 5th
    // column is off-screen and the drop lands back where it started.
    cy.viewport(1600, 700)
    cy.intercept('PATCH', '/tasks/*', { statusCode: 200, body: '' }).as('move')

    cy.window().then(win => {
      const card = win.document.querySelector('[data-sortable-update-url="/tasks/30"]')
      const target = win.document.querySelectorAll('.kanban-column')[4]
        .querySelector('.kanban-column-list')
      const sleep = ms => new win.Promise(resolve => win.setTimeout(resolve, ms))
      const pointer = (type, el, x, y) => {
        el.dispatchEvent(new win.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons: 1
        }))
      }
      const from = card.getBoundingClientRect()
      const to = target.getBoundingClientRect()

      pointer('pointerdown', card, from.x + from.width / 2, from.y + 15)
      return sleep(150)
        .then(() => {
          pointer('pointermove', win.document, from.x + from.width / 2 + 20, from.y + 60)
          return sleep(150)
        })
        .then(() => {
          pointer('pointermove', win.document, to.x + to.width / 2, to.y + 40)
          return sleep(200)
        })
        .then(() => {
          pointer('pointerup', win.document, to.x + to.width / 2, to.y + 40)
        })
    })

    cy.wait('@move').then(({ request }) => {
      expect(request.url).to.match(/\/tasks\/30$/)

      const body = typeof request.body === 'string'
        ? request.body
        : new TextDecoder().decode(request.body)
      // Multipart form-data: the value follows the field's blank line. The
      // first slot of an empty column is position 1 — a 0 here is the exact
      // off-by-one this spec pins down.
      expect(body).to.match(/name="task\[position\]"\r\n\r\n1\r\n/)
      expect(body).to.match(/name="task\[status\]"\r\n\r\ndone\r\n/)
    })

    // The card really moved...
    cy.contains('.kanban-column', 'Done').find('[data-sortable-update-url="/tasks/30"]')
      .should('exist')

    // ...and the drop is announced through the board's live region — the only
    // channel a screen reader has, since a drop moves the DOM and nothing else.
    cy.get('[data-kanban-target="liveRegion"]')
      .should('contain.text', 'moved to Done, position 1 of 1')
  })

  it('a disabled column keeps its cards', () => {
    // Same viewport note as above: the drag attempt is only honest if the
    // Blocked column and the target are actually on-screen.
    cy.viewport(1600, 700)
    cy.window().then(win => {
      const card = win.document.querySelector('[data-sortable-update-url="/tasks/40"]')
      const target = win.document.querySelectorAll('.kanban-column')[1]
        .querySelector('.kanban-column-list')
      const sleep = ms => new win.Promise(resolve => win.setTimeout(resolve, ms))
      const pointer = (type, el, x, y) => {
        el.dispatchEvent(new win.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 2,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons: 1
        }))
      }
      const from = card.getBoundingClientRect()
      const to = target.getBoundingClientRect()

      pointer('pointerdown', card, from.x + from.width / 2, from.y + 15)
      return sleep(150)
        .then(() => {
          pointer('pointermove', win.document, to.x + to.width / 2, to.y + 60)
          return sleep(200)
        })
        .then(() => {
          pointer('pointerup', win.document, to.x + to.width / 2, to.y + 60)
          return sleep(200)
        })
    })

    cy.contains('.kanban-column', 'Blocked').find('[data-sortable-update-url="/tasks/40"]')
      .should('exist')
  })

  // The keyboard alternative to the drag: ArrowUp/ArrowDown within a column, ArrowLeft/ArrowRight
  // to the end of the nearest column beside it that takes cards. The keyboard goes around
  // SortableJS, so the rules a drag meets there (a disabled column, a pinned card) are the
  // keydown's own; like a drag, it crosses a disabled column to the one after it.
  //
  // The PATCH is answered here rather than by the dummy, so what these tests pin is the keyboard
  // alone. A move the keyboard refuses dispatches no `end`, and the board saves one move at a
  // time, so a PATCH a refused arrow had sent would go out before the control move's.
  describe('keyboard', () => {
    const card = (n) => cy.get(`[data-sortable-update-url="/tasks/${n}"]`)
    const listOf = (title) => cy.contains('.kanban-column', title).find('.kanban-column-list')
    const expectCards = (title, numbers) => listOf(title).should(($list) => {
      const urls = Cypress._.map($list[0].querySelectorAll(':scope > .kanban-card'), (el) => el.dataset.sortableUpdateUrl)
      expect(urls, title).to.deep.equal(numbers.map((n) => `/tasks/${n}`))
    })
    // By hand: an arrow would send a PATCH of its own, and these tests count them.
    const putInDone = (n) => card(n).then(($card) => listOf('Done').then(($list) => $list[0].append($card[0])))
    const expectOnlyTheControlMove = (n) => {
      cy.wait('@move').its('request.url').should('match', new RegExp(`/tasks/${n}$`))
      cy.get('@move.all').should('have.length', 1)
      cy.get('@ends').should('have.length', 1)
    }

    beforeEach(() => {
      cy.intercept('PATCH', '/tasks/*', { statusCode: 204 }).as('move')
      cy.document().then((doc) => {
        const ends = []
        doc.addEventListener('bali:sortable-list:end', (e) => ends.push(e.detail))
        cy.wrap(ends).as('ends')
      })
    })

    it('ArrowRight moves the focused card to the end of the next column and PATCHes its status', () => {
      card(20).focus().type('{rightArrow}')

      expectCards('To Do', [21])
      expectCards('In Progress', [30, 20])
      cy.focused().should('have.attr', 'data-sortable-update-url', '/tasks/20')
      cy.wait('@move').then(({ request }) => {
        expect(request.url).to.match(/\/tasks\/20$/)
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="task\[status\]"\r\n\r\nin_progress\r\n/)
        // These cards carry no record_id: the PATCH is the one a drop sent before 3.32.
        expect(body).not.to.match(/after_id|before_id/)
      })
      cy.get('@ends').should((ends) => {
        expect(ends).to.have.length(1)
        const [{ from, to, toListId, oldIndex, newIndex }] = ends
        expect(from.dataset.sortableListListIdValue, 'from').to.equal('todo')
        expect(to.dataset.sortableListListIdValue, 'to').to.equal('in_progress')
        expect(toListId, 'toListId').to.equal('in_progress')
        expect(oldIndex, 'oldIndex').to.equal(0)
        expect(newIndex, 'newIndex').to.equal(1)
      })
      cy.get('[data-kanban-target="liveRegion"]').should('contain.text', 'moved to In Progress, position 2 of 2')
      card(20).should('not.have.attr', 'aria-busy')
    })

    // The focus stays on the card, and the column it landed in takes the next arrow.
    it('ArrowLeft takes the card on to the end of the previous column', () => {
      card(20).focus().type('{rightArrow}')
      cy.wait('@move')
      cy.focused().type('{leftArrow}')

      expectCards('To Do', [21, 20])
      expectCards('In Progress', [30])
      cy.focused().should('have.attr', 'data-sortable-update-url', '/tasks/20')
      cy.wait('@move').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="task\[status\]"\r\n\r\ntodo\r\n/)
      })
      cy.get('@ends').should((ends) => {
        expect(ends).to.have.length(2)
        expect(ends[1].from.dataset.sortableListListIdValue, 'from').to.equal('in_progress')
        expect(ends[1].to.dataset.sortableListListIdValue, 'to').to.equal('todo')
      })
    })

    it('ArrowUp and ArrowDown reorder inside a column', () => {
      card(20).focus().type('{downArrow}')

      expectCards('To Do', [21, 20])
      cy.wait('@move').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n2\r\n/)
        expect(body).to.match(/name="task\[status\]"\r\n\r\ntodo\r\n/)
      })

      cy.focused().type('{upArrow}')

      expectCards('To Do', [20, 21])
      cy.wait('@move').then(({ request }) => {
        expect(bodyOf(request)).to.match(/name="task\[position\]"\r\n\r\n1\r\n/)
      })
      cy.focused().should('have.attr', 'data-sortable-update-url', '/tasks/20')
    })

    it('does nothing at the first and last column', () => {
      putInDone(21)

      card(1).focus().type('{leftArrow}')
      card(21).focus().type('{rightArrow}')

      expectCards('Backlog', Cypress._.range(1, 13))
      expectCards('Done', [21])
      card(3).focus().type('{downArrow}')
      expectOnlyTheControlMove(3)
    })

    it('does not leave a disabled column', () => {
      // A card of a disabled column renders no tabindex; one given here lets the arrows reach it.
      card(40).invoke('attr', 'tabindex', '0')
      card(40).focus().type('{leftArrow}{rightArrow}')

      expectCards('Blocked', [40])
      card(3).focus().type('{downArrow}')
      expectOnlyTheControlMove(3)
    })

    it('skips a disabled column and lands at the end of the next enabled one', () => {
      card(30).focus().type('{rightArrow}')

      expectCards('In Progress', [])
      expectCards('Blocked', [40])
      expectCards('Done', [30])
      cy.focused().should('have.attr', 'data-sortable-update-url', '/tasks/30')
      cy.wait('@move').then(({ request }) => {
        const body = bodyOf(request)
        expect(body).to.match(/name="task\[position\]"\r\n\r\n1\r\n/)
        expect(body).to.match(/name="task\[status\]"\r\n\r\ndone\r\n/)
      })

      cy.focused().type('{leftArrow}')

      expectCards('Done', [])
      expectCards('Blocked', [40])
      expectCards('In Progress', [30])
      cy.wait('@move').then(({ request }) => {
        expect(bodyOf(request)).to.match(/name="task\[status\]"\r\n\r\nin_progress\r\n/)
      })
      cy.get('@ends').should((ends) => {
        expect(Cypress._.map(ends, (end) => end.to.dataset.sortableListListIdValue), 'to').to.deep.equal(['done', 'in_progress'])
      })
    })

    // A column the page does not show — `display: none`, as in a tab that is not open, maybe
    // another board of the same `group_name` — is out of a drag's reach, and of the arrows'.
    it('passes over a column the page does not show', () => {
      cy.contains('.kanban-column', 'In Progress').invoke('css', 'display', 'none')

      card(20).focus().type('{rightArrow}')

      expectCards('To Do', [21])
      expectCards('In Progress', [30])
      expectCards('Done', [20])
      cy.wait('@move').then(({ request }) => {
        expect(bodyOf(request)).to.match(/name="task\[status\]"\r\n\r\ndone\r\n/)
      })
    })

    // A bare attribute is a disabled list to Stimulus, and so to SortableJS: to the arrows too.
    ;['true', ''].forEach((value) => {
      it(`stays put when only disabled columns lie beyond (disabled-value="${value}")`, () => {
        listOf('Done').invoke('attr', 'data-sortable-list-disabled-value', value)

        card(30).focus().type('{rightArrow}')

        expectCards('In Progress', [30])
        expectCards('Blocked', [40])
        expectCards('Done', [])
        card(3).focus().type('{downArrow}')
        expectOnlyTheControlMove(3)
      })
    })

    // Alt+Left and Cmd+Left are the browser's Back, Cmd+Down the end of the page.
    it('leaves the arrows to the browser while a modifier is held', () => {
      card(20).focus().type('{alt}{leftArrow}')
      card(20).focus().type('{meta}{rightArrow}')
      card(20).focus().type('{ctrl}{rightArrow}')
      card(20).focus().type('{shift}{downArrow}')
      card(20).focus().type('{meta}{downArrow}')

      expectCards('To Do', [20, 21])
      card(3).focus().type('{downArrow}')
      expectOnlyTheControlMove(3)
    })

    // A screen reader hears what the arrows do when it lands on a card that can move.
    it('describes a card that can move with the board\'s keyboard hint', () => {
      card(20).should(($card) => {
        const hint = $card[0].ownerDocument.getElementById($card.attr('aria-describedby'))
        expect(hint, 'the element aria-describedby names').not.to.equal(null)
        expect(hint.hidden, 'hidden from the page').to.equal(true)
        expect(hint.textContent.trim()).to.equal('Use the arrow keys to move the card: up and down within the column, left and right to another column.')
      })
      card(40).should('not.have.attr', 'aria-describedby')
      card(40).should('not.have.attr', 'tabindex')
    })

    // components.md pins a card to its column with `data: { sortable_item_pull: "false" }`.
    it('keeps a pinned card in its column, where it still reorders', () => {
      card(20).invoke('attr', 'data-sortable-item-pull', 'false')

      card(20).focus().type('{rightArrow}{leftArrow}')
      expectCards('To Do', [20, 21])

      cy.focused().type('{downArrow}')
      expectCards('To Do', [21, 20])
      expectOnlyTheControlMove(20)
    })

    it('keeps the cards of a column that does not let them go, where they still reorder', () => {
      listOf('To Do').invoke('attr', 'data-sortable-list-pull-value', 'false')

      card(20).focus().type('{rightArrow}{leftArrow}')
      expectCards('To Do', [20, 21])

      cy.focused().type('{downArrow}')
      expectCards('To Do', [21, 20])
      expectOnlyTheControlMove(20)
    })
  })
})

// The card moves at once and the server only confirms (Rejecting Board). The dummy answers every
// move with a 204, and a card whose id starts with `rejected-` with a 422 that brings the server's
// own toast. "Done" is rendered with `count: 24` and shows two cards: a count kept by difference
// says 24, a recount of the cards would say 2.
describe('Kanban board, confirmed by the server', () => {
  const SERVER_TOAST = 'The server refused the move: this card is locked.'
  const column = (title, options) => cy.contains('.kanban-column', title, options)
  const card = (id) => cy.get(`.kanban-card[data-sortable-item-id="${id}"]`)
  const expectIds = (title, ids, options) => column(title, options).should(($column) => {
    const cards = $column[0].querySelectorAll('.kanban-column-list > .kanban-card')
    expect(Cypress._.map(cards, (el) => el.dataset.sortableItemId), title).to.deep.equal(ids)
  })
  // What the eye and a screen reader each get of a column's count: the badge in its header, hidden
  // at zero, and the name of its list.
  const expectCount = (title, count, label, options) => column(title, options).should(($column) => {
    const badge = $column[0].querySelector('h3 [data-kanban-count]')
    const list = $column[0].querySelector('.kanban-column-list')
    const shown = badge.ownerDocument.defaultView.getComputedStyle(badge).display !== 'none'
    expect(badge.textContent.trim(), `${title}'s badge`).to.equal(String(count))
    expect(shown, `${title}'s badge shown`).to.equal(count > 0)
    expect(list.getAttribute('aria-label'), `${title}'s list`).to.equal(label)
  })
  const moved = (pathname) => cy.intercept({ method: 'PATCH', pathname }).as('move')

  beforeEach(() => {
    cy.viewport(1280, 800)
    cy.visit('/bali/kanban/rejecting_board')
    cy.get('.kanban-column-list').should(($lists) => {
      $lists.each((_, list) => {
        expect(Object.keys(list).some((key) => key.startsWith('Sortable')), 'SortableJS initialized').to.equal(true)
      })
    })
    recordToasts()
    // Everything the live region said, in order. It is emptied before each sentence, so a sentence
    // the next one replaces within the same test is still on the list.
    cy.get('[data-kanban-target="liveRegion"]').then(($region) => {
      const said = []
      new $region[0].ownerDocument.defaultView.MutationObserver(() => {
        const text = $region[0].textContent.trim()
        if (text) said.push(text)
      }).observe($region[0], { childList: true, characterData: true, subtree: true })
      cy.wrap(said).as('said')
    })
  })

  it('updates both counts and list labels on a cross-column drop', () => {
    moved('/tasks/1')
    expectCount('To Do', 3, 'To Do, 3 cards')
    expectCount('Done', 24, 'Done, 24 cards')

    drag('1', '5')

    cy.wait('@move').then(({ request, response }) => {
      expect(request.headers.accept, 'a Kanban asks for a turbo-stream').to.contain('text/vnd.turbo-stream.html')
      const body = bodyOf(request)
      expect(body).to.match(/name="task\[status\]"\r\n\r\ndone\r\n/)
      expect(body).to.match(/name="task\[after_id\]"\r\n\r\n5\r\n/)
      expect(body).to.match(/name="task\[before_id\]"\r\n\r\nrejected-6\r\n/)
      expect(response.statusCode, 'the dummy confirms').to.equal(204)
    })
    card('1').should('not.have.attr', 'aria-busy')
    expectIds('Done', ['5', '1', 'rejected-6'])
    expectCount('To Do', 2, 'To Do, 2 cards')
    expectCount('Done', 25, 'Done, 25 cards')

    // The last card of a column takes its badge with it, and the first one in brings it.
    moved('/tasks/4')
    card('4').focus().type('{rightArrow}')

    cy.wait('@move')
    card('4').should('not.have.attr', 'aria-busy')
    expectIds('Review', ['4'])
    expectCount('In Progress', 0, 'In Progress, 0 cards')
    expectCount('Review', 1, 'Review, 1 card')
    cy.get('@toastsShown').should('deep.equal', [])
  })

  it('restores both counts and announces the revert on 422', () => {
    const release = hold({ method: 'PATCH', pathname: '/tasks/rejected-6' }, (req) => req.continue(), 'refusal')

    card('rejected-6').focus().type('{leftArrow}')

    // Counted the moment it moved, while the server has not answered.
    expectIds('Review', ['rejected-6'], WHILE_HELD)
    expectCount('Done', 23, 'Done, 23 cards', WHILE_HELD)
    expectCount('Review', 1, 'Review, 1 card', WHILE_HELD)
    cy.then(release)

    cy.wait('@refusal').its('response.statusCode').should('equal', 422)
    card('rejected-6').should('not.have.attr', 'aria-busy')
    expectIds('Done', ['5', 'rejected-6'])
    expectCount('Done', 24, 'Done, 24 cards')
    expectCount('Review', 0, 'Review, 0 cards')
    cy.get('@said').should('deep.equal', [
      'Release notes moved to Review, position 1 of 1',
      "Couldn't move Release notes; it went back to Done"
    ])
    // The server said why: Bali's own toast stays out of the way.
    cy.get('@toastsShown').should('deep.equal', [SERVER_TOAST])
    cy.focused().should('have.attr', 'data-sortable-item-id', 'rejected-6')
  })

  // The refusal lands while the card is carried again, from In Progress to Done. The drop is
  // counted as SortableJS reports it, In Progress to Done, and the way back from Done to To Do:
  // every column ends where it started, and the drop is never sent.
  it('restores all three counts when the refusal lands while the card is carried again', () => {
    const release = hold({ method: 'PATCH', pathname: '/tasks/rejected-3' }, (req) => req.continue(), 'refusal')

    card('rejected-3').focus().type('{rightArrow}')
    expectIds('In Progress', ['4', 'rejected-3'], WHILE_HELD)
    carry('rejected-3', '5').then(({ drop }) => {
      expectIds('Done', ['5', 'rejected-3', 'rejected-6'], WHILE_HELD)
      cy.then(release)
      cy.wait('@refusal').its('response.statusCode').should('equal', 422)
      card('rejected-3').should('not.have.attr', 'aria-busy')
      expectIds('Done', ['5', 'rejected-3', 'rejected-6'])
      cy.then(drop)
    })

    expectIds('To Do', ['1', '2', 'rejected-3'])
    expectIds('In Progress', ['4'])
    expectIds('Done', ['5', 'rejected-6'])
    card('rejected-3').should('not.have.attr', 'aria-busy')
    cy.get('@refusal.all').should('have.length', 1)
    expectCount('To Do', 3, 'To Do, 3 cards')
    expectCount('In Progress', 1, 'In Progress, 1 card')
    expectCount('Done', 24, 'Done, 24 cards')
    cy.get('@said').should('deep.equal', [
      'Security review moved to In Progress, position 2 of 2',
      'Security review moved to Done, position 2 of 3',
      "Couldn't move Security review; it went back to To Do"
    ])
    cy.get('@toastsShown').should('deep.equal', [SERVER_TOAST])
  })

  // A list inside a card, a checklist, bubbles its own events up to the board, which has nothing
  // to say about them: they name no column.
  it('says nothing about a list inside a card', () => {
    cy.intercept({ method: 'PATCH', pathname: '/checklist' }, { statusCode: 422, body: '' }).as('checklist')
    card('1').then(($card) => $card[0].insertAdjacentHTML('beforeend',
      '<div class="sortable-list-component" data-controller="sortable-list">' +
      '<div class="sortable-item" data-sortable-update-url="/checklist?step=1">Buy milk</div>' +
      '<div class="sortable-item" data-sortable-update-url="/checklist?step=2">Bake</div></div>'))

    cy.contains('.sortable-item', 'Buy milk').should('have.attr', 'tabindex', '0').focus().type('{downArrow}')

    cy.wait('@checklist')
    cy.contains('.sortable-item', 'Buy milk').should('not.have.attr', 'aria-busy')
    expectCount('To Do', 3, 'To Do, 3 cards')
    moved('/tasks/2')
    card('2').focus().type('{downArrow}')
    cy.wait('@move')
    cy.get('@said').should('deep.equal', ['Write API docs moved to To Do, position 3 of 3'])
  })

  // A host locale with no `bali_view.kanban.column_label` and no fallback once put a "Translation
  // missing" string where the board reads a JSON object. The badges and the sentence go on; the
  // lists keep the names they had.
  it('keeps counting and announcing when the column labels cannot be read', () => {
    const expectBadge = (title, count) => column(title).find('h3 [data-kanban-count]').should('have.text', String(count))
    cy.get('[data-controller="kanban"]')
      .invoke('attr', 'data-kanban-column-labels-value', 'Translation missing: fr.bali_view.kanban.column_label')
    moved('/tasks/4')

    card('4').focus().type('{rightArrow}')

    cy.wait('@move')
    expectIds('Review', ['4'])
    cy.get('@said').should('deep.equal', ['Implement auth flow moved to Review, position 1 of 1'])
    expectBadge('In Progress', 0)
    expectBadge('Review', 1)
  })

  // A reorder inside a column goes back too, and is said like any other; the count never moved.
  it('announces a refused reorder inside a column', () => {
    moved('/tasks/rejected-3')

    card('rejected-3').focus().type('{upArrow}')

    cy.wait('@move').its('response.statusCode').should('equal', 422)
    card('rejected-3').should('not.have.attr', 'aria-busy')
    expectIds('To Do', ['1', '2', 'rejected-3'])
    expectCount('To Do', 3, 'To Do, 3 cards')
    cy.get('@said').should('deep.equal', [
      'Security review moved to To Do, position 2 of 3',
      "Couldn't move Security review; it went back to To Do"
    ])
    cy.get('@toastsShown').should('deep.equal', [SERVER_TOAST])
  })

  // A broadcast replaced the card while its save was in flight: the refusal finds no card to put
  // back, and the counts stay with what the page shows, the new card in Review.
  it('leaves the counts alone when a refused card was replaced before it could go back', () => {
    const release = hold({ method: 'PATCH', pathname: '/tasks/rejected-6' }, (req) => req.continue(), 'refusal')

    card('rejected-6').focus().type('{leftArrow}')
    expectCount('Review', 1, 'Review, 1 card', WHILE_HELD)
    card('rejected-6').then(($card) => $card[0].replaceWith($card[0].cloneNode(true)))
    cy.then(release)

    cy.wait('@refusal')
    cy.get('@toastsShown').should('deep.equal', [SERVER_TOAST])
    expectIds('Review', ['rejected-6'])
    expectIds('Done', ['5'])
    expectCount('Done', 23, 'Done, 23 cards')
    expectCount('Review', 1, 'Review, 1 card')

    // The next sentence follows the first: nothing was said in between.
    card('2').focus().type('{downArrow}')
    cy.get('@said').should('deep.equal', [
      'Release notes moved to Review, position 1 of 1',
      'Write API docs moved to To Do, position 3 of 3'
    ])
  })
})

// `height: :full` (Full Height): a ShowPage with `height: :full` in a box of 600px, and two
// plain `div`s between its body and the board. The result is all there is to measure, as in
// show-page-full-height.cy.js: the chain is `height: 100%` and flex, with nothing computed.
describe('Kanban board, height: :full', () => {
  const PREVIEW = '/bali/kanban/full_height'
  const rect = ($el) => $el[0].getBoundingClientRect()

  // The page body is the bounded thing to measure against: with no bound at all the body would
  // wrap the board and the two would end together while filling nothing, so what the page leaves
  // of the box has to be asserted first.
  const expectTheBoardToReachTheBottom = () => {
    cy.get('.show-page-body--full > div > div > .kanban-component--full').should('have.length', 1)
    cy.get('#full-height-box').then(($box) => cy.get('.show-page-body--full').then(($body) => {
      expect(rect($body).bottom, 'the page body reaches the bottom of the box')
        .to.be.closeTo(rect($box).bottom, 1)
      cy.get('.kanban-board').then(($board) => {
        expect(rect($board).bottom, 'the board reaches the bottom of the page body')
          .to.be.closeTo(rect($body).bottom, 1)
      })
    }))
  }

  // `scrollHeight` counts what overflows whether or not the box clips it, so a board taller than
  // the box shows here even though nothing scrolls on the screen yet.
  const expectTheBoxNotToScroll = () => cy.get('#full-height-box').should(($box) => {
    expect($box[0].scrollHeight, 'the box does not scroll').to.be.at.most($box[0].clientHeight + 1)
  })

  const expectTheLongColumnToScroll = () =>
    cy.contains('.kanban-column', 'Backlog').find('.kanban-column-list').should(($list) => {
      expect(getComputedStyle($list[0]).overflowY, 'overflow-y').to.eq('auto')
      expect($list[0].scrollHeight, 'the Backlog cards scroll inside the list')
        .to.be.greaterThan($list[0].clientHeight + 100)
    })

  beforeEach(() => {
    cy.viewport(1280, 800)
  })

  it('the board bottom meets the page body bottom within 1px', () => {
    cy.visit(PREVIEW)
    cy.get('.kanban-board').should('have.css', 'display', 'grid')

    expectTheBoardToReachTheBottom()
  })

  it('the long column scrolls inside, the box does not', () => {
    cy.visit(PREVIEW)

    expectTheBoxNotToScroll()
    expectTheLongColumnToScroll()
    cy.contains('.kanban-column', 'To Do').find('.kanban-column-list').should(($list) => {
      expect($list[0].scrollHeight, 'the short column has nothing to scroll')
        .to.be.at.most($list[0].clientHeight + 1)
    })
  })

  // The two tests above run the default `:grid`. A `:flow` board is a flex row, which stretches
  // its columns another way and, being a scroll container, does not need the board's
  // `min-height: 0` the grid does.
  it('fills the same when the columns lie on one row', () => {
    cy.visit(`${PREVIEW}?layout=flow`)
    cy.get('.kanban-board').should('have.css', 'display', 'flex')

    expectTheBoardToReachTheBottom()
    expectTheBoxNotToScroll()
    expectTheLongColumnToScroll()
  })

  // The chain measures nothing, so with no bounded ancestor there is nothing to fill: the board
  // grows with its cards and the lists with it, as a board with no `height:` does.
  it('grows with its cards when the box has no height', () => {
    cy.visit(PREVIEW)
    cy.get('#full-height-box').invoke('css', 'height', 'auto')

    cy.get('.kanban-board').should(($board) => {
      expect(rect($board).height, 'board height').to.be.greaterThan(900)
    })
    cy.contains('.kanban-column', 'Backlog').find('.kanban-column-list').should(($list) => {
      expect($list[0].scrollHeight, 'the Backlog list shows every card').to.be.at.most($list[0].clientHeight + 1)
    })
  })

  // Below `lg` the chain is not applied and the board caps as `:viewport` does: the viewport less
  // `--bali-kanban-offset`, 17rem by default.
  it('keeps the viewport cap below lg', () => {
    cy.viewport(375, 800)
    cy.visit(PREVIEW)

    cy.get('.kanban-component--full').should('have.css', 'display', 'block')
    cy.get('.kanban-board').then(($board) => {
      const rem = parseFloat(getComputedStyle($board[0].ownerDocument.documentElement).fontSize)
      expect(rect($board).height, 'board height').to.be.closeTo(800 - 17 * rem, 1)
    })
  })
})
