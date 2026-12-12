import { cdp, frameAt } from '../support/accessibility_tree'

// #1698 — below `sm` the trigger shows only its icon, and its text was `hidden`, which takes it
// out of the accessibility tree too: a screen reader announced a bare "button". The name is read
// from Chromium's accessibility tree, which is what a screen reader is handed.
describe('Filters trigger accessible name', () => {
  const trigger = '[data-filters-target="dropdown"] > button'

  const triggerName = () =>
    cy.url().then((url) =>
      cdp('Page.getFrameTree')
        .then(({ frameTree }) => cdp('DOM.getFrameOwner', { frameId: frameAt(frameTree, url).id }))
        .then(({ backendNodeId }) => cdp('DOM.describeNode', { backendNodeId, depth: 1, pierce: true }))
        .then(({ node }) => cdp('DOM.resolveNode', { backendNodeId: node.contentDocument.backendNodeId }))
        .then(({ object }) =>
          cdp('Runtime.callFunctionOn', {
            objectId: object.objectId,
            functionDeclaration: `function () { return this.querySelector('${trigger}') }`
          })
        )
        .then(({ result }) => cdp('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false }))
        .then(({ nodes }) => `${nodes[0].role.value} «${nodes[0].name?.value ?? ''}»`)
    )

  const movies = (query = '') => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies${query}`

  it('keeps its name on a phone, where the text is not painted', () => {
    cy.viewport(390, 844)
    cy.visit(movies())
    cy.get(trigger).should('be.visible')

    triggerName().should('equal', 'button «Filters»')
  })

  it('keeps the applied count in that name', () => {
    cy.viewport(390, 844)
    cy.visit(movies('?q[g][0][m]=and&q[g][0][genre_eq]=Drama'))
    cy.get(`${trigger} .badge`).should('have.text', '1')

    triggerName().should('equal', 'button «Filters 1»')
  })

  it('paints the text from sm up', () => {
    cy.viewport(1280, 800)
    cy.visit(movies())
    cy.contains(trigger, 'Filters').find('span').filter(':contains("Filters")')
      .should(($span) => expect($span[0].getBoundingClientRect().width).to.be.greaterThan(20))

    triggerName().should('equal', 'button «Filters»')
  })
})
