// An element moved in the DOM is disconnected and connected again by Stimulus. The editor used to
// mount again from its attributes, the server's draw, and showed nothing of what was typed since;
// inside the 500 ms debounce, the hidden input lost it too.
const FORM_PREVIEW = '/bali/block_editor/with_form_input'
const PREVIEW = '/bali/block_editor/with_initial_content'

const editor = () => cy.get('.block-editor-component .bn-editor')
const output = () => cy.get('input[data-block-editor-target="output"]')

const moveTheEditor = () => {
  editor().then(($editor) => { $editor[0].mountedBefore = true })
  cy.document().then((doc) => {
    const element = doc.querySelector('[data-controller~="block-editor"]')
    const wrapper = doc.createElement('div')
    element.before(wrapper)
    wrapper.append(element)
  })
  editor().should($editor => expect($editor[0].mountedBefore, 'mounted again').to.equal(undefined))
}

describe('BlockEditor moved in the DOM', () => {
  beforeEach(() => cy.viewport(1280, 900))

  it('mounts again with what was typed after the debounce wrote it', () => {
    cy.visit(FORM_PREVIEW)
    editor().click().type('Typed before the move', { delay: 0 })
    output().invoke('val').should('include', 'Typed before the move')

    moveTheEditor()

    editor().should('contain.text', 'Typed before the move')
  })

  it('mounts again with what was typed inside the debounce, and writes it', () => {
    cy.visit(FORM_PREVIEW)
    editor().click().type('Typed just now', { delay: 0 })
    output().should('have.value', '')

    moveTheEditor()

    editor().should('contain.text', 'Typed just now')
    output().invoke('val').should('include', 'Typed just now')
  })

  it('mounts again from the server when nobody typed', () => {
    cy.visit(PREVIEW)
    editor().find('h1').should('contain.text', 'Block Editor Showcase')
    cy.document().then((doc) => {
      const element = doc.querySelector('[data-controller~="block-editor"]')
      element.setAttribute('data-block-editor-initial-content-value',
        element.getAttribute('data-block-editor-initial-content-value').replace('Block Editor Showcase', 'Redrawn Showcase'))
    })

    moveTheEditor()

    editor().find('h1').should('contain.text', 'Redrawn Showcase')
  })
})
