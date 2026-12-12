// #1764 — a "between" travels as its `_gteq` and `_lteq` side by side in its group, so in an OR
// group it read "≥ a or ≤ b", nearly every row. Choosing one holds the group on AND
// (filter_group_controller.js#holdRangeCombinator, FilterGroup::Component::RANGE_LOCKED_OR), so
// what Apply sends is always one range.
const movies = () => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies`
const reason = 'A “between” condition is one range, so its group combines with AND.'

describe('A between condition beside an OR', () => {
  const openPanel = () => cy.get('[data-action="click->filters#toggleDropdown"]').first().click()
  const apply = () => cy.get('.filters button').contains('Apply').click()
  const row = (index) => cy.get('.filter-group [data-controller="condition"]').eq(index)
  const attribute = (index) => row(index).find('[data-condition-target="attribute"]')
  const operator = (index) => row(index).find('[data-condition-target="operator"]')
  const groupCombinator = () => cy.get('input[name="q[g][0][m]"]')
  const orButtons = () => cy.get('.filter-group [data-combinator="or"]')
  const addCondition = () => cy.get('.filter-group [data-action="filter-group#addCondition"]').click()

  // The query Apply sent: the group's combinator, and both ends of the budget range.
  const expectOneRange = () =>
    cy.location('search').should((search) => {
      const query = decodeURIComponent(search)
      expect(query).to.include('q[g][0][m]=and')
      expect(query).to.include('q[g][0][budget_gteq]=160000000')
      expect(query).to.include('q[g][0][budget_lteq]=170000000')
    })

  const fillBudget = (index) => {
    row(index).find('[data-condition-target="rangeStart"]').type('160000000')
    row(index).find('[data-condition-target="rangeEnd"]').type('170000000')
  }

  it('hides OR, with the reason, while a row of its group has between chosen', () => {
    cy.visit(movies())
    openPanel()
    attribute(0).select('budget')
    operator(0).select('between')
    addCondition()

    orButtons().should('have.length', 1).and('not.be.visible')
    cy.contains(reason).should('be.visible')

    operator(0).select('gteq')

    orButtons().should('be.visible')
    cy.contains(reason).should('not.be.visible')
  })

  it('turns an OR group to AND when between is chosen in it, and sends one range', () => {
    cy.visit(movies())
    openPanel()
    attribute(0).select('genre')
    addCondition()
    orButtons().click()
    groupCombinator().should('have.value', 'or')

    attribute(1).select('budget')
    operator(1).select('between')

    groupCombinator().should('have.value', 'and')
    cy.get('.filter-group [data-combinator="and"]').should('have.attr', 'aria-pressed', 'true')
    cy.contains(reason).should('be.visible')
    row(0).find('[data-condition-target="valueContainer"] select').select('Sci-Fi', { force: true })
    fillBudget(1)
    apply()

    expectOneRange()
  })

  // No toggle to press in a group of one row, but its hidden `m` still says OR when the URL did.
  it('sends AND from a group of one row that arrived as OR', () => {
    cy.visit(`${movies()}?q[g][0][genre_eq]=Drama&q[g][0][m]=or`)
    openPanel()
    groupCombinator().should('have.value', 'or')

    attribute(0).select('budget')
    operator(0).select('between')
    fillBudget(0)
    apply()

    expectOneRange()
  })

  // FilterGroupParser#parse_filter_group folds the pair into one "between" only under AND.
  it('draws a pair that arrived under OR as the two rows it applies, OR kept', () => {
    cy.visit(`${movies()}?q[g][0][m]=or&q[g][0][budget_gteq]=160000000&q[g][0][budget_lteq]=170000000`)
    openPanel()

    operator(0).should('have.value', 'gteq')
    operator(1).should('have.value', 'lteq')
    groupCombinator().should('have.value', 'or')
    orButtons().should('be.visible')
  })

  // `budget` declares only "between" there, so picking it in an OR group already chooses one.
  it('turns an OR group to AND when a between-only attribute is picked', () => {
    cy.visit('/bali/data_table/complete')
    openPanel()
    attribute(0).select('genre')
    addCondition()
    orButtons().click()
    groupCombinator().should('have.value', 'or')

    attribute(1).select('budget')

    operator(1).should('have.value', 'between')
    groupCombinator().should('have.value', 'and')
    orButtons().should('not.be.visible')
  })
})
