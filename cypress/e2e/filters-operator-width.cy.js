// #1671 — the operator column cut its longest labels ("no comienza con" read "no comien…"), and
// the two halves of a numeric "between" cut a 9-digit amount. A <select>'s own text is not in
// its scrollWidth, so each label is measured on a clone that sizes to its content.
describe('Filters panel widths', () => {
  const movies = (query) => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies${query}`
  const longest = {
    es: 'q[g][0][m]=and&q[g][0][name_not_i_start]=x&q[g][0][genre_not_in][]=Drama&q[g][0][created_at_gteq]=2026-05-01',
    en: 'q[g][0][m]=and&q[g][0][name_not_i_start]=x&q[g][0][name_not_i_end]=y&q[g][0][genre_not_in][]=Drama'
  }

  const openPanel = (query) => {
    cy.viewport(1280, 900)
    cy.visit(movies(query))
    cy.get('[data-filters-target="dropdown"] > button').click()
    cy.get('[data-filters-target="dropdownContent"]').should('be.visible')
  }

  const unclipped = (select) => {
    const probe = select.cloneNode(true)
    probe.style.width = 'auto'
    probe.style.fieldSizing = 'content'
    probe.innerHTML = `<option>${select.selectedOptions[0].text}</option>`
    select.parentElement.appendChild(probe)
    const wanted = probe.getBoundingClientRect().width
    probe.remove()
    return wanted <= select.getBoundingClientRect().width
  }

  Object.entries(longest).forEach(([locale, query]) => {
    it(`shows every operator whole in ${locale}`, () => {
      openPanel(`?locale=${locale}&${query}`)

      cy.get('[data-filters-target="form"] [data-condition-target="operator"]').should(($selects) => {
        const clipped = [...$selects].filter((select) => !unclipped(select)).map((select) => select.selectedOptions[0].text.trim())
        expect(clipped).to.deep.equal([])
      })
    })
  })

  it('keeps a 9-digit amount whole on both ends of "between"', () => {
    openPanel('?locale=es&q[g][0][m]=and&q[g][0][budget_gteq]=160000000&q[g][0][budget_lteq]=990000000')

    cy.get('[data-filters-target="form"] .filters-number-range input[type="number"]').should(($inputs) => {
      expect($inputs).to.have.length(2)
      $inputs.each((_, input) => expect(input.scrollWidth, input.value).to.be.at.most(input.clientWidth))
    })
  })

  it('leaves a date range the room it had', () => {
    openPanel('?locale=es&q[g][0][m]=and&q[g][0][created_at_gteq]=2026-05-28&q[g][0][created_at_lteq]=2026-05-30')

    cy.get('[data-filters-target="form"] [data-condition-target="valueContainer"]').should(($value) => {
      expect($value[0].getBoundingClientRect().width).to.be.at.least(191)
    })
  })
})
