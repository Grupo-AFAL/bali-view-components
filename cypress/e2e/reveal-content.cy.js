describe('Reveal content', () => {
  // `select-none` on the root reached everything it reveals: an open FAQ answer could not be
  // selected or copied (#1692).
  it('can be selected once revealed', () => {
    cy.visit('/bali/reveal/default?opened=true')

    cy.get('.reveal-content p').first().should(($p) => {
      expect(getComputedStyle($p[0]).userSelect).to.equal('auto')
    })
  })
})
