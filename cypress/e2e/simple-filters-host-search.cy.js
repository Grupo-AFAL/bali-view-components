// #1684 / #1733 — a quick search the host applies: the box submits under its own name, with no
// Ransack predicate, and carries the host's attributes (here a native datalist of suggestions).
describe('SimpleFilters: a search the host applies', () => {
  const box = 'input[aria-label="Search by name"]'

  beforeEach(() => {
    cy.visit('/bali/data_table/simple_filters/host_search')
  })

  it('offers the host suggestions on the box', () => {
    cy.get(box).should('have.attr', 'list', 'host-search-names')
    cy.get('datalist#host-search-names option').should('have.length', 3)
  })

  it('submits the term under q[name], with no predicate', () => {
    cy.get(box).type('Ana García')
    cy.get(box).then($box => {
      const fields = [...new FormData($box[0].form).keys()]
      expect(new FormData($box[0].form).get('q[name]')).to.equal('Ana García')
      expect(fields.filter(key => key.endsWith('_cont]'))).to.deep.equal([])
    })
  })
})
