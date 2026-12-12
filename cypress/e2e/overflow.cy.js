// Bali::Overflow (#1676): a box cut at its maximum height that fades and offers
// «Show all» only while it hides content, measured at a phone's width.
describe('Bali::Overflow', () => {
  const box = '#minutes-content'
  const button = '#minutes button'
  const style = (selector, property, pseudo = null) =>
    cy.get(selector).then(($el) => getComputedStyle($el[0], pseudo)[property])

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
    style(box, 'maxHeight').should('eq', '160px')
    style(box, 'backgroundImage', '::after').should('match', /^linear-gradient\(to top, oklch\(0\.98 0 0\) 0%/)
    cy.viewport(1280, 900)
    style(box, 'maxHeight').should('eq', '384px')
    cy.get(button).click()
    style(box, 'maxHeight').should('eq', 'none')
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
    const refreshByMorph = () => {
      cy.document().then((doc) => {
        doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
        doc.getElementById('minutes').setAttribute('data-before-refresh', '')
      })
      cy.window().then(win => new Cypress.Promise((resolve) => {
        win.document.addEventListener('turbo:morph', resolve, { once: true })
        win.Turbo.visit(win.location.href, { action: 'replace' })
      }))
      cy.get('[data-before-refresh]').should('not.exist')
    }

    it('keeps the box measured', () => {
      cy.visit('/bali/overflow/default')
      cy.get('#minutes').should('have.attr', 'data-overflowing')
      refreshByMorph()
      cy.get('#minutes').should('have.attr', 'data-overflowing')
      cy.get(button).should('be.visible')
    })

    it('keeps the box open when the reader opened it', () => {
      cy.visit('/bali/overflow/default')
      cy.get(button).click()
      style(box, 'maxHeight').should('eq', 'none')
      refreshByMorph()
      style(box, 'maxHeight').should('eq', 'none')
      cy.get(button).should('have.attr', 'aria-expanded', 'true').and('not.be.visible')
    })
  })
})
