// SlimSelect's own local filter only lowercased both sides: a term typed without its accent
// found nothing, the same term with it found the option.
const PREVIEW = '/bali/form/slim_select/accented_options'

describe('SlimSelect local search', () => {
  const shownFor = (term) => {
    cy.get('.ss-content.ss-open .ss-search input').clear().type(term)
    return cy.get('.ss-content.ss-open .ss-list .ss-option:visible')
  }

  beforeEach(() => {
    cy.visit(PREVIEW)
    cy.get('.ss-main').first().click()
  })

  it('finds accented options from a term typed without accents, in any case', () => {
    shownFor('credito').should('have.length', 1).and('have.text', 'Gerente de Crédito y Cobranza')
    shownFor('CREDITO').should('have.length', 1).and('have.text', 'Gerente de Crédito y Cobranza')
    shownFor('almacen').should('have.length', 1).and('have.text', 'Jefe de Almacén')
  })

  it('still finds them from a term typed with accents', () => {
    shownFor('CRÉDITO').should('have.length', 1).and('have.text', 'Gerente de Crédito y Cobranza')
    shownFor('nómina').should('have.length', 1).and('have.text', 'Auxiliar de Nómina')
  })
})
