describe('SideMenuComponent', () => {
  // Use a desktop-width viewport so the `lg:` breakpoint applies and the
  // collapse toggle button (hidden on mobile via `max-lg:hidden`) is visible.
  beforeEach(() => {
    cy.viewport(1280, 800)
  })

  // Only one of the two collapse toggles is displayed at a time — the expanded
  // header carries one, the collapsed rail the other.
  const clickCollapseToggle = () => {
    cy.get('button[data-action="side-menu#toggleCollapse"]')
      .filter(':visible')
      .first()
      .click()
  }

  context('menu_switcher (details/summary)', () => {
    beforeEach(() => {
      cy.visit('/bali/side_menu/with_menu_switcher')
      cy.get('.menu-switcher details').should('exist')
    })

    it('starts closed', () => {
      cy.get('.menu-switcher details').should('not.have.attr', 'open')
    })

    it('opens when the summary is clicked', () => {
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('have.attr', 'open')
      cy.get('.menu-switcher .dropdown-content').should('be.visible')
    })

    it('closes when the summary is clicked a second time', () => {
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('not.have.attr', 'open')
    })

    it('shows every authorized menu in the dropdown', () => {
      cy.get('.menu-switcher details summary').click()

      cy.get('.menu-switcher .dropdown-content li')
        .should('have.length.at.least', 3)
        .and('contain', 'Logistics')
        .and('contain', 'Accounting')
    })

    // A `<details>` closes when its own `<summary>` is pressed again and on no other
    // event, so the panel used to stay open over the rest of the page (#830). It stays a
    // `<details>` — the focus-based dropdown is fragile on iOS Safari — and it gets the
    // two ways out that every other popup in the package already offers.
    it('closes when the click lands elsewhere in the sidebar', () => {
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('have.attr', 'open')

      // The open panel covers the top of the list, which is the point — the click has to
      // land on something the panel is not sitting on, and that is still in flow (the
      // links inside a collapsed accordion are in the DOM but not visible).
      cy.get('.sidebar-menu a:visible').last().click()
      cy.get('.menu-switcher details').should('not.have.attr', 'open')
    })

    it('closes when the click lands outside the sidebar entirely', () => {
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('have.attr', 'open')

      cy.contains('h2', 'Menu Switcher').click()
      cy.get('.menu-switcher details').should('not.have.attr', 'open')
    })

    it('stays open while the pointer is inside its own panel', () => {
      cy.get('.menu-switcher details summary').click()

      cy.get('.menu-switcher .dropdown-content').trigger('pointerdown')
      cy.get('.menu-switcher details').should('have.attr', 'open')
    })

    it('closes on Escape and hands focus back to the summary', () => {
      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('have.attr', 'open')

      // `trigger` and not `type`: a <summary> is not one of Cypress's typeable elements.
      cy.get('.menu-switcher details summary').trigger('keydown', { key: 'Escape' })
      cy.get('.menu-switcher details').should('not.have.attr', 'open')
      cy.focused().should('match', 'summary')
    })
  })

  context('collapsible state', () => {
    beforeEach(() => {
      cy.visit('/bali/side_menu/collapsible')
      cy.get('.side-menu-component', { timeout: 5000 }).should('exist')
      cy.clearLocalStorage()
    })

    it('starts expanded', () => {
      cy.get('.side-menu-component').should('not.have.class', 'is-collapsed')
    })

    it('collapses to the icon rail when the toggle is clicked', () => {
      clickCollapseToggle()
      cy.get('.side-menu-component').should('have.class', 'is-collapsed')
    })

    it('returns to expanded when toggled again', () => {
      clickCollapseToggle()
      cy.get('.side-menu-component').should('have.class', 'is-collapsed')

      clickCollapseToggle()
      cy.get('.side-menu-component').should('not.have.class', 'is-collapsed')
    })

    it('persists the collapsed state in localStorage', () => {
      clickCollapseToggle()
      cy.window().then(win => {
        expect(win.localStorage.getItem('bali_sideMenuCollapsed')).to.eq('true')
      })
    })

    it('has no hidden checkbox left driving the collapse', () => {
      cy.get('input.side-menu-collapse-trigger').should('not.exist')
      cy.get('input.side-menu-mobile-trigger').should('not.exist')
    })
  })

  context('menu_switcher when the sidebar is collapsed', () => {
    beforeEach(() => {
      cy.visit('/bali/side_menu/with_menu_switcher')
      cy.get('.menu-switcher').should('exist')
    })

    it('keeps the menu_switcher trigger visible after collapsing the sidebar', () => {
      // The with_menu_switcher preview does not include the collapse trigger,
      // so toggle the wrapper class directly to simulate the collapsed state.
      cy.get('.side-menu-component').then($el => $el.addClass('is-collapsed'))

      cy.get('.menu-switcher-trigger').should('be.visible')
    })

    it('opens the dropdown beside the collapsed sidebar when clicked', () => {
      cy.get('.side-menu-component').then($el => $el.addClass('is-collapsed'))

      cy.get('.menu-switcher details summary').click()
      cy.get('.menu-switcher details').should('have.attr', 'open')
      cy.get('.menu-switcher .dropdown-content').should('be.visible')
    })
  })

  // #1606 — a fixed sidebar leaves the page nothing to scroll, so an open list longer than the room
  // under it has to end inside the window and scroll within itself; one that fits keeps its height.
  ;[
    { fixed: true, collapsed: false, where: '' },
    { fixed: true, collapsed: true, where: ', on the collapsed rail' },
    { fixed: false, collapsed: false, where: ', in an inline sidebar' }
  ].forEach(({ fixed, collapsed, where }) => {
    const details = () => cy.get('.menu-switcher > details').last()
    const list = () => details().find('.dropdown-content')
    const open = (height, extraOptions) => {
      cy.viewport(1280, height)
      cy.visit(`/bali/side_menu/with_stacked_switchers?fixed=${fixed}&extra_options=${extraOptions}`)
      if (collapsed) cy.get('.side-menu-component').then($el => $el.addClass('is-collapsed'))
      details().find('summary').click()
      details().should('have.attr', 'open')
    }

    context(`a switcher with more options than fit under it${where}`, () => {
      beforeEach(() => open(450, 12))

      it('ends inside the window, in one column', () => {
        list().should(($list) => {
          const panel = $list[0]
          expect(panel.getAnimations(), 'transitions settled').to.have.length(0)
          const lefts = [...panel.querySelectorAll(':scope > li')].map((li) => Math.round(li.getBoundingClientRect().left))
          expect(panel.getBoundingClientRect().bottom, 'bottom of the list').to.be.at.most(panel.ownerDocument.defaultView.innerHeight)
          expect(new Set(lefts).size, 'columns').to.equal(1)
          expect(panel.scrollWidth, 'sideways overflow').to.be.at.most(panel.clientWidth)
        })
      })

      it('scrolls to its last option, which the pointer can reach', () => {
        list().then(($list) => { $list[0].scrollTop = $list[0].scrollHeight })
        list().should(($list) => {
          const panel = $list[0]
          const last = panel.querySelector(':scope > li:last-child')
          const { left, right, top, bottom } = last.getBoundingClientRect()
          const hit = panel.ownerDocument.elementFromPoint((left + right) / 2, (top + bottom) / 2)
          expect(hit?.closest('li'), 'what is under the last option').to.equal(last)
        })
      })
    })

    context(`a switcher whose options fit under it${where}`, () => {
      beforeEach(() => open(1080, 6))

      it('shows them all without scrolling', () => {
        list().should(($list) => {
          const panel = $list[0]
          expect(panel.getAnimations(), 'transitions settled').to.have.length(0)
          expect(panel.getBoundingClientRect().bottom, 'bottom of the list').to.be.at.most(panel.ownerDocument.defaultView.innerHeight)
          expect(panel.scrollHeight, 'height it scrolls').to.be.at.most(panel.clientHeight)
        })
      })
    })
  })

  // An inline sidebar opened with less room under it than the floor is left uncapped, so the page
  // scrolls to its options; a fixed one stays capped, since its page has nothing to scroll.
  context('a switcher opened with less room under it than about three options', () => {
    const details = () => cy.get('.menu-switcher > details').last()
    const list = () => details().find('.dropdown-content')
    const open = (fixed, height) => {
      cy.viewport(1280, height)
      cy.visit(`/bali/side_menu/with_stacked_switchers?fixed=${fixed}&extra_options=12`)
      // Where it lies: Cypress would first scroll the summary to the top, and the room with it.
      details().find('summary').click({ scrollBehavior: false })
      details().should('have.attr', 'open')
    }

    it('in an inline sidebar, lets the page scroll to its last option', () => {
      open(false, 210)
      list().should(($list) => {
        const panel = $list[0]
        expect(panel.getAnimations(), 'transitions settled').to.have.length(0)
        expect(panel.ownerDocument.defaultView.getComputedStyle(panel).maxHeight, 'its cap').to.equal('none')
      })
      list().then(($list) => {
        const last = $list[0].querySelector(':scope > li:last-child')
        last.scrollIntoView({ block: 'nearest' })
        const { left, right, top, bottom } = last.getBoundingClientRect()
        const hit = last.ownerDocument.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        expect(hit?.closest('li'), 'what is under the last option').to.equal(last)
      })
    })

    it('in a fixed sidebar, still ends inside the window', () => {
      open(true, 330)
      list().should(($list) => {
        const panel = $list[0]
        expect(panel.getAnimations(), 'transitions settled').to.have.length(0)
        expect(panel.getBoundingClientRect().bottom, 'bottom of the list').to.be.at.most(panel.ownerDocument.defaultView.innerHeight)
      })
    })
  })

  context('mobile drawer', () => {
    const trigger = () =>
      cy.get('button[data-controller~="side-menu-trigger"]').filter(':visible').first()

    beforeEach(() => {
      cy.viewport('iphone-x') // 375 x 812
      cy.visit('/bali/side_menu/with_trigger')
      cy.get('.side-menu-component', { timeout: 5000 }).should('exist')
    })

    it('starts closed and out of the tab order', () => {
      cy.get('.side-menu-component').should('not.have.class', 'is-active')
      // `inert` is what takes the closed drawer's links out of the tab order —
      // `translateX(-100%)` alone left them focusable.
      cy.get('.side-menu-component').should('have.attr', 'inert')
      cy.get('.side-menu-component a[href]').each($el => {
        expect($el[0].closest('[inert]')).to.not.equal(null)
      })
    })

    it('drops inert once the drawer is open and restores it on close', () => {
      trigger().click()
      cy.get('.side-menu-component').should('not.have.attr', 'inert')

      cy.get('body').type('{esc}')
      cy.get('.side-menu-component').should('have.attr', 'inert')
    })

    it('the trigger is a real button, not a label for a hidden checkbox', () => {
      trigger().should('match', 'button[type="button"]')
      cy.get('input[type="checkbox"].side-menu-mobile-trigger').should('not.exist')
    })

    it('opens the drawer and reports it on aria-expanded', () => {
      trigger().should('have.attr', 'aria-expanded', 'false')
      trigger().click()

      cy.get('.side-menu-component').should('have.class', 'is-active')
      cy.get('.side-menu-component').should('have.css', 'visibility', 'visible')
      trigger().should('have.attr', 'aria-expanded', 'true')
    })

    it('points aria-controls at the sidebar it opens', () => {
      trigger()
        .invoke('attr', 'aria-controls')
        .then(id => cy.get(`nav#${id}`).should('have.class', 'side-menu-component'))
    })

    it('moves focus into the drawer when it opens', () => {
      trigger().click()
      cy.focused().should($el => {
        expect($el.closest('.side-menu-component')).to.have.length(1)
      })
    })

    it('closes on Escape and returns focus to the trigger', () => {
      trigger().click()
      cy.get('.side-menu-component').should('have.class', 'is-active')

      cy.get('body').type('{esc}')

      cy.get('.side-menu-component').should('not.have.class', 'is-active')
      trigger().should('have.attr', 'aria-expanded', 'false')
      cy.focused().should('have.attr', 'data-controller').and('contain', 'side-menu-trigger')
    })

    it('closes when the scrim is clicked', () => {
      trigger().click()
      cy.get('.side-menu-overlay').click({ force: true })
      cy.get('.side-menu-component').should('not.have.class', 'is-active')
    })

    it('closes from the in-drawer close button', () => {
      trigger().click()
      cy.get('button[data-action="side-menu#close"]').filter(':visible').first().click()
      cy.get('.side-menu-component').should('not.have.class', 'is-active')
      trigger().should('have.attr', 'aria-expanded', 'false')
    })

    it('keeps Tab inside the drawer while it is open', () => {
      trigger().click()

      // Focus the last focusable item, then Tab forward: the controller wraps
      // back to the first instead of letting focus escape behind the scrim.
      cy.get('.side-menu-component')
        .find('a[href], button:not([disabled])')
        .filter(':visible')
        .last()
        .focus()

      cy.document().trigger('keydown', { key: 'Tab', bubbles: true })

      cy.focused().should($el => {
        expect($el.closest('.side-menu-component')).to.have.length(1)
      })
    })

    it('does not trap Tab once the drawer is closed', () => {
      cy.get('.side-menu-component').should('not.have.class', 'is-active')
      trigger().focus()
      cy.document().trigger('keydown', { key: 'Tab', bubbles: true })
      cy.focused().should('have.attr', 'data-controller').and('contain', 'side-menu-trigger')
    })
  })

  context('expandable groups on mobile', () => {
    // The mobile override (max-width: 1023.98px) forces the sidebar to
    // expanded width and hides `.side-menu-collapsed` markup, so the new
    // collapsed-state flyout never appears on mobile. Users get the
    // accordion instead — tapping a parent expands children inline.
    beforeEach(() => {
      cy.viewport('iphone-x') // 375 x 812
      cy.visit('/bali/side_menu/collapsible')
      cy.get('.side-menu-component', { timeout: 5000 }).should('exist')
      // No trigger in this preview's chrome, so open the drawer through the
      // same window event every trigger dispatches.
      cy.window().then(win => {
        win.dispatchEvent(new win.CustomEvent('bali:side-menu:open'))
      })
      cy.get('.side-menu-component').should('have.class', 'is-active')
    })

    it('hides the collapsed-state flyout markup', () => {
      // Markup exists in the DOM but the mobile override sets display:none.
      cy.get('.side-menu-collapsed-flyout').should('not.be.visible')
    })

    it('shows the expanded accordion for groups with children', () => {
      cy.contains('.side-menu-expanded', 'Projects').should('be.visible')
    })

    it('keeps child links in the DOM inside the accordion content', () => {
      // The accordion is the only path to children on mobile. Confirm
      // children render inside `.collapse-content` (the accordion's
      // expandable region) so users can reach them by opening it.
      cy.contains('.collapse', 'Projects')
        .find('.collapse-content a[href="/projects/active"]')
        .should('exist')
    })
  })
})
