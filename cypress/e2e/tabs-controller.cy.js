describe('TabsController', () => {
  context('default tabs', () => {
    beforeEach(() => {
      cy.visit('/bali/tabs/basic')
    })

    it('sets tab active on click', () => {
      // DaisyUI tabs use direct <a role="tab" class="tab"> elements (no li wrapper)
      // Use .first() to target only the component preview, not Lookbook's own tabs
      cy.get('[role="tablist"] .tab:nth-child(2)').first().click()
      cy.get('[role="tablist"] .tab:nth-child(2)').first().should('have.class', 'tab-active')
    })

    it('shows a tab content on click', () => {
      cy.get('[role="tablist"] .tab:nth-child(2)').first().click()

      cy.get('.tabs-content [role="tabpanel"]:nth-child(2)').first().should(
        'not.have.class',
        'hidden'
      )
      cy.get('.tabs-content [role="tabpanel"]:nth-child(2)').first().should(
        'contain',
        'Tab two content'
      )
    })
  })

  context('tabs content on demand', () => {
    beforeEach(() => {
      cy.visit('/bali/tabs/on_demand')
    })

    it('load tab content on click', () => {
      // In DaisyUI, data-content-loaded is set on the tab element itself (not li)
      // Use .first() to target only the component preview, not Lookbook's own tabs
      cy.get('[role="tablist"] .tab:nth-child(3)').first().should(
        'not.have.attr',
        'data-content-loaded'
      )

      cy.intercept('GET', '/tab3*').as('loadTab3')
      cy.get('[role="tablist"] .tab:nth-child(3)').first().click()
      cy.wait('@loadTab3')
      cy.get('[role="tablist"] .tab:nth-child(3)').first().should('have.attr', 'data-content-loaded')
    })

    // #1428
    const failedPanel = () => cy.get('.tabs-content [role="tabpanel"]:nth-child(2) .alert-error').first()

    it('says the content failed to load in the language of the page', () => {
      cy.intercept('GET', '/tab2*', { statusCode: 500, body: '' })
      cy.visit('/bali/tabs/on_demand?locale=es')

      cy.get('[role="tablist"] .tab:nth-child(2)').first().click()

      failedPanel().should('have.attr', 'role', 'alert').and('have.text', 'No se pudo cargar el contenido')
    })

    it('says so too when the request never gets an answer', () => {
      cy.intercept('GET', '/tab2*', { forceNetworkError: true })
      cy.visit('/bali/tabs/on_demand?locale=es')

      cy.get('[role="tablist"] .tab:nth-child(2)').first().click()

      failedPanel().should('have.text', 'No se pudo cargar el contenido')
    })
  })

  // `wrap: false` (#1674): one row that scrolls sideways, opened on the active tab, which the
  // preview puts last in a row three times wider than its 320px box.
  context('single row', () => {
    beforeEach(() => {
      cy.viewport(390, 700)
      cy.visit('/bali/tabs/navigation')
    })

    ;['#single-row-links', '#single-row-panels'].forEach((id) => {
      it(`opens ${id} scrolled to the active tab, without scrolling the page`, () => {
        cy.get(`${id} [data-tabs-target="strip"]`).should(($strip) => {
          const strip = $strip[0]
          const tabs = [...strip.querySelectorAll(':scope > .tab')]
          const active = strip.querySelector(':scope > .tab-active')
          const box = strip.getBoundingClientRect()
          const activeBox = active.getBoundingClientRect()

          expect(new Set(tabs.map(tab => Math.round(tab.getBoundingClientRect().top))).size, 'rows').to.eq(1)
          expect(strip.scrollWidth, 'the row overflows').to.be.greaterThan(strip.clientWidth)
          expect(activeBox.left, 'active tab starts inside').to.be.at.least(box.left - 0.5)
          expect(activeBox.right, 'active tab ends inside').to.be.at.most(box.right + 0.5)
        })
        cy.window().its('scrollY').should('eq', 0)
      })
    })
  })

  // A disabled panel tab (#1726) takes focus from the arrow keys, so its reason is read, but
  // the panel that was open stays open: trigger/component.rb#disable writes the
  // `aria-disabled` index.js#handleKeydown reads.
  context('disabled panel tab', () => {
    beforeEach(() => {
      cy.visit('/bali/tabs/navigation')
    })

    it('is focused by the arrow keys and leaves the open panel open', () => {
      cy.get('#disabled-panels [role="tab"]').first().focus().type('{rightArrow}')

      cy.focused().should('have.attr', 'aria-disabled', 'true')
      cy.get('#disabled-panels-tabpanel-0').should('not.have.class', 'hidden')
      cy.get('#disabled-panels-tabpanel-1').should('have.class', 'hidden')
      cy.get('#disabled-panels [role="tab"]').first().should('have.attr', 'aria-selected', 'true')
    })
  })
})
