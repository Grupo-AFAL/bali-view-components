// SlimSelect's own local filter lowercased both sides and looked for the term in one piece: a term
// typed without its accent found nothing, and neither did a first name and a surname with a
// middle name between them in the option.
const PREVIEW = '/bali/form/slim_select/search_by_words'

describe('SlimSelect local search', () => {
  const shownFor = (term) => {
    cy.get('.ss-content.ss-open .ss-search input').clear().type(term)
    return cy.get('.ss-content.ss-open .ss-list .ss-option:visible')
  }

  beforeEach(() => {
    cy.visit(PREVIEW)
    cy.get('.ss-main').first().click()
  })

  // No two terms in a row expect the same list: the search is debounced, and an assertion that
  // the previous term's list also satisfies passes before the new term is filtered.
  it('finds every word typed, in any order, without the words between them', () => {
    shownFor('juan perez').should('have.length', 1).and('have.text', 'Juan Carlos Pérez López')
    shownFor('hernandez maria').should('have.length', 1).and('have.text', 'María José Hernández Núñez')
    shownFor('perez juan').should('have.length', 1).and('have.text', 'Juan Carlos Pérez López')
    shownFor('rocio almazan').should('have.length', 1).and('have.text', 'Rocío Almazán Ortiz')
    shownFor('perez, juan').should('have.length', 1).and('have.text', 'Juan Carlos Pérez López')
  })

  it('finds accented options from a term typed without accents, in any case', () => {
    shownFor('perez').should('have.length', 2)
    shownFor('nunez').should('have.length', 1).and('have.text', 'María José Hernández Núñez')
    shownFor('PEREZ').should('have.length', 2)
    shownFor('rocio').should('have.length', 1).and('have.text', 'Rocío Almazán Ortiz')
  })

  it('still finds them from a term typed with accents', () => {
    shownFor('Pérez').should('have.length', 2)
    shownFor('muñoz').should('have.length', 1).and('have.text', 'Ana García Muñoz')
  })

  it('finds nothing when one of the words is in no option', () => {
    shownFor('juan garcia').should('have.length', 0)
    cy.get('.ss-content.ss-open .ss-status').should('have.text', 'No results')
  })
})
