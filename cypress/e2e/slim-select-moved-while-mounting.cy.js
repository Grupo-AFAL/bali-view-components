import { holdChunk } from '../support/chunks'

// A select moved while its first mount waits for slim-select's chunk: Stimulus disconnects and
// connects the controller again, and two `import()`s wait for the same chunk. The stale connect
// used to build its own instance and destroy it, and the destroy took `slim` and `aria-hidden`
// off the <select> of the live one whenever Chromium resumed the stale connect last.
const PREVIEW = '/bali/form/slim_select/optional_blank'

// Counted at insertion: a widget built and destroyed in one turn is gone from the DOM before any
// assertion can look for it.
const countWidgetsInMoved = (win) => {
  win.widgetsBuilt = 0
  new win.MutationObserver((records) => {
    for (const { target, addedNodes } of records) {
      if (!target.closest?.('[data-moved]')) continue
      for (const node of addedNodes) {
        if (node.nodeType === 1 && node.matches('.ss-main')) win.widgetsBuilt += 1
      }
    }
  }).observe(win.document, { childList: true, subtree: true })
}

describe('SlimSelect moved while its first mount is in flight', () => {
  it('builds one widget, and leaves the <select> to it', () => {
    const chunk = holdChunk('slimselect.es')
    cy.visit(PREVIEW, { onBeforeLoad: countWidgetsInMoved })
    chunk.requested()

    cy.document().then((doc) => {
      const element = doc.querySelector('[data-controller~="slim-select"]')
      element.setAttribute('data-moved', '')
      element.addEventListener('bali:slim-select:ready', () => { doc.defaultView.slimReady = true })
      element.parentNode.appendChild(element)
    })
    chunk.release()

    cy.window().its('slimReady').should('equal', true)
    // A stale connect that does nothing leaves nothing to wait for: the count is read once both
    // imports have long resolved.
    cy.wait(300)
    cy.window().its('widgetsBuilt').should('equal', 1)
    cy.get('[data-moved]').should(($element) => {
      const select = $element.find('select')[0]
      expect(select.slim, 'the <select> knows its instance').to.not.equal(undefined)
      expect(select.getAttribute('aria-hidden'), 'the <select> hidden from assistive tech').to.equal('true')
      expect($element.find('.ss-main'), 'one widget').to.have.length(1)
    })
  })
})
