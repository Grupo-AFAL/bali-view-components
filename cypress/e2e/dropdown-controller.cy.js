import { THEMES } from '../support/themes'
import { paintedLuminance } from '../support/painted_contrast'
import { hover, unhover } from '../support/tap'
import { holdChunk } from '../support/chunks'

// The point of the merge: the SAME controller drives the menu in both modes. In popover
// mode the menu is moved into a tippy popper outside the wrapper (on `<body>`, or on the open
// modal `<dialog>`), so every "is this mine?" question the controller asks —
// `this.element.contains`, the nested-dropdown guard, the item list — has to look in two
// places. Before, popover mode rendered a HoverCard around a string copy of the list and had
// no keyboard at all.
describe('DropdownController', () => {
  const cssDropdown = '[data-dropdown-popover-value="false"]'
  const popoverDropdown = '[data-dropdown-popover-value="true"]'
  const trigger = '[data-dropdown-target="trigger"]'
  const menu = '[data-dropdown-target="menu"]'

  const press = (key) => cy.focused().trigger('keydown', { key, bubbles: true, force: true })

  // Through the browser's own keyboard path (CDP), so the key also does what the browser does
  // with it: a Tab moves the focus, an Escape asks a modal dialog to close. `press` reaches the
  // handlers and nothing else.
  const KEYS = {
    Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 },
    Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
    // `keyDown` with its text, not `rawKeyDown`: a link activates on the character.
    Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' }
  }
  const sendKey = (name, { shift = false } = {}) => {
    const send = (type) => Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: { type, ...KEYS[name], modifiers: shift ? 8 : 0 }
    })

    return cy.then(() => send(KEYS[name].text ? 'keyDown' : 'rawKeyDown').then(() => send('keyUp')))
  }

  // `display` and not `not.be.visible`: see docs/reference/testing-traps.md.
  const expectClosed = ($menu) => {
    expect($menu[0].ownerDocument.defaultView.getComputedStyle($menu[0]).display).to.equal('none')
  }

  // The server's own markup for the dropdown, morphed in by a Turbo Stream: what a broadcast or
  // a `turbo_stream.replace … method: :morph` does to it. A stream lands on the next frame, so
  // the markup carries `data-streamed` and this waits for it. `edit` changes the server's markup
  // first.
  const morphFromServer = (selector, edit = () => {}) => {
    cy.location('href').then((href) => cy.request(href)).its('body').then((html) => {
      cy.document().then((doc) => {
        const live = doc.querySelector(selector)
        const fresh = new doc.defaultView.DOMParser().parseFromString(html, 'text/html').querySelector(selector)
        live.id ||= 'morphed-dropdown'
        fresh.id = live.id
        fresh.setAttribute('data-streamed', '')
        edit(fresh)
        doc.defaultView.Turbo.renderStreamMessage(
          `<turbo-stream action="replace" method="morph" target="${live.id}"><template>${fresh.outerHTML}</template></turbo-stream>`
        )
      })
    })
    cy.get(`${selector}[data-streamed]`)
  }

  context('CSS mode', () => {
    beforeEach(() => {
      cy.visit('/bali/dropdown/basic')
    })

    // #1231: daisyUI opens the CSS dropdown from `:focus-within`, so Tab alone unfolded it and
    // the Enter meant to open it closed it.
    it('does not open on focus', () => {
      cy.get(cssDropdown).first().find(trigger).as('t')
      cy.get('@t').focus()

      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
    })

    // A Turbo morph writes the server's `class` back, without `dropdown-close`, and
    // `:focus-within` opened the menu on focus again — #1231 back, with `aria-expanded="false"`.
    it('does not open on focus after a morph', () => {
      morphFromServer(cssDropdown)

      cy.get(cssDropdown).first().find(trigger).focus()

      cy.get(cssDropdown).first().find(menu).should(expectClosed)
    })

    // #1663: Escape hands the focus back to the trigger, so the focus is still inside when a
    // morph takes `dropdown-close` away.
    ;[['click', cssDropdown], ['hoverable', '.dropdown-hover']].forEach(([kind, dropdown]) => {
      it(`stays closed through a morph after Escape (${kind})`, () => {
        cy.get(dropdown).first().find(trigger).focus()
        press('ArrowDown')
        cy.focused().should('have.attr', 'role', 'menuitem')
        press('Escape')
        cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')

        morphFromServer(dropdown)

        cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
        cy.get(dropdown).first().find(menu).should(expectClosed)
        cy.get(dropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'false')
      })
    })

    // An `<a>` the server now renders as a `<button>` is replaced, not morphed, and the focus it
    // had falls to `<body>`, where Escape no longer reaches the menu.
    it('closes through a morph that takes the focused item away', () => {
      cy.get(cssDropdown).first().find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('contain', 'Item 1')

      morphFromServer(cssDropdown, (fresh) => {
        const item = fresh.querySelector('[role="menuitem"]')
        const button = fresh.ownerDocument.createElement('button')
        button.setAttribute('role', 'menuitem')
        button.textContent = item.textContent
        item.replaceWith(button)
      })

      cy.document().its('activeElement.tagName').should('eq', 'BODY')
      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'false')
    })

    it('stays open through a morph, with aria-expanded still saying so', () => {
      cy.get(cssDropdown).first().find(trigger).click()
      cy.get(cssDropdown).first().should('have.class', 'dropdown-open')

      morphFromServer(cssDropdown)

      cy.get(cssDropdown).first().should('have.class', 'dropdown-open')
      cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'true')
    })

    ;['Enter', ' '].forEach((key) => {
      it(`opens on ${JSON.stringify(key)} and moves the focus to the first item`, () => {
        cy.get(cssDropdown).first().find(trigger).as('t')
        cy.get('@t').focus()

        press(key)

        cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Item 1')
        cy.get('@t').should('have.attr', 'aria-expanded', 'true')
      })
    })

    // The second click lands on the wrapper: daisyUI gives an open trigger
    // `pointer-events: none`. Clicked through Cypress's hit test, not forced onto the trigger.
    it('opens on a click and closes on a second one, keeping the focus on the trigger', () => {
      cy.get(cssDropdown).first().as('dropdown')
      cy.get('@dropdown').find(trigger).as('t')

      cy.get('@t').click()
      cy.get('@dropdown').find(menu).should('be.visible')
      cy.get('@t').should('have.attr', 'aria-expanded', 'true')

      cy.get('@dropdown').click('topLeft')
      cy.get('@dropdown').find(menu).should(expectClosed)
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
    })

    // A Turbo morph that rewrites `class` takes `dropdown-close` away with everything else, and
    // read as "open" by `:focus-within`, the first click closed a menu nobody could see.
    it('opens on the first click after its classes are rewritten', () => {
      cy.get(cssDropdown).first().as('dropdown')
      cy.get('@dropdown').then(($d) => $d[0].classList.remove('dropdown-close'))

      cy.get('@dropdown').find(trigger).click()

      cy.get('@dropdown').find(trigger).should('have.attr', 'aria-expanded', 'true')
      cy.get('@dropdown').should('have.class', 'dropdown-open')
    })

    // With `:focus-within` the menu was open from the `mousedown`, and the rich text editor's
    // link panel focuses its input from a click action on the trigger.
    it('is open by the time a click action on the trigger runs', () => {
      cy.get(cssDropdown).first().as('dropdown')
      cy.get('@dropdown').find(trigger).then(($t) => {
        const panel = $t[0].parentElement.querySelector(menu)
        $t[0].addEventListener('click', () => {
          $t[0].dataset.menuDisplay = $t[0].ownerDocument.defaultView.getComputedStyle(panel).display
        })
      })

      cy.get('@dropdown').find(trigger).click()

      cy.get('@dropdown').find(trigger).should(($t) => {
        expect($t[0].dataset.menuDisplay, 'menu display seen by the click action')
          .to.exist.and.not.equal('none')
      })
    })

    it('closes when the focus leaves it', () => {
      cy.get(cssDropdown).first().find(trigger).focus()
      press('Enter')
      cy.focused().should('contain', 'Item 1')

      cy.get('.dropdown-hover').find(trigger).focus()

      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'false')
    })

    it('walks the items with the arrow keys', () => {
      cy.get(cssDropdown).first().find(trigger).focus()

      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Item 1')

      press('ArrowDown')
      cy.focused().should('contain', 'Item 2')

      press('ArrowUp')
      cy.focused().should('contain', 'Item 1')
    })

    // Escape used to close the menu and then hand focus back to the trigger, which
    // re-opened it on the same frame through daisyUI's `:focus-within`. daisyUI's own
    // `.dropdown-close` is what makes the close stick without blurring the reader out.
    it('closes on Escape, keeps the focus on the trigger, and stays closed', () => {
      cy.get(cssDropdown).first().find(trigger).as('t')
      cy.get('@t').focus()
      press('ArrowDown')
      cy.focused().should('contain', 'Item 1')

      press('Escape')

      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
    })

    it('reopens with ArrowDown after an Escape', () => {
      cy.get(cssDropdown).first().find(trigger).focus()
      press('Escape')
      press('ArrowDown')

      cy.focused().should('contain', 'Item 1')
      cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'true')
    })

    // A hover dropdown was the one shape with no controller at all, so its trigger reported
    // "collapsed" with the menu on screen and no key did anything.
    it('gives a hoverable dropdown the same keyboard', () => {
      cy.get('.dropdown-hover').find(trigger).as('t')
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')

      cy.get('@t').focus()
      cy.get('@t').should('have.attr', 'aria-expanded', 'true')

      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem')
    })

    // Enter sets `dropdown-open` on a hover dropdown too, and leaving it only dropped
    // `dropdown-close`, so the menu stayed open behind the reader.
    it('closes a hoverable dropdown opened with Enter once the focus leaves it', () => {
      cy.get('.dropdown-hover').find(trigger).focus()
      press('Enter')
      cy.focused().should('have.attr', 'role', 'menuitem')

      cy.get(cssDropdown).first().find(trigger).focus()

      cy.get('.dropdown-hover').find(menu).should(expectClosed)
      cy.get('.dropdown-hover').find(trigger).should('have.attr', 'aria-expanded', 'false')
    })

    // An `href="#"` item with `data-turbo="false"` stays on the page, as a download does. With
    // Turbo, `#` is a visit that renders the page again, and every menu comes back closed.
    const stayOnPage = ($item) => $item.attr('data-turbo', 'false')

    // #1597: an item that neither leaves the page nor takes the focus — a download with
    // `data-turbo="false"` — left the menu open over the page.
    it('closes when an item is activated and hands the focus back to the trigger', () => {
      cy.get(cssDropdown).first().find(`${menu} a`).first().then(stayOnPage)
      cy.get(cssDropdown).first().find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('contain', 'Item 1')

      sendKey('Enter')

      cy.url().should('match', /#$/)
      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'false')
      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
    })

    it('leaves the focus where the item sent it', () => {
      cy.document().then((doc) => {
        const field = doc.createElement('input')
        field.id = 'elsewhere'
        doc.body.append(field)
      })
      cy.get(cssDropdown).first().find(`${menu} a`).first().then(stayOnPage).then(($item) => {
        $item[0].addEventListener('click', () => $item[0].ownerDocument.getElementById('elsewhere').focus())
      })
      cy.get(cssDropdown).first().find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('contain', 'Item 1')

      sendKey('Enter')

      cy.get(cssDropdown).first().find(menu).should(expectClosed)
      cy.focused().should('have.id', 'elsewhere')
    })

    // A hover dropdown is the pointer's: closing it on a click would leave `dropdown-close`,
    // which outranks `:hover`.
    it('leaves a hoverable dropdown open when an item is clicked', () => {
      cy.get('.dropdown-hover').first().find(`${menu} a`).first().then(stayOnPage)
      cy.get('.dropdown-hover').first().find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').click()

      cy.url().should('match', /#$/)
      cy.get('.dropdown-hover').first().should('not.have.class', 'dropdown-close')
      cy.get('.dropdown-hover').first().find(menu).should('be.visible')
    })

    // A checkbox item is ticked with the menu open (ColumnSelector, the theme switch), and an
    // `aria-disabled` one does nothing to close for.
    ;[['menuitemcheckbox', 'role', 'menuitemcheckbox'], ['aria-disabled', 'aria-disabled', 'true']]
      .forEach(([kind, attribute, value]) => {
        it(`stays open on a click on a ${kind} item`, () => {
          cy.get(cssDropdown).first().find(trigger).click()
          cy.get(cssDropdown).first().find(`${menu} a`).first().then(stayOnPage)
            .invoke('attr', attribute, value).click()

          cy.url().should('match', /#$/)
          cy.get(cssDropdown).first().should('have.class', 'dropdown-open')
          cy.get(cssDropdown).first().find(trigger).should('have.attr', 'aria-expanded', 'true')
        })
      })
  })

  // Turbo caches the page with the menu as it was. Chromium blurs a focused node when Turbo
  // removes it, which closed the menu before the snapshot was taken; Firefox does not, and
  // Back brought it back open. Opened here with a click that moves no focus, so the
  // snapshot keeps it open in any browser.
  context('Turbo cache', () => {
    const appOrigin = new URL(Cypress.config('baseUrl')).origin
    const userMenu = '.bali-topbar-user-menu'

    it('comes back closed from a snapshot taken with the menu open', () => {
      cy.visit(`${appOrigin}/admin`)
      cy.window().then((win) => {
        win.notReloaded = true
        win.document.addEventListener('turbo:before-render', (event) => {
          win.restoredClasses = event.detail.newBody.querySelector(userMenu).className
        })
      })
      cy.get(`${userMenu} ${trigger}`).then(($t) => $t[0].click())
      cy.get(userMenu).should('have.class', 'dropdown-open')

      cy.window().then((win) => win.Turbo.visit('/admin/settings'))
      cy.location('pathname').should('eq', '/admin/settings')
      cy.go('back')
      cy.location('pathname').should('eq', '/admin')

      cy.window().its('notReloaded').should('eq', true)
      cy.window().its('restoredClasses').should('contain', 'dropdown-open')
      cy.get(`${userMenu} ${menu}`).should(expectClosed)
      cy.get(`${userMenu} ${trigger}`).should('have.attr', 'aria-expanded', 'false')
    })
  })

  context('popover mode', () => {
    beforeEach(() => {
      cy.visit('/bali/dropdown/basic')
      // tippy is a dynamic import; the menu leaves the wrapper once it resolves.
      cy.get(popoverDropdown).find(menu).should('not.exist')
    })

    it('moves the rendered menu rather than copying it', () => {
      cy.get(`[data-tippy-root] ${menu}`).should('have.length', 0)
      cy.get(popoverDropdown).find(trigger).click()

      cy.get('[data-tippy-root]').find(menu).should('exist')
      // One menu on the page, not an original plus a copy.
      cy.get(menu).filter(':visible').should('have.length', 1)
      cy.get(popoverDropdown).find(menu).should('not.exist')
    })

    // #1597, in the mode where a `data-action="dropdown#close"` on the item cannot reach the
    // controller: the menu is no longer inside its element.
    it('closes when an item is activated', () => {
      cy.get(popoverDropdown).find(trigger).click()
      // `data-turbo="false"`: with Turbo, `#` renders the page again (see the CSS mode).
      cy.get('[data-tippy-root]').contains('[role="menuitem"]', 'Edit').invoke('attr', 'data-turbo', 'false').click()

      cy.url().should('match', /#$/)
      cy.get(popoverDropdown).find(trigger).should('have.attr', 'aria-expanded', 'false')
      cy.get(popoverDropdown).should('not.have.class', 'dropdown-open')
    })

    // The morph puts back into the wrapper the panel tippy took out of it: `:focus-within` showed
    // that copy beside the popper, and the morph wrote `aria-expanded="false"` back over an open
    // menu.
    it('keeps its open panel through a morph, and the focus in it', () => {
      cy.get(popoverDropdown).find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')

      morphFromServer(popoverDropdown)

      cy.get(popoverDropdown).find(menu).should('not.exist')
      cy.get(`[data-tippy-root] ${menu}`).should('be.visible')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')
      cy.get(popoverDropdown).find(trigger).should('have.attr', 'aria-expanded', 'true')
      cy.get(popoverDropdown).should('have.class', 'dropdown-open')
    })

    it('opened by a click, shows one panel through a morph', () => {
      cy.get(popoverDropdown).find(trigger).click()
      cy.get(popoverDropdown).find(trigger).should('have.focus')

      morphFromServer(popoverDropdown)

      cy.get(popoverDropdown).find(menu).should('not.exist')
      cy.get(menu).filter((_, el) => getComputedStyle(el).display !== 'none').should('have.length', 1)
      cy.get(popoverDropdown).find(trigger).should('have.attr', 'aria-expanded', 'true')
    })

    it('closed, takes the panel a morph brings and shows no copy of it on focus', () => {
      morphFromServer(popoverDropdown, (fresh) => {
        fresh.querySelector('[role="menuitem"]').lastChild.textContent = 'Edit (served)'
      })
      cy.get(popoverDropdown).find(trigger).focus()

      cy.get(popoverDropdown).find(menu).should('not.exist')

      press('Enter')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit (served)')
    })

    // The panel a morph brings while the menu is open waits for its next open; two morphs, the
    // last one wins.
    it('open through two morphs, takes the last panel they brought on the next open', () => {
      const serve = (round) => (fresh) => {
        fresh.dataset.round = round
        fresh.querySelector('[role="menuitem"]').lastChild.textContent = `Edit (served ${round})`
      }
      cy.get(popoverDropdown).find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')

      morphFromServer(popoverDropdown, serve(1))
      morphFromServer(popoverDropdown, serve(2))
      cy.get(`${popoverDropdown}[data-round="2"]`)

      cy.focused().should('have.attr', 'role', 'menuitem').and('not.contain', 'served')
      press('Escape')
      cy.get(popoverDropdown).find(trigger).should('have.focus')
      press('Enter')

      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit (served 2)')
      cy.contains('Edit (served 1)').should('not.exist')
      cy.get(menu).filter((_, el) => getComputedStyle(el).display !== 'none').should('have.length', 1)
    })

    it('keeps the menu semantics it was rendered with', () => {
      cy.get(popoverDropdown).find(trigger).click()

      cy.get('[data-tippy-root]')
        .find('[role="menu"]')
        .should('have.attr', 'aria-label', 'Dropdown menu')
      cy.get('[data-tippy-root]').find('[role="menuitem"]').should('have.length.at.least', 2)
    })

    it('syncs aria-expanded with the popper', () => {
      cy.get(popoverDropdown).find(trigger).as('t')
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')

      cy.get('@t').click()
      cy.get('@t').should('have.attr', 'aria-expanded', 'true')

      // Not a second click on the trigger: the open panel covers it, which is exactly what
      // Cypress's actionability check is for. A click anywhere else is the way out.
      cy.get('body').click(5, 5)
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
      cy.get('[data-tippy-root]').should('not.exist')
    })

    it('opens with ArrowDown and walks the items inside the popper', () => {
      cy.get(popoverDropdown).find(trigger).focus()

      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')

      press('ArrowDown')
      cy.focused().should('contain', 'Export')

      press('ArrowUp')
      cy.focused().should('contain', 'Edit')
    })

    it('opens on Enter and on Space with the focus on the first item', () => {
      cy.get(popoverDropdown).find(trigger).focus()
      press('Enter')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')

      press('Escape')
      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')

      press(' ')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')
    })

    // The popper hangs at the end of `<body>`, so the browser's Tab out of it went to the
    // wrong place. Handed back to the trigger, the browser's own Tab carries on from there.
    it('closes on Tab from inside the popper and hands the focus to the trigger', () => {
      cy.get(popoverDropdown).find(trigger).as('t')
      cy.get('@t').focus()
      press('Enter')
      cy.focused().should('contain', 'Edit')

      press('Tab')

      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
      cy.get('[data-tippy-root]').should('not.exist')
    })

    // Focus-out was ignored in popover mode, so Tab away left the popper up.
    it('closes when the focus leaves it', () => {
      cy.get(popoverDropdown).find(trigger).as('t')
      cy.get('@t').focus()
      press('Enter')
      cy.focused().should('contain', 'Edit')

      cy.get(cssDropdown).first().find(trigger).focus()

      cy.get('[data-tippy-root]').should('not.exist')
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
    })

    // Same wrapper press as in the CSS mode: with focus-out now closing the popper, a blur on
    // that press closed it and the click reopened it.
    it('closes on a second click on its trigger', () => {
      cy.get(popoverDropdown).as('dropdown')
      cy.get('@dropdown').find(trigger).click()
      cy.get('[data-tippy-root]').should('exist')

      cy.get('@dropdown').click('topLeft')

      cy.get('[data-tippy-root]').should('not.exist')
      cy.get('@dropdown').find(trigger).should('have.attr', 'aria-expanded', 'false')
    })

    it('closes on Escape from inside the popper and returns the focus to the trigger', () => {
      cy.get(popoverDropdown).find(trigger).as('t')
      cy.get('@t').focus()
      press('ArrowDown')
      cy.focused().should('contain', 'Edit')

      press('Escape')

      cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
      cy.get('@t').should('have.attr', 'aria-expanded', 'false')
      cy.get('[data-tippy-root]').should('not.exist')
    })

    // The whole reason `popover:` exists. `overflow-x-auto` clips on both axes — CSS turns
    // the other one into `auto` as soon as one of them is not `visible` — so a menu taller
    // than its row is cut off in the flow.
    it('escapes the clipping ancestor', () => {
      cy.get(popoverDropdown).find(trigger).click()

      cy.get('[data-tippy-root]').should(($popper) => {
        expect($popper[0].parentElement.tagName).to.eq('BODY')
      })

      cy.get(popoverDropdown).closest('.overflow-x-auto').then(($box) => {
        cy.get('[data-tippy-root]').should(($popper) => {
          const popper = $popper[0].getBoundingClientRect()
          const box = $box[0].getBoundingClientRect()
          const contained = popper.top >= box.top && popper.bottom <= box.bottom &&
                            popper.left >= box.left && popper.right <= box.right
          expect(contained, 'menu rect fits inside the scroll box').to.eq(false)
        })
      })
    })

    // A connect still awaiting tippy when the dropdown leaves the page finds its disconnect()
    // already run, with nothing to destroy: whatever it builds then, nothing ever destroys.
    it('builds nothing on a dropdown that left the page while tippy was loading', () => {
      let dropdown

      cy.get(popoverDropdown).then(($dropdown) => {
        dropdown = $dropdown[0]
        const win = dropdown.ownerDocument.defaultView
        const controller = win.Stimulus.getControllerForElementAndIdentifier(dropdown, 'dropdown')
        const setupPopover = controller.setupPopover.bind(controller)

        return new Cypress.Promise((resolve) => {
          controller.setupPopover = () => {
            const settingUp = setupPopover()
            dropdown.remove()
            settingUp.then(resolve)
            return settingUp
          }
          // A move: Stimulus disconnects the controller, which puts the menu back, and connects
          // it again.
          dropdown.parentNode.insertBefore(dropdown, dropdown.nextSibling)
        })
      }).then(() => {
        // Built, tippy would have taken the menu into its popper.
        expect(dropdown.querySelector(menu), 'menu in the wrapper').to.not.equal(null)
        expect(dropdown.querySelector(trigger)._tippy, 'tippy on the trigger').to.equal(undefined)
      })
    })
  })

  // tippy.js arrives in a chunk after the page is interactive, and its click listener used to
  // be added only once it had: the click that came first was lost.
  context('popover mode, clicked while tippy is still on its way', () => {
    it('opens the menu once tippy mounts', () => {
      const tippy = holdChunk('tippy.esm')
      cy.visit('/bali/dropdown/basic')
      tippy.requested()

      cy.get(popoverDropdown).find(trigger).click()
      cy.get(popoverDropdown).find(trigger)
        .should($t => expect($t[0]._tippy, 'tippy not mounted yet').to.equal(undefined))
      tippy.release()

      cy.get(popoverDropdown).find(trigger).should('have.attr', 'aria-expanded', 'true')
      cy.get('[data-tippy-root]').find(menu).should('be.visible')
    })
  })

  // #1269: Modal and Drawer open with `showModal()`, which makes everything outside the
  // `<dialog>` inert. A popper on `<body>` opened there — `aria-expanded="true"`, the popper in
  // the DOM — with not one item the pointer or the keyboard could reach.
  context('inside a Modal or Drawer', () => {
    const OVERLAYS = {
      Modal: { dialog: '#dropdown-modal', event: 'bali:modal:open', close: '[data-action="modal#close"]' },
      Drawer: { dialog: '#dropdown-drawer', event: 'bali:drawer:open', close: '[data-action="drawer#close"]' }
    }
    const item = '[data-tippy-root] [role="menuitem"]'

    const expectModal = ($dialog) => expect($dialog[0].matches(':modal'), ':modal').to.equal(true)

    const expectFocusOn = (label) =>
      cy.document().should((doc) => {
        const focused = doc.activeElement
        const name = focused.matches(item) ? focused.textContent.trim() : `<${focused.tagName.toLowerCase()}>`
        expect(name, 'the focused element').to.equal(label)
      })

    // The markup the server renders, before any controller has touched it: a remote panel's
    // content is a string the open event hands over, and so is this.
    const renderedDropdown = (popover) =>
      cy.request('/bali/dropdown/basic').its('body').then((html) =>
        new window.DOMParser().parseFromString(html, 'text/html')
          .querySelector(`[data-dropdown-popover-value="${popover}"]`).outerHTML
      )

    // `elementFromPoint` and not `be.visible`: an item painted under the panel, or made inert by
    // it, is still visible to Cypress.
    const expectTopMostAtTheirCentres = ($items) => {
      expect($items, 'menu items').to.have.length(3)
      $items.each((_, el) => {
        const rect = el.getBoundingClientRect()
        const hit = el.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        expect(el.contains(hit), `"${el.textContent.trim()}" is the top-most thing at its centre`).to.equal(true)
      })
    }

    Object.entries(OVERLAYS).forEach(([name, { dialog, event, close }]) => {
      context(name, () => {
        const expectFocusOnClose = () =>
          cy.document().should((doc) => {
            expect(doc.activeElement, 'the focused element').to.equal(doc.querySelector(`${dialog} ${close}`))
          })

        // The trigger buttons are what a reader clicks, but a click scrolls them into view, and
        // one test needs the page behind left where it was. Same event, same addressed open.
        const openOverlay = (content) => {
          cy.window().then((win) => {
            win.document.dispatchEvent(
              new win.CustomEvent(event, { detail: { id: dialog.slice(1), content, options: {} } })
            )
          })
          cy.get(dialog).should(expectModal)
        }

        beforeEach(() => {
          cy.visit('/bali/dropdown/in_dialog')
          cy.get(`${dialog} ${popoverDropdown}`).find(menu).should('not.exist')
        })

        it('hangs the menu off the dialog with every item reachable', () => {
          openOverlay()
          cy.get(`${dialog} ${trigger}`).click()

          cy.get('[data-tippy-root]').should(($popper) => {
            expect($popper[0].parentElement, 'the popper parent').to.equal(Cypress.$(dialog)[0])
          })
          cy.get(item).should(expectTopMostAtTheirCentres)
        })

        // `showModal()` leaves the page behind scrollable, and a popup moved into the fixed
        // dialog can land a scroll away from its field (utils/top-layer.js). Reachability is what
        // covers #1269; the distance is 4 px on `<body>` too, so it only guards Popper measuring
        // against the dialog, which is what lets this skip `showPopover()`.
        it('keeps every item reachable and under its trigger with the page behind scrolled', () => {
          cy.document().then((doc) => {
            const spacer = doc.createElement('div')
            spacer.style.height = '3000px'
            doc.body.appendChild(spacer)
          })
          cy.scrollTo(0, 1500)
          openOverlay()
          cy.get(`${dialog} ${trigger}`).click()

          cy.window().its('scrollY').should('equal', 1500)
          cy.get(item).should(expectTopMostAtTheirCentres)
          cy.get(`${dialog} ${trigger}`).then(($trigger) => {
            cy.get('[data-tippy-root]').should(($popper) => {
              const gap = $popper[0].getBoundingClientRect().top - $trigger[0].getBoundingClientRect().bottom
              // tippy's `offset: [0, 4]`.
              expect(gap, 'distance from the trigger').to.be.closeTo(4, 1)
            })
          })
        })

        // No `{ force: true }`: `cy.click()` refuses an element something else covers.
        it(`takes a click on an item and leaves the ${name} open`, () => {
          openOverlay()
          cy.get(`${dialog} ${trigger}`).click()

          cy.get(item).contains('Export').click()

          cy.get(dialog).should(expectModal)
        })

        // `focus()` cannot land on an inert node, so the keyboard was locked out too.
        it('walks the items from the keyboard', () => {
          openOverlay()
          cy.get(`${dialog} ${trigger}`).focus()

          press('ArrowDown')
          expectFocusOn('Edit')

          press('ArrowDown')
          expectFocusOn('Export')
        })

        // The Escape that closed the menu went on up to `keydown.esc->modal#close` on the
        // dialog. A real key, because the browser's own close request rides on it too.
        it(`closes only the menu on the first Escape and the ${name} on the second`, () => {
          openOverlay()
          cy.get(`${dialog} ${trigger}`).focus()
          press('ArrowDown')
          expectFocusOn('Edit')

          sendKey('Escape')

          cy.get(dialog).should(expectModal)
          cy.focused().should('match', `${dialog} ${trigger}`)
          cy.get('[data-tippy-root]').should('not.exist')

          sendKey('Escape')

          cy.get(dialog).should(($dialog) => expect($dialog[0].matches(':modal'), ':modal').to.equal(false))
        })

        it(`closes only a CSS-mode menu on Escape and leaves the ${name} open`, () => {
          renderedDropdown(false).then(openOverlay)
          // What `connect()` leaves on a click dropdown, so the keys below have a controller.
          cy.get(`${dialog} ${cssDropdown}`).should('have.class', 'dropdown-close')
          cy.get(`${dialog} ${cssDropdown} ${trigger}`).focus()
          press('ArrowDown')
          cy.focused().should('contain', 'Item 1')

          sendKey('Escape')

          cy.get(dialog).should(expectModal)
          cy.focused().should('match', `${dialog} ${cssDropdown} ${trigger}`)
          cy.get(`${dialog} ${cssDropdown}`).find(menu).should(expectClosed)
        })

        // The menu hangs in the dialog beside the panel, where the panel's focus trap never saw
        // its Tab: from the trigger, the last thing in the panel, the browser went on into the
        // menu tippy was still hiding, and from there to `<body>`.
        it(`keeps Tab from the menu inside the ${name}`, () => {
          openOverlay()
          cy.get(`${dialog} ${trigger}`).focus()
          press('ArrowDown')
          expectFocusOn('Edit')

          sendKey('Tab')

          cy.get('[data-tippy-root]').should('not.exist')
          expectFocusOnClose()
        })

        // The trap was measured right after the content landed, before the dropdown in it
        // connected and took its items out of the panel: the last of them stayed its edge.
        it(`keeps Tab from the menu inside the ${name} when the content comes with the open event`, () => {
          renderedDropdown(true).then(openOverlay)
          cy.get(`${dialog} ${popoverDropdown}`).find(menu).should('not.exist')
          cy.get(`${dialog} ${trigger}`).focus()
          press('ArrowDown')
          expectFocusOn('Edit')

          sendKey('Tab')

          cy.get('[data-tippy-root]').should('not.exist')
          expectFocusOnClose()
        })
      })
    })

    // Only inside a modal dialog does the dropdown keep that Escape to itself.
    ;[['CSS', cssDropdown], ['popover', popoverDropdown]].forEach(([mode, dropdown]) => {
      it(`lets the Escape that closed a ${mode} menu outside a dialog reach the document`, () => {
        cy.visit('/bali/dropdown/basic')
        cy.document().then((doc) => {
          const seen = []
          doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') seen.push(e.key) })
          cy.wrap(seen).as('seen')
        })
        cy.get(dropdown).first().find(trigger).focus()
        press('ArrowDown')
        cy.focused().should('have.attr', 'role', 'menuitem')

        press('Escape')

        cy.focused().should('have.attr', 'data-dropdown-target', 'trigger')
        cy.get('@seen').should('have.length', 1)
      })
    })
  })

  // A refresh morphs `<body>`, and the server's page has no popper in it: unless Turbo is told to
  // keep it, the morph takes the open menu away and leaves `aria-expanded="true"` over nothing.
  context('popover mode, through a refresh by morph', () => {
    const visitRefreshingByMorph = (preview, query = '') => {
      cy.intercept({ method: 'GET', pathname: `/lookbook/preview/bali/dropdown/${preview}` }, (req) => {
        req.continue((res) => {
          res.body = res.body.replace('<head>', '<head><meta name="turbo-refresh-method" content="morph">')
        })
      })
      cy.visit(`/bali/dropdown/${preview}${query}`)
    }
    const refresh = () => {
      cy.window().then((win) => {
        win.__morphs = 0
        win.document.addEventListener('turbo:morph', () => { win.__morphs += 1 })
        win.Turbo.renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>')
      })
      cy.window().its('__morphs').should('eq', 1)
    }

    it('keeps the open menu, and the focus in it', () => {
      visitRefreshingByMorph('basic')
      cy.get(popoverDropdown).find(menu).should('not.exist')
      cy.get(popoverDropdown).find(trigger).focus()
      press('ArrowDown')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')

      refresh()

      cy.get(`[data-tippy-root] ${menu}`).should('be.visible')
      cy.focused().should('have.attr', 'role', 'menuitem').and('contain', 'Edit')
      cy.get(popoverDropdown).find(trigger).should('have.attr', 'aria-expanded', 'true')
      cy.get(popoverDropdown).find(menu).should('not.exist')
    })

    // The morph matches ids across all of `<body>`, the popper included, and does not ask a
    // permanent node before it moves one out of it.
    it('keeps the fields of an open panel that carry an id', () => {
      visitRefreshingByMorph('with_form', '?popover=true')
      cy.get('#form-panel').find(menu).should('not.exist')
      cy.get(`#form-panel ${trigger}`).click()
      cy.get('[data-tippy-root] #form_record_date').should('exist')

      refresh()

      cy.get('[data-tippy-root] #form_record_date').should('exist')
      cy.get('[data-tippy-root] #form_record_select').should('exist')
      cy.get('[data-tippy-root] form').should(($form) => {
        expect([...new FormData($form[0]).keys()]).to.include.members(['form_record[select][]', 'form_record[date]'])
      })
      cy.get(`#form-panel ${trigger}`).should('have.attr', 'aria-expanded', 'true')
      cy.get('#form-panel').find(menu).should('not.exist')
    })
  })

  // #1609: SlimSelect hangs its list off `<body>` and takes the focus into its search box, and
  // flatpickr hangs its calendar there: the panel read the one as the focus leaving it and the
  // other as an outside click.
  context('a panel with a form', () => {
    const select = 'select[name="form_record[select][]"]'

    ;[['CSS mode', ''], ['popover mode', '?popover=true']].forEach(([mode, query]) => {
      it(`stays open in ${mode} while its SlimSelect and its datepicker are used`, () => {
        cy.visit(`/bali/dropdown/with_form${query}`)
        // In popover mode the panel, and the widgets in it, mount in tippy's popper on the open.
        if (query) cy.get('#form-panel').find(menu).should('not.exist')
        cy.get(`#form-panel ${trigger}`).click()
        cy.get(select).should(($s) => expect($s[0].slim, 'SlimSelect mounted').to.exist)
        cy.get('#form_record_date').should(($i) => expect($i[0]._flatpickr, 'flatpickr mounted').to.exist)

        cy.get('.ss-main').click()
        cy.get('.ss-content.ss-open').contains('.ss-option', 'Comedy').click()

        cy.get(select).should(($s) => {
          expect([...$s[0].selectedOptions].map((o) => o.text)).to.deep.equal(['Comedy'])
        })
        cy.get('#form-panel').should('have.class', 'dropdown-open')

        cy.get('#form_record_date + input').click()
        cy.get('.flatpickr-calendar.open .flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)').eq(14).click()

        cy.get('#form_record_date').should('not.have.value', '')
        cy.get('#form-panel').should('have.class', 'dropdown-open')
      })
    })

    // The focus in SlimSelect's search box is outside the wrapper and the menu, and a click
    // outside took it to <body> with the panel still open: nothing but `close_on_click` closed
    // it, and Escape no longer reached it.
    ;[['CSS mode', ''], ['popover mode', '&popover=true']].forEach(([mode, query]) => {
      it(`with close_on_click: false, closes in ${mode} when the focus leaves its SlimSelect for the page`, () => {
        cy.visit(`/bali/dropdown/with_form?close_on_click=false${query}`)
        if (query) cy.get('#form-panel').find(menu).should('not.exist')
        cy.get(`#form-panel ${trigger}`).click()
        cy.get(select).should(($s) => expect($s[0].slim, 'SlimSelect mounted').to.exist)

        cy.get('.ss-main').click()
        cy.get('.ss-content.ss-open').contains('.ss-option', 'Comedy').click()
        cy.get('#form-panel').should('have.class', 'dropdown-open')
        cy.get('.ss-main').click()
        cy.focused().should(($el) => expect($el[0].closest('.ss-content'), 'focus in the list').to.exist)

        cy.get('body').click('bottomRight')

        cy.get('#form-panel').should('not.have.class', 'dropdown-open')
        cy.get(`#form-panel ${trigger}`).should('have.attr', 'aria-expanded', 'false')
      })

      // The window losing the focus (Alt+Tab) takes it off the search box with no
      // `relatedTarget` and no press: an earlier press on the page is not the one that moved it,
      // however it ended.
      ;[
        ['a click', () => cy.get('body').click('bottomRight')],
        ['a touch scroll', () => cy.get('body').trigger('pointerdown', 'bottomRight').trigger('pointercancel', 'bottomRight')],
        ['a right click', () => cy.get('body').rightclick('bottomRight')],
        ['a middle click', () => cy.get('body').trigger('pointerdown', 'bottomRight', { button: 1 }).trigger('auxclick', 'bottomRight', { button: 1 })]
      ].forEach(([press, pressOnThePage]) => it(`with close_on_click: false, stays open in ${mode} when the window loses the focus after ${press} on the page`, () => {
        cy.visit(`/bali/dropdown/with_form?close_on_click=false${query}`)
        if (query) cy.get('#form-panel').find(menu).should('not.exist')
        pressOnThePage()
        cy.get(`#form-panel ${trigger}`).focus()
        sendKey('Enter')
        cy.get('#form-panel').should('have.class', 'dropdown-open')
        cy.get(select).should(($s) => expect($s[0].slim, 'SlimSelect mounted').to.exist)
        sendKey('Tab')
        cy.focused().should('have.class', 'ss-main')
        sendKey('Enter')
        cy.focused().should(($el) => expect($el[0].closest('.ss-content'), 'focus in the list').to.exist)

        cy.focused().then(($el) => $el[0].blur())

        cy.get('#form-panel').should('have.class', 'dropdown-open')
        cy.get(`#form-panel ${trigger}`).should('have.attr', 'aria-expanded', 'true')
      }))
    })

    // A panel of fields is no menu, where Tab leaves: in popover mode any Tab inside the popper
    // closed it, and Tab from the trigger went on past the panel, which hangs at the end of
    // <body>. Walked as the CSS mode walks it, right after its trigger.
    context('walked with Tab in popover mode', () => {
      const focusedIn = (selector) => cy.focused().should(($el) => expect($el[0].closest(selector), selector).to.exist)

      beforeEach(() => {
        cy.visit('/bali/dropdown/with_form?popover=true')
        cy.get('#form-panel').find(menu).should('not.exist')
        cy.get(`#form-panel ${trigger}`).click()
        cy.get(select).should(($s) => expect($s[0].slim, 'SlimSelect mounted').to.exist)
        cy.get(`#form-panel ${trigger}`).should('have.focus')
      })

      it('goes from its trigger through its fields and on after the trigger', () => {
        sendKey('Tab')
        focusedIn('[data-tippy-root] .ss-main')

        sendKey('Tab')
        cy.focused().should('have.attr', 'placeholder').and('not.be.empty')
        focusedIn('[data-tippy-root]')
        cy.get('#form-panel').should('have.class', 'dropdown-open')

        sendKey('Tab')
        cy.focused().should('contain.text', 'Next link on the page')
        cy.get('[data-tippy-root]').should('not.exist')
        cy.get(`#form-panel ${trigger}`).should('have.attr', 'aria-expanded', 'false')
      })

      it('goes back to its trigger from its first field and stays open', () => {
        sendKey('Tab')
        focusedIn('[data-tippy-root] .ss-main')

        sendKey('Tab', { shift: true })

        cy.get(`#form-panel ${trigger}`).should('have.focus')
        cy.get('#form-panel').should('have.class', 'dropdown-open')
      })

      // With nothing after it, the next stop after the trigger is the popper itself, which a fade
      // leaves `visibility: visible` for its 0.2s: the browser's Tab walked back into it.
      it('closes at once on Tab past its last field when the popper is the next stop', () => {
        cy.contains('a', 'Next link on the page').invoke('remove')
        sendKey('Tab')
        sendKey('Tab')
        focusedIn('[data-tippy-root]')

        sendKey('Tab')

        // Read once, not retried: the fade ends in 0.2s and takes the focus with it.
        cy.document().then((doc) => {
          expect(doc.activeElement.closest('[data-tippy-root]'), 'focus in the closing popper').to.equal(null)
        })
        cy.get('[data-tippy-root]').should('not.exist')
      })

      // A press on a gap of the panel focuses the panel itself (`tabindex="-1"`), not tippy's box,
      // which has the same size.
      it('goes back to its trigger from the panel itself', () => {
        cy.get(`[data-tippy-root] ${menu}`).then(($menu) => $menu[0].focus())

        sendKey('Tab', { shift: true })

        cy.get(`#form-panel ${trigger}`).should('have.focus')
        cy.get('#form-panel').should('have.class', 'dropdown-open')
      })

      const addRadios = (where) => cy.get(`[data-tippy-root] ${menu}`).then(($menu) => {
        const group = $menu[0].ownerDocument.createElement('div')
        group.innerHTML = ['Low', 'Mid', 'High']
          .map((tone) => `<label><input type="radio" name="tone" value="${tone}"${tone === 'Mid' ? ' checked' : ''}> ${tone}</label>`)
          .join('')
        $menu[0][where](group)
      })

      it('leaves from the checked radio of a group at its end', () => {
        addRadios('append')
        cy.get('[data-tippy-root] input[value="Mid"]').focus()

        sendKey('Tab')

        cy.focused().should('contain.text', 'Next link on the page')
        cy.get('[data-tippy-root]').should('not.exist')
      })

      it('enters a group at its start by its checked radio, and goes back to its trigger from it', () => {
        addRadios('prepend')

        sendKey('Tab')
        cy.focused().should('have.value', 'Mid')

        sendKey('Tab', { shift: true })
        cy.get(`#form-panel ${trigger}`).should('have.focus')
        cy.get('#form-panel').should('have.class', 'dropdown-open')
      })
    })
  })

  // #1231: daisyUI anchors the panel to one edge of the trigger and never looks at the screen.
  // The page ⋯ is `align: :end`; below `sm` its row wraps and the trigger lands at the left of
  // it (IndexPage) or mid-row (ShowPage, after three actions), where its w-80 menu opened at
  // x = −216 and x = −120.
  context('inside the viewport', () => {
    const pageMenu = '[data-controller~="export-links"]'

    // 5px from each edge, less half a pixel for subpixel layout.
    const expectOnScreen = ($menu) => {
      expect($menu[0].getAnimations({ subtree: true })).to.have.length(0)
      const { left, right } = $menu[0].getBoundingClientRect()
      const width = $menu[0].ownerDocument.documentElement.clientWidth
      expect(left, 'left edge').to.be.at.least(4.5)
      expect(right, 'right edge').to.be.at.most(width - 4.5)
    }

    ;[390, 1280].forEach((width) => {
      context(`at ${width}px`, () => {
        beforeEach(() => cy.viewport(width, 800))

        ;[
          ['/bali/index_page/with_secondary_actions', 'IndexPage'],
          ['/bali/show_page/with_secondary_actions', 'ShowPage']
        ].forEach(([path, page]) => {
          it(`opens the ${page} ⋯ menu on screen`, () => {
            cy.visit(path)
            cy.get(`${pageMenu} ${trigger}`).click()

            cy.get(`${pageMenu} ${menu}`).should('be.visible').and(expectOnScreen)
          })
        })

        ;['#viewport-edge-end', '#viewport-edge-start'].forEach((dropdown) => {
          it(`opens ${dropdown} on screen`, () => {
            cy.visit('/bali/dropdown/alignments')
            cy.get(`${dropdown} ${trigger}`).click()

            cy.get(`${dropdown} ${menu}`).should('be.visible').and(expectOnScreen)
          })
        })

        // An inline element clips nothing whatever its `overflow`, and its `clientWidth` is 0.
        it('reaches the edge past an inline ancestor with overflow hidden', () => {
          cy.visit('/bali/dropdown/alignments')
          cy.get('#viewport-edge-start').then(($dropdown) => {
            const doc = $dropdown[0].ownerDocument
            const box = doc.createElement('div')
            const span = doc.createElement('span')
            span.className = 'truncate'
            $dropdown[0].before(box)
            box.append(span)
            span.append($dropdown[0])
          })
          cy.get(`#viewport-edge-start ${trigger}`).click()

          cy.get(`#viewport-edge-start ${menu}`).should('be.visible').and(expectOnScreen).and(($menu) => {
            const width = $menu[0].ownerDocument.documentElement.clientWidth
            expect($menu[0].getBoundingClientRect().right, 'right edge').to.be.closeTo(width - 5, 0.5)
          })
        })

        // #1697: the nudge is an inline style the server does not render, so a morph took it
        // away with the menu open, and the panel kept that place through its 0.2s fade-out.
        it('keeps the nudge through a morph and while it closes', () => {
          const dropdown = '#viewport-edge-start'
          cy.visit('/bali/dropdown/alignments')
          cy.get(`${dropdown} ${trigger}`).click()
          cy.get(`${dropdown} ${menu}`).should('be.visible').and(expectOnScreen)

          morphFromServer(dropdown)
          cy.get(`${dropdown} ${menu}`).should(expectOnScreen)

          cy.get(`${dropdown} ${menu}`).then(($menu) => {
            const win = $menu[0].ownerDocument.defaultView
            const rights = []
            const sample = (resolve, start) => {
              // Only the frames the panel is still laid out in: `display: none` reads 0.
              if ($menu[0].offsetWidth) rights.push($menu[0].getBoundingClientRect().right)
              if (win.performance.now() - start < 300) win.requestAnimationFrame(() => sample(resolve, start))
              else resolve(rights)
            }
            // Dispatched here rather than with `press`, so the sampling starts on the same frame.
            win.document.activeElement.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
            expect(win.document.getElementById('viewport-edge-start')).to.have.class('dropdown-close')
            return new Cypress.Promise((resolve) => sample(resolve, win.performance.now()))
          }).then((rights) => {
            expect(rights, 'frames with the panel still laid out').to.have.length.above(3)
            expect(Math.max(...rights), 'right edge while it fades out').to.be.at.most(width - 4.5)
          })
        })

        // #1697: under AppLayout the page does not scroll, `<main>` does, and its scrollbar
        // made it narrower than the document the panel was kept inside.
        it('opens inside the container that scrolls, not only inside the viewport', () => {
          cy.visit('/bali/dropdown/alignments')
          cy.get(`#viewport-edge-scrolling ${trigger}`).click()

          cy.get(`#viewport-edge-scrolling ${menu}`).should('be.visible').and(($menu) => {
            expect($menu[0].getAnimations({ subtree: true })).to.have.length(0)
            const scroller = $menu[0].ownerDocument.getElementById('viewport-edge-scroller')
            const inner = scroller.getBoundingClientRect().left + scroller.clientLeft
            const { left, right } = $menu[0].getBoundingClientRect()
            expect(left, 'left edge').to.be.at.least(inner + 4.5)
            expect(right, 'right edge').to.be.at.most(inner + scroller.clientWidth - 4.5)
            expect(scroller.scrollWidth, 'sideways scroll').to.equal(scroller.clientWidth)
          })
        })
      })
    })
  })

  // The panel is base-100 like the page under it, so its only edge was the shadow, which a dark
  // theme swallows: panel and page measured 1.00:1. The border is what a reader sees end where
  // the menu ends.
  context('panel edge', () => {
    afterEach(() => { unhover() })

    const edgeContrast = (panel) => {
      const doc = panel.ownerDocument
      const style = (el) => doc.defaultView.getComputedStyle(el)
      const page = style(doc.body).backgroundColor
      const [hi, lo] = [paintedLuminance(doc, page, style(panel).borderTopColor), paintedLuminance(doc, page)]
        .sort((a, b) => b - a)
      return (hi + 0.05) / (lo + 0.05)
    }

    THEMES.forEach((theme) => {
      it(`draws an edge the page does not swallow on the ${theme} theme`, () => {
        cy.visit('/bali/dropdown/basic')
        cy.document().then(doc => doc.documentElement.setAttribute('data-theme', theme))
        cy.get(cssDropdown).first().find(trigger).click()

        cy.get(cssDropdown).first().find(menu).should(($menu) => {
          const style = $menu[0].ownerDocument.defaultView.getComputedStyle($menu[0])
          expect(parseFloat(style.borderTopWidth), 'border width').to.be.at.least(1)
          expect(edgeContrast($menu[0]), `${theme}: edge against the page`).to.be.above(1.2)
        })
      })
    })

    // Its items share `.menu .menu-item:hover` with the SideMenu: base-200 stepped down on
    // the dark themes and the hovered item read 1.05:1 against the panel.
    THEMES.forEach((theme) => {
      it(`shows the hovered item against the panel on the ${theme} theme`, () => {
        cy.visit('/bali/dropdown/basic')
        cy.document().then(doc => doc.documentElement.setAttribute('data-theme', theme))
        cy.get(cssDropdown).first().find(trigger).click()
        cy.get(cssDropdown).first().find(`${menu} .menu-item`).first().then(hover)

        cy.get(cssDropdown).first().find(menu).should(($menu) => {
          const doc = $menu[0].ownerDocument
          const style = (el) => doc.defaultView.getComputedStyle(el)
          const item = $menu[0].querySelector('.menu-item:hover')
          expect(item, 'an item under the pointer').to.not.equal(null)

          const panel = style($menu[0]).backgroundColor
          const [hi, lo] = [paintedLuminance(doc, panel, style(item).backgroundColor), paintedLuminance(doc, panel)]
            .sort((a, b) => b - a)
          expect(doc.getAnimations(), 'transitions settled').to.have.length(0)
          expect((hi + 0.05) / (lo + 0.05), `${theme}: hovered item against the panel`).to.be.at.least(1.15)
        })
      })
    })
  })
})
