// Bali::Overflow (#1676): a box cut at its maximum height that fades and offers
// «Show all» only while it hides content, measured at a phone's width.
describe('Bali::Overflow', () => {
  const box = '#minutes-content'
  const button = '#minutes button'
  const style = (selector, property, pseudo = null) =>
    cy.get(selector).then(($el) => getComputedStyle($el[0], pseudo)[property])

  // Every element the page's ResizeObservers watch, for as long as they watch it.
  const recordObserved = {
    onBeforeLoad (win) {
      const Native = win.ResizeObserver
      win.observed = new Set()
      win.ResizeObserver = class extends Native {
        observe (element, options) { win.observed.add(element); return super.observe(element, options) }
        unobserve (element) { win.observed.delete(element); return super.unobserve(element) }
      }
    }
  }

  const refreshByMorph = (selector) => {
    cy.document().then((doc) => {
      doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
      doc.querySelector(selector).setAttribute('data-before-refresh', '')
    })
    cy.window().then(win => new Cypress.Promise((resolve) => {
      win.document.addEventListener('turbo:morph', resolve, { once: true })
      win.Turbo.visit(win.location.href, { action: 'replace' })
    }))
    cy.get('[data-before-refresh]').should('not.exist')
  }

  beforeEach(() => cy.viewport(390, 844))

  it('fades and offers the button while the box hides content, and neither when it all fits', () => {
    cy.visit('/bali/overflow/default')
    cy.get('#minutes').should('have.attr', 'data-overflowing')
    style(box, 'maxHeight').should('eq', '320px')
    style(box, 'display', '::after').should('eq', 'block')
    style(box, 'backgroundImage', '::after').should('match', /^linear-gradient\(to top, oklch\(1 0 0\) 0%/)
    cy.get(button).should('be.visible').and('have.attr', 'aria-controls', 'minutes-content')

    cy.visit('/bali/overflow/default?items=2')
    cy.get(`${box} li`).should('have.length', 2)
    cy.get('#minutes').should('not.have.attr', 'data-overflowing')
    style(box, 'display', '::after').should('eq', 'none')
    style('#minutes .overflow-actions', 'display').should('eq', 'none')
  })

  // Six items are 328px under a 320px cap: 8px hidden, less than the fade's 40px.
  it('fades when the content passes the cap by less than the fade', () => {
    cy.visit('/bali/overflow/default?items=6')
    cy.get(`${box} ol`).should(($ol) => expect($ol[0].offsetHeight).to.be.within(321, 359))
    cy.get('#minutes').should('have.attr', 'data-overflowing')
    cy.get(button).should('be.visible')
  })

  it('shows it whole on «Show all» and hands the focus to the box', () => {
    cy.visit('/bali/overflow/default')
    cy.get('#minutes').should('have.attr', 'data-overflowing')
    cy.get(button).click()
    style(box, 'maxHeight').should('eq', 'none')
    cy.get(box).should(($box) => expect($box[0].scrollHeight).to.eq($box[0].clientHeight))
    cy.get('#minutes').should('not.have.attr', 'data-overflowing')
    cy.get(button).should('have.attr', 'aria-expanded', 'true').and('not.be.visible')
    cy.focused().should('have.id', 'minutes-content')
  })

  it('lets the caller set the height and the fade\'s ground, and still opens past them', () => {
    cy.visit('/bali/overflow/custom_height')
    style('.overflow-content', 'maxHeight').should('eq', '160px')
    style('.overflow-content', 'backgroundImage', '::after').should('match', /^linear-gradient\(to top, oklch\(0\.98 0 0\) 0%/)
    cy.get('.overflow-component button').click()
    style('.overflow-content', 'maxHeight').should('eq', 'none')
  })

  it('keeps the box cut with no button where the caller hides the button row', () => {
    cy.viewport(1280, 900)
    cy.visit('/bali/overflow/custom_height')
    cy.get('.overflow-component').should('have.attr', 'data-overflowing')
    style('.overflow-content', 'maxHeight').should('eq', '384px')
    cy.get('.overflow-component button').should('not.be.visible')
  })

  it('leaves a height the caller marks with ! on the opened box', () => {
    cy.visit('/bali/overflow/important_height')
    cy.get(button).click()
    cy.get('#minutes').should('have.class', 'is-open')
    style(box, 'maxHeight').should('eq', `${844 * 0.7}px`)
  })

  // Six items are 328px under the 320px cap; with the sixth on one line they are 304px, which
  // fits, but the box stays at its cap with the fade's 40px under them.
  it('lets the fade and the button go when the content shrinks to just under the cap', () => {
    cy.visit('/bali/overflow/default')
    cy.get('#minutes').should('have.attr', 'data-overflowing')
    cy.get(`${box} li`).then(($items) => {
      $items.slice(6).remove()
      $items[5].textContent = 'Point 6.'
    })
    cy.get(`${box} ol`).should(($ol) => expect($ol[0].offsetHeight).to.be.within(281, 319))
    cy.get('#minutes').should('not.have.attr', 'data-overflowing')
  })

  // A morph writes the server's markup back: shut, and without `data-overflowing`.
  context('through a morph', () => {
    it('keeps the box measured', () => {
      cy.visit('/bali/overflow/default')
      cy.get('#minutes').should('have.attr', 'data-overflowing')
      refreshByMorph('#minutes')
      cy.get('#minutes').should('have.attr', 'data-overflowing')
      cy.get(button).should('be.visible')
    })

    it('keeps the box open when the reader opened it', () => {
      cy.visit('/bali/overflow/default')
      cy.get(button).click()
      style(box, 'maxHeight').should('eq', 'none')
      refreshByMorph('#minutes')
      style(box, 'maxHeight').should('eq', 'none')
      cy.get(button).should('have.attr', 'aria-expanded', 'true').and('not.be.visible')
    })

    // With no `id:` the box's id is new on every render, so the morph replaces the box and its
    // content: the observers have to follow the new nodes.
    it('watches the content it shows, and the new content after a morph', () => {
      const watched = () => cy.window().should((win) => {
        expect(win.observed.has(win.document.querySelector('[data-overflow-target="box"]')), 'box').to.eq(true)
        expect(win.observed.has(win.document.querySelector('[data-overflow-target="content"]')), 'content').to.eq(true)
      })
      cy.visit('/bali/overflow/custom_height', recordObserved)
      cy.get('.overflow-component').should('have.attr', 'data-overflowing')
      watched()
      cy.get('.overflow-content').invoke('attr', 'id').then((before) => {
        refreshByMorph('.overflow-component')
        cy.get('.overflow-content').invoke('attr', 'id').should('not.eq', before)
      })
      watched()
      cy.get('.overflow-content li').then(($items) => $items.slice(2).remove())
      cy.get('.overflow-component').should('not.have.attr', 'data-overflowing')
    })
  })
})
