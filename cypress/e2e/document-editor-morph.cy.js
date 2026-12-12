// The editor inside a DocumentEditor portals its table of contents and threads into containers
// whose ids it compares at each morph: a different id reads as a different document. Drawn at
// random on each render, every refresh remounted the editor.
const PREVIEW = '/bali/document_editor/default'

const editor = () => cy.get('.document-editor-overlay .bn-editor')
const toc = () => cy.get('[data-document-editor-target="tocPanel"] > [id]')

const refreshByMorph = () => {
  cy.window().then((win) => {
    win.document.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
    win.morphed = false
    win.document.addEventListener('turbo:morph', () => { win.morphed = true }, { once: true })
    win.Turbo.session.refresh(win.location.href)
  })
  cy.window().its('morphed').should('equal', true)
}

describe('DocumentEditor through a refresh by morph', () => {
  it('keeps the editor it mounted, and its table of contents', () => {
    cy.viewport(1280, 900)
    cy.visit(PREVIEW)
    toc().should('contain.text', 'Project Overview')
    editor().then(($editor) => { $editor[0].mountedBefore = true })

    refreshByMorph()

    editor().should($editor => expect($editor[0].mountedBefore, 'the same editor node').to.equal(true))
    toc().should('contain.text', 'Project Overview')
  })
})
