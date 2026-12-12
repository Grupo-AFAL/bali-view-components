// #1649: a page refresh by morph emptied the editor. The server draws its mount empty, so
// idiomorph removed React's DOM from it, and the controller, still connected, never mounted it
// again. The editor is now kept through the morph, unless the server drew a different editor
// and nobody is typing in it: then it mounts again with what the server drew.
//
// The preview's own markup is the "server". A refresh that draws other content is the same
// page with its first heading renamed on the way back.
const PREVIEW = '/bali/block_editor/with_initial_content'

const editor = () => cy.get('.block-editor-component .bn-editor[contenteditable="true"]')
const heading = () => editor().find('h1')

const typeAtTheEndOfTheHeading = (text) => {
  heading().should('contain.text', 'Block Editor Showcase').click()
  editor().type(`{end}${text}`, { delay: 0 })
}

const drawOtherContentOnRefresh = () => {
  cy.intercept({ method: 'GET', pathname: '/lookbook/preview/bali/block_editor/with_initial_content' }, (req) => {
    req.continue((res) => {
      res.body = res.body.replace('Block Editor Showcase', 'Redrawn Showcase')
    })
  }).as('refresh')
}

const refreshByMorph = () => {
  cy.window().then((win) => {
    win.document.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
    win.morphed = false
    win.document.addEventListener('turbo:morph', () => { win.morphed = true }, { once: true })
    win.Turbo.session.refresh(win.location.href)
  })
  cy.window().its('morphed').should('equal', true)
}

const blur = () => cy.document().then(doc => doc.activeElement.blur())

describe('BlockEditor: a page refresh by morph', () => {
  beforeEach(() => {
    cy.viewport(1280, 900)
    cy.visit(PREVIEW)
  })

  it('keeps the editor, and what was typed in it, when the server draws the same editor', () => {
    typeAtTheEndOfTheHeading(' unsent')
    // Away from the editor, so what keeps it is that nothing changed on the server.
    blur()

    refreshByMorph()

    editor().should('have.length', 1)
    heading().should('have.text', 'Block Editor Showcase unsent')
  })

  it('mounts the editor again with what the server drew when it is different', () => {
    typeAtTheEndOfTheHeading(' unsent')
    blur()
    drawOtherContentOnRefresh()

    refreshByMorph()

    editor().should('have.length', 1)
    heading().should('have.text', 'Redrawn Showcase')
  })

  it('keeps the words of whoever is typing, even when the server drew different ones', () => {
    typeAtTheEndOfTheHeading(' unsent')
    drawOtherContentOnRefresh()

    refreshByMorph()

    cy.wait('@refresh')
    editor().should('have.length', 1)
    heading().should('have.text', 'Block Editor Showcase unsent')
  })
})
