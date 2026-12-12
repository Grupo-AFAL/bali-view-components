// #1764 — a group added in the browser comes from a <template>, and so does each row added inside
// it: filters_controller.js#updateTemplateIndices has to give the group's index to both, or the
// row submits under `q[g][NaN]`, a group of its own.
const movies = () => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies`

describe('A condition added to a group added in the browser', () => {
  const group = (index) => cy.get(`.filter-group[data-filter-group-index-value="${index}"]`)
  const groupRow = (index, at) => group(index).find('[data-controller="condition"]').eq(at)

  it("submits under its group's index", () => {
    cy.visit(movies())
    cy.get('[data-action="click->filters#toggleDropdown"]').first().click()
    cy.get('[data-filters-target="addGroupButton"]:visible').click()
    group(1).find('[data-action="filter-group#addCondition"]').click()
    groupRow(1, 1).find('[data-condition-target="attribute"]').select('budget')
    groupRow(1, 1).find('[data-condition-target="valueContainer"] input').type('160000000')
    cy.get('.filters button').contains('Apply').click()

    cy.location('search').should((search) => {
      expect(decodeURIComponent(search)).to.include('q[g][1][budget_eq]=160000000')
    })
  })
})
