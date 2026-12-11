// #1612 — `connect()` awaits the import of slim-select, so a host that inserts a select and wants
// to focus it had nothing to wait on. The `ready_event` preview is the "Ready event" example in
// docs/guides/form-builder.md: its template and its `group-picker` controller as written there.
describe('SlimSelect ready event', () => {
  it('lets a host focus a select it inserts, once it has its widget', () => {
    cy.visit('/bali/form/slim_select/ready_event')

    cy.contains('button', 'Add a group').click()

    cy.get('[data-group-picker-target="list"] .ss-main').should('have.length', 1)
    cy.focused().should('have.class', 'ss-main').and($main => {
      expect($main[0].closest('[data-group-picker-target="list"]')).to.not.equal(null)
    })
  })
})
