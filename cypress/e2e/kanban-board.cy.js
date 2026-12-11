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
    cy.get('.kanban-component > div').first().should($board => {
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
  // The PATCH is answered here: this preview's `/tasks/N` has no route in the dummy, and a 404
  // would put the card back. A move the keyboard refuses dispatches no `end`, and the board saves
  // one move at a time, so a PATCH a refused arrow had sent would go out before the control
  // move's.
  describe('keyboard', () => {
    const card = (n) => cy.get(`[data-sortable-update-url="/tasks/${n}"]`)
    const listOf = (title) => cy.contains('.kanban-column', title).find('.kanban-column-list')
    const expectCards = (title, numbers) => listOf(title).should(($list) => {
      const urls = Cypress._.map($list[0].querySelectorAll(':scope > .kanban-card'), (el) => el.dataset.sortableUpdateUrl)
      expect(urls, title).to.deep.equal(numbers.map((n) => `/tasks/${n}`))
    })
    const bodyOf = (request) => typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)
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
