// A 422 on a page that declares `turbo-refresh-method: morph` is drawn by Turbo's
// MorphingPageRenderer, which ignores `[autofocus]` (#1626). `renderPage` with no visit
// is the call Turbo 8.0.23 makes for that response (`formSubmissionFailedWithResponse`).
// The summary's markup is error_summary's own, so test/bali/form_builder/error_summary_test.rb
// is the other half of this contract.
describe('Error summary focus after a morph render', () => {
  const summary = '[role=alert][data-controller~="focus-on-connect"]'
  let response

  const renderTheResponse = () => cy.window().then((win) => {
    win.document.activeElement.blur()
    const { view } = win.Turbo.session
    return view.renderPage(view.snapshot.constructor.fromHTMLString(response), false, true)
  })
  const morphs = () => cy.window().its('morphs')

  beforeEach(() => {
    cy.visit('/bali/form/errors/in_form_context')
    cy.get(summary).should('exist')
    cy.window().then((win) => {
      const meta = win.document.createElement('meta')
      meta.name = 'turbo-refresh-method'
      meta.content = 'morph'
      win.document.head.append(meta)
      response = win.document.documentElement.outerHTML
      win.morphs = 0
      win.document.addEventListener('turbo:morph', () => { win.morphs += 1 })
    })
  })

  it('takes the focus when the morph inserts it', () => {
    cy.get(summary).invoke('remove')
    renderTheResponse()

    morphs().should('equal', 1)
    cy.focused().should('match', summary)
  })

  it('takes the focus back when the morph keeps it in place', () => {
    renderTheResponse()

    morphs().should('equal', 1)
    cy.focused().should('match', summary)
  })
})
