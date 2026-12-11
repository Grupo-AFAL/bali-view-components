// The ✕ of a `removable:` Tag (#1634): tag/index.js reads the value the component wrote and sends
// it in `bali:tag:remove`, the half of the contract test/bali/components/tag_test.rb cannot see.
describe('tag remove', () => {
  const button = (name) => `[aria-label="Remove ${name}"]`
  const tags = () => cy.get('.tags-component .tag-component')

  beforeEach(() => {
    cy.visit('/bali/tag/removable')
    cy.get('[data-controller~="tag"]').should('have.length', 3)
  })

  it('sends bali:tag:remove with the value up the page, and the tag leaves it', () => {
    const seen = []
    cy.document().then((doc) => doc.addEventListener('bali:tag:remove', ({ detail }) => seen.push(detail.value)))

    cy.get(button('Bruno Paz')).click()

    cy.wrap(seen).should('deep.equal', ['bruno@example.com'])
    tags().should(($tags) => {
      expect([...$tags].map(tag => tag.textContent.trim())).to.deep.equal(['Ana García', 'Carla Vega'])
    })
  })

  it('keeps the tag when a listener cancels the event', () => {
    cy.document().then((doc) => doc.addEventListener('bali:tag:remove', (event) => event.preventDefault()))

    cy.get(button('Bruno Paz')).click()

    // The controller removes the tag in the click's own task, so it would be gone by now.
    tags().should('have.length', 3)
  })

  it('hands the focus to the next ✕, and to the one before after the last', () => {
    cy.get(button('Bruno Paz')).focus().type('{enter}')
    cy.focused().should('have.attr', 'aria-label', 'Remove Carla Vega')

    cy.focused().type('{enter}')
    cy.focused().should('have.attr', 'aria-label', 'Remove Ana García')
    tags().should('have.length', 1)
  })
})
