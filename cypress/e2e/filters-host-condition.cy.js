// #1684 — a condition the host applies (`filter_attribute ..., ransack: false`) combines only
// with AND: the host narrows the result after Ransack, so an OR around it would be a union
// nobody computes. The preview opens with OR pressed in the first group and between groups.
describe('Filters: a condition the host applies', () => {
  const firstAttribute = () => cy.get('[data-filter-group-index-value="0"] [data-condition-target="attribute"]').first()
  const reason = 'This page applies one of these conditions itself, so they combine with AND.'

  beforeEach(() => {
    cy.visit('/bali/filters/host_condition')
    cy.get('input[name="q[m]"]').should('have.value', 'or')
  })

  it('turns every OR into AND, with the reason, once the host attribute is picked', () => {
    cy.contains(reason).should('not.be.visible')

    firstAttribute().select('pending_for')

    cy.get('[data-combinator="or"]').should('not.be.visible')
    cy.get('[data-combinator="and"]').each($and => expect($and).to.have.attr('aria-pressed', 'true'))
    cy.get('input[name="q[m]"]').should('have.value', 'and')
    cy.get('input[name="q[g][0][m]"]').should('have.value', 'and')
    cy.contains(reason).should('be.visible')
  })

  it('keeps OR hidden on a group added after the host attribute was picked', () => {
    firstAttribute().select('pending_for')
    cy.get('[data-filters-target="addGroupButton"]:visible').click()

    cy.get('[data-combinator="or"]').should('have.length.greaterThan', 2).and('not.be.visible')
    cy.get('input[name="q[m]"]').each($m => expect($m).to.have.value('and'))
  })

  it('brings OR back once the host attribute is gone', () => {
    firstAttribute().select('pending_for')
    cy.get('[data-combinator="or"]').should('not.be.visible')

    firstAttribute().select('status')

    cy.get('[data-combinator="or"]').each($or => expect($or).to.be.visible)
    cy.contains(reason).should('not.be.visible')
  })
})
