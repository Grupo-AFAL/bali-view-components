// #1596: Ctrl/Cmd+K is two shortcuts on a page that draws the Command palette. BlockNote opens
// its link dialog with it, from the editor, while text is selected; the palette listens on the
// document and opened on top of that dialog. The palette now leaves a chord someone closer to
// the focus already took -- and keeps the chord everywhere else, an editor's caret included.
//
// The admin movie form: the topbar draws the palette, the form a BlockEditor.
const form = () => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies/new`

const editor = () => cy.get('.block-editor-component .bn-editor[contenteditable="true"]')
const palette = () => cy.get('[data-command-target="panel"]')
const ctrlK = subject => subject.trigger('keydown', { key: 'k', ctrlKey: true, eventConstructor: 'KeyboardEvent' })

const selectFirstWord = () => {
  cy.get('.bn-editor [data-content-type="paragraph"] .bn-inline-content').first().click().then(($paragraph) => {
    const doc = $paragraph[0].ownerDocument
    const text = doc.createTreeWalker($paragraph[0], doc.defaultView.NodeFilter.SHOW_TEXT).nextNode()
    const range = doc.createRange()
    range.setStart(text, 0)
    range.setEnd(text, text.data.indexOf(' '))
    doc.getSelection().removeAllRanges()
    doc.getSelection().addRange(range)
  })
}

describe('BlockEditor: Ctrl+K on a page with the Command palette', () => {
  beforeEach(() => {
    cy.viewport(1280, 900)
    cy.visit(form())
    editor().type('Linked words', { delay: 0 })
  })

  it('opens the link dialog over selected text, and not the palette', () => {
    selectFirstWord()
    cy.get('.bn-formatting-toolbar').should('be.visible')

    ctrlK(editor())

    cy.get('.bn-form-popover input').should('be.visible')
    palette().should('have.class', 'hidden')
  })

  it('still opens the palette from the editor with nothing selected', () => {
    cy.get('.bn-formatting-toolbar').should('not.exist')

    ctrlK(editor())

    palette().should('not.have.class', 'hidden')
  })
})
