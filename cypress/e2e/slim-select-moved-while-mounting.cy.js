// A select moved while its first mount is in flight: Stimulus disconnects and connects the
// controller again, and two `import()`s wait for the same chunk. Chromium resolves each one on
// its own, so the stale connect can resume after the live one has built its widget, and an
// instance it built and destroyed then took `slim` and `aria-hidden` off the live <select>.
// The order is not deterministic: with each chunk held 100 ms it went wrong in 8 of 8 loads of a
// fresh browser, and fewer in a warm one, so the case is loaded several times.
const PREVIEW = '/bali/form/slim_select/optional_blank'

const moveOnLoad = (win) => {
  win.document.addEventListener('DOMContentLoaded', () => {
    const element = win.document.querySelector('[data-controller~="slim-select"]')
    element.setAttribute('data-moved', '')
    element.addEventListener('bali:slim-select:ready', () => { win.slimReady = true })
    win.setTimeout(() => element.parentNode.appendChild(element), 0)
  })
}

describe('SlimSelect moved while its first mount is in flight', () => {
  // A chunk served from the cache never reaches the intercept that holds it.
  beforeEach(() => Cypress.automation('remote:debugger:protocol', { command: 'Network.clearBrowserCache' }))

  Cypress._.times(8, (load) => {
    it(`leaves the <select> to the widget that owns it (load ${load + 1})`, () => {
      cy.intercept('**/chunks/*.js', (req) => {
        req.on('response', res => res.setDelay(100))
      }).as('chunk')
      cy.visit(PREVIEW, { onBeforeLoad: moveOnLoad })
      cy.window().its('slimReady').should('equal', true)

      cy.get('[data-moved]').should(($element) => {
        const select = $element.find('select')[0]
        expect(select.slim, 'the <select> knows its instance').to.not.equal(undefined)
        expect(select.getAttribute('aria-hidden'), 'the <select> hidden from assistive tech').to.equal('true')
        expect($element.find('.ss-main'), 'one widget').to.have.length(1)
      })
    })
  })
})
