// An element moved in the DOM is disconnected and connected again by Stimulus. The editor used to
// mount again from its attributes, the server's draw, and showed nothing of what was typed since;
// inside the 500 ms debounce, the hidden input lost it too.
import { holdChunk } from '../support/chunks'

const FORM_PREVIEW = '/bali/block_editor/with_form_input'
const PREVIEW = '/bali/block_editor/with_initial_content'

const editor = () => cy.get('.block-editor-component .bn-editor')
const output = () => cy.get('input[data-block-editor-target="output"]')

// `back`: out and in again in the same task, so the page is again what the server drew and a
// later morph lands on the element itself.
const moveTheEditor = ({ back = false } = {}) => {
  editor().then(($editor) => { $editor[0].mountedBefore = true })
  cy.document().then((doc) => {
    const element = doc.querySelector('[data-controller~="block-editor"]')
    const wrapper = doc.createElement('div')
    element.before(wrapper)
    wrapper.append(element)
    if (back) wrapper.replaceWith(element)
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

  it('keeps what was typed through two moves in one task, in one editor', () => {
    cy.visit(FORM_PREVIEW)
    editor().click().type('Typed twice moved', { delay: 0 })
    output().should('have.value', '')
    editor().then(($editor) => { $editor[0].mountedBefore = true })

    // Stimulus gets the four records in one call: the second disconnect lands while the first
    // connect is still loading.
    cy.document().then((doc) => {
      const element = doc.querySelector('[data-controller~="block-editor"]')
      const first = doc.createElement('div')
      const second = doc.createElement('div')
      element.before(first, second)
      first.append(element)
      second.append(element)
    })

    editor().should($editor => expect($editor[0].mountedBefore, 'mounted again').to.equal(undefined))
    editor().should('have.length', 1).and('contain.text', 'Typed twice moved')
    output().invoke('val').should('include', 'Typed twice moved')
  })

  // An editor nobody typed in is the server's: moved, it still follows the server's next draw.
  it('follows the server after a move when nobody typed', () => {
    cy.visit(PREVIEW)
    editor().find('h1').should('contain.text', 'Block Editor Showcase')

    moveTheEditor({ back: true })
    editor().find('h1').should('contain.text', 'Block Editor Showcase')

    cy.intercept({ method: 'GET', pathname: `/lookbook/preview${PREVIEW}` }, (req) => {
      req.continue((res) => { res.body = res.body.replace('Block Editor Showcase', 'Redrawn Showcase') })
    }).as('refresh')
    cy.window().then((win) => {
      win.document.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
      win.morphed = false
      win.document.addEventListener('turbo:morph', () => { win.morphed = true }, { once: true })
      win.Turbo.session.refresh(win.location.href)
    })
    cy.window().its('morphed').should('equal', true)
    cy.wait('@refresh').its('response.body').should('include', 'Redrawn Showcase')

    editor().find('h1').should('have.text', 'Redrawn Showcase')
  })

  // The connect that started first is still awaiting its imports when the move's disconnect and
  // connect run. A flag the second connect cleared let both mount, each prepending its own mount
  // point: two editors, or one whose fallback swap removed the other's root, still alive.
  it('mounts one root when moved while its first mount is still loading', () => {
    const wrapper = holdChunk('BlockNoteEditorWrapper')
    cy.visit(PREVIEW)
    wrapper.requested()

    cy.window().then((win) => {
      const element = win.document.querySelector('[data-controller~="block-editor"]')
      const target = element.querySelector('[data-block-editor-target="editor"]')
      win.mountPoints = 0
      new win.MutationObserver((records) => {
        for (const { addedNodes } of records) win.mountPoints += addedNodes.length
      }).observe(target, { childList: true })

      const box = win.document.createElement('div')
      element.before(box)
      box.append(element)
    })
    wrapper.release()

    editor().find('h1').should('contain.text', 'Block Editor Showcase')
    cy.window().its('mountPoints').should('equal', 1)
    editor().should('have.length', 1)
  })
})
