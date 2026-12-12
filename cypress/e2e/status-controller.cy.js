describe('StatusController', () => {
  context('editable status pill', () => {
    beforeEach(() => {
      cy.visit('/bali/status/editable')
    })

    it('opens the options panel on click', () => {
      cy.get('.status-panel').should('not.be.visible')
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-panel').first().should('be.visible')
      cy.get('.status-option[role="option"]').should('have.length.greaterThan', 1)
    })

    it('closes on Escape', () => {
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-panel').first().should('be.visible')
      cy.get('body').type('{esc}')
      cy.get('.status-panel').first().should('not.be.visible')
    })

    it('closes on outside click', () => {
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-panel').first().should('be.visible')
      cy.get('body').click('bottomRight')
      cy.get('.status-panel').first().should('not.be.visible')
    })

    // NOTE: `form_with method: :patch` renders <form method="post"> plus a
    // hidden _method=patch field, so the wire request is POST (Rack method
    // override), NOT PATCH. Intercept POST — matching the drawer spec. The
    // body carries `_method=patch` and the clicked button's name/value.
    it('submits the form with the chosen value when an option is selected', () => {
      cy.intercept('POST', '/lookbook*', {
        headers: { 'Content-Type': 'text/vnd.turbo-stream.html' },
        body: '<turbo-stream action="append" target="stream-target"><template><p id="stream-result">ok</p></template></turbo-stream>'
      }).as('submit')

      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-option[value="done"]').first().click()

      cy.wait('@submit').its('request.body').should('include', 'thing%5Bstatus%5D=done')
    })

    it('submits an empty value when the clear X is clicked', () => {
      cy.intercept('POST', '/lookbook*', {
        headers: { 'Content-Type': 'text/vnd.turbo-stream.html' },
        body: '<turbo-stream action="append" target="stream-target"><template><p>ok</p></template></turbo-stream>'
      }).as('clear')

      cy.get('.status-pill__clear').first().click({ force: true })
      // thing[status] is the last form param, so its empty value is followed by
      // end-of-body or the next '&' — match either, don't assume a trailing '&'.
      cy.wait('@clear').its('request.body').should('match', /thing%5Bstatus%5D=(&|$)/)
    })
  })

  // A transformed ancestor becomes the containing block of its `fixed`
  // descendants, so `left: <viewport x>` gets measured from that ancestor's edge
  // instead of from the viewport. Inside a Drawer — which animates with
  // translateX — that used to throw the panel about 1000px off screen.
  context('inside a transformed ancestor', () => {
    beforeEach(() => {
      cy.visit('/bali/status/in_transformed_ancestor')
    })

    it('keeps the panel inside the viewport', () => {
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-panel').first().should('be.visible').then(($panel) => {
        const panel = $panel[0].getBoundingClientRect()
        expect(panel.width).to.be.greaterThan(0)
        expect(panel.left).to.be.at.least(0)
        expect(panel.right).to.be.at.most(Cypress.config('viewportWidth'))
        expect(panel.top).to.be.at.least(0)
      })
    })

    it('anchors the panel to its trigger', () => {
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('[data-status-target="trigger"]').first().then(($trigger) => {
        const trigger = $trigger[0].getBoundingClientRect()
        cy.get('.status-panel').first().then(($panel) => {
          const panel = $panel[0].getBoundingClientRect()
          expect(Math.abs(panel.left - trigger.left)).to.be.lessThan(2)
          expect(panel.top).to.be.greaterThan(trigger.top)
        })
      })
    })
  })

  context('inside an overflow container', () => {
    beforeEach(() => {
      cy.visit('/bali/status/in_table')
    })

    it('renders the panel above the table without clipping', () => {
      cy.get('[data-status-target="trigger"]').first().click()
      cy.get('.status-panel').first().should('be.visible').then(($panel) => {
        // position:fixed panels are laid out against the viewport, not the
        // overflow-x-auto ancestor, so the panel is not clipped.
        expect($panel[0].getBoundingClientRect().height).to.be.greaterThan(0)
      })
    })

    // The second row's first cell is taller than the pill. On the first open the panel was
    // still in the cell when the trigger was measured, and the pill sat higher there than it
    // does once the panel is `fixed`: the panel opened ~15px off and stayed there until a
    // `scroll` or `resize` measured again (#1595).
    it('anchors the panel to the trigger on the first open, not on the next resize', () => {
      cy.get('[data-status-target="trigger"]').eq(1).click()
      cy.get('.status-panel').eq(1).should('be.visible').then(($panel) => {
        const panel = $panel[0]
        const trigger = panel.closest('[data-controller~="status"]')
          .querySelector('[data-status-target="trigger"]').getBoundingClientRect()
        const top = panel.getBoundingClientRect().top

        expect(top - trigger.bottom, 'gap between trigger and panel').to.be.closeTo(8, 1)

        panel.ownerDocument.defaultView.dispatchEvent(new Event('resize'))
        expect(panel.getBoundingClientRect().top, 'top after a resize').to.be.closeTo(top, 0.5)
      })
    })
  })
})
