// #1649: a page refresh by morph emptied the editor. The server draws its mount empty, so
// idiomorph removed React's DOM from it, and the controller, still connected, never mounted it
// again. The editor is now kept through the morph, unless the server drew a different document
// and the editor has nothing of its own to lose -- no focus in it, no edit the server has not
// drawn back -- and then it mounts again with what the server drew.
//
// The preview's own markup is the "server". A refresh that draws something else is the same
// page with its markup changed on the way back.
const PREVIEW = '/bali/block_editor/with_initial_content'
const FORM_PREVIEW = '/bali/block_editor/with_form_input'

const editor = () => cy.get('.block-editor-component .bn-editor')
const heading = () => editor().find('h1')
const output = () => cy.get('input[data-block-editor-target="output"]')

const typeAtTheEndOfTheHeading = (text) => {
  heading().should('contain.text', 'Block Editor Showcase').click()
  editor().type(`{end}${text}`, { delay: 0 })
}

const drawOnRefresh = (preview, change) => {
  cy.intercept({ method: 'GET', pathname: `/lookbook/preview${preview}` }, (req) => {
    req.continue((res) => { res.body = change(res.body) })
  }).as('refresh')
}

const drawOtherContentOnRefresh = () =>
  drawOnRefresh(PREVIEW, body => body.replace('Block Editor Showcase', 'Redrawn Showcase'))

const refreshByMorph = () => {
  cy.window().then((win) => {
    win.document.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
    win.morphed = false
    win.document.addEventListener('turbo:morph', () => { win.morphed = true }, { once: true })
    win.Turbo.session.refresh(win.location.href)
  })
  cy.window().its('morphed').should('equal', true)
}

const servedTheChange = text => cy.wait('@refresh').its('response.body').should('include', text)

const blur = () => cy.document().then(doc => doc.activeElement.blur())

// A property on the DOM node, gone once the editor mounts again in a new one.
const markTheMountedEditor = () => editor().then(($editor) => { $editor[0].mountedBefore = true })
const mountedAgain = () => editor().should($editor => expect($editor[0].mountedBefore).to.equal(undefined))

const escapeAttribute = value =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The form preview drawn with this content stored: in the editor's value and in its hidden input.
const drawStoredOnRefresh = (stored) => {
  const attribute = escapeAttribute(stored)
  drawOnRefresh(FORM_PREVIEW, body => body
    .replace('data-block-editor-initial-content-value=""', `data-block-editor-initial-content-value="${attribute}"`)
    .replace(/(name="post\[content\]"\s+value=")"/, `$1${attribute}"`))
}

const selectTextOf = selector => cy.get(selector).first().then(($element) => {
  const range = $element[0].ownerDocument.createRange()
  range.selectNodeContents($element[0])
  const selection = $element[0].ownerDocument.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
})

describe('BlockEditor: a page refresh by morph', () => {
  beforeEach(() => {
    cy.viewport(1280, 900)
    cy.visit(PREVIEW)
    heading().should('exist')
  })

  it('keeps the editor, and what was typed in it, when the server draws the same editor', () => {
    typeAtTheEndOfTheHeading(' unsent')
    // Away from the editor, so what keeps it is that nothing changed on the server.
    blur()

    refreshByMorph()

    editor().should('have.length', 1).and('have.attr', 'contenteditable', 'true')
    heading().should('have.text', 'Block Editor Showcase unsent')
  })

  it('mounts the editor again with what the server drew, when it is different and untouched', () => {
    drawOtherContentOnRefresh()

    refreshByMorph()

    servedTheChange('Redrawn Showcase')
    editor().should('have.length', 1).and('have.attr', 'contenteditable', 'true')
    heading().should('have.text', 'Redrawn Showcase')
  })

  it('keeps the words of whoever is typing, even when the server drew different ones', () => {
    typeAtTheEndOfTheHeading(' unsent')
    drawOtherContentOnRefresh()

    refreshByMorph()

    servedTheChange('Redrawn Showcase')
    editor().should('have.length', 1)
    heading().should('have.text', 'Block Editor Showcase unsent')
  })

  // A host that saves as the person types, after a pause, and is refreshed by each save: the
  // person types past the last save and clicks away before its echo comes back.
  it('keeps the words typed past the last save after the person leaves the editor', () => {
    typeAtTheEndOfTheHeading(' unsent')
    blur()
    drawOtherContentOnRefresh()

    refreshByMorph()

    servedTheChange('Redrawn Showcase')
    heading().should('have.text', 'Block Editor Showcase unsent')
  })

  // A draw kept out for whoever has the focus is not taken as seen: the same draw applies once
  // the focus leaves.
  it('takes a draw it kept out while focused at the next refresh after the focus leaves', () => {
    heading().click()
    drawOtherContentOnRefresh()

    refreshByMorph()

    servedTheChange('Redrawn Showcase')
    heading().should('have.text', 'Block Editor Showcase')

    blur()
    refreshByMorph()

    servedTheChange('Redrawn Showcase')
    heading().should('have.text', 'Redrawn Showcase')
  })

  // Someone closes the document while another person is typing in it.
  it('redraws at once, focus and unsent words and all, when the server draws it read-only', () => {
    typeAtTheEndOfTheHeading(' unsent')
    drawOnRefresh(PREVIEW, body => body
      .replace('data-block-editor-editable-value="true"', 'data-block-editor-editable-value="false"')
      .replace('Block Editor Showcase', 'Closed Showcase'))

    refreshByMorph()

    servedTheChange('Closed Showcase')
    editor().should('have.attr', 'contenteditable', 'false')
    heading().should('have.text', 'Closed Showcase')
  })

  // Closing is what redraws at once, not being read-only: someone replying in a thread of a
  // read-only document keeps the reply.
  it('keeps a read-only editor while someone works in its threads', () => {
    cy.visit('/bali/block_editor/with_comments?editable=false')
    cy.get('.bn-thread').first().click()
    // Focused, not clicked: in Chromium a click on the reply box left the focus outside it.
    cy.get('.bn-thread.selected [contenteditable="true"]').last().focus().type('A reply', { delay: 0 })
    drawOnRefresh('/bali/block_editor/with_comments', body =>
      body.replace('The export formats follow the spec.', 'Redrawn formats.'))

    refreshByMorph()

    servedTheChange('Redrawn formats.')
    cy.get('.bn-thread.selected [contenteditable="true"]').last().should('contain.text', 'A reply')
    editor().first().should('contain.text', 'The export formats follow the spec.')
  })

  // A reader's comment marks the document as an edit would, and a read-only editor has no
  // hidden input for that mark to come back in.
  it('keeps following the server after a reader comments on a read-only document', () => {
    cy.visit('/bali/block_editor/with_comments?editable=false')
    cy.get('.bn-thread').should('have.length', 2)
    selectTextOf('.block-editor-component .bn-editor h2')
    cy.get('.bn-formatting-toolbar button[aria-label="Add comment"]').click()
    // The new thread's composer is the only comment box open: no thread is selected.
    cy.get('.bn-comment-editor .bn-editor[contenteditable="true"]').should('have.length', 1)
      .focus().type('A reader note', { delay: 0 })
    cy.contains('button', 'Save').click()
    cy.get('.bn-thread').should('have.length', 3)
    blur()
    drawOnRefresh('/bali/block_editor/with_comments', body =>
      body.replace('The export formats follow the spec.', 'Redrawn formats.'))

    refreshByMorph()

    servedTheChange('Redrawn formats.')
    editor().first().should('contain.text', 'Redrawn formats.')
  })

  // Hosts sign the upload URL with a GlobalID that differs on every render.
  it('does not mount again for a value that does not define the document', () => {
    drawOnRefresh(PREVIEW, body => body.replace(
      /data-block-editor-upload-url-value="[^"]*"/, 'data-block-editor-upload-url-value="/uploads?sgid=redrawn"'))
    markTheMountedEditor()

    refreshByMorph()

    servedTheChange('sgid=redrawn')
    editor().should($editor => expect($editor[0].mountedBefore).to.equal(true))
  })

  // The head merge removes the meta the island added, and the island is still mounted.
  it('still tells Turbo not to cache the page after the refresh', () => {
    cy.get('meta[name="turbo-cache-control"]').should('exist')

    refreshByMorph()

    cy.get('meta[name="turbo-cache-control"]').should('have.attr', 'content', 'no-cache')
  })

  // The threads panel is portaled into a container of the host's, outside the editor, which the
  // server also draws empty.
  it('keeps the threads panel portaled outside the editor', () => {
    cy.visit('/bali/block_editor/with_portaled_read_only_comments_sidebar')
    cy.get('#panel-de-hilos .bn-thread').should('have.length.at.least', 1)

    refreshByMorph()

    cy.get('#panel-de-hilos .bn-thread').should('have.length.at.least', 1)
  })
})

describe('BlockEditor: a morph with a hidden input', () => {
  beforeEach(() => {
    cy.viewport(1280, 900)
    cy.visit(FORM_PREVIEW)
    editor().should('have.attr', 'contenteditable', 'true')
    editor().type('Echoed words', { delay: 0 })
    output().should($output => expect($output.val()).to.include('Echoed words'))
    blur()
  })

  // The echo of the person's own save: the server draws back exactly what the editor wrote.
  // From then on the editor has nothing of its own, and follows the server again.
  it('follows the server again once it draws back what the editor holds', () => {
    output().then($output => drawStoredOnRefresh($output.val()))
    markTheMountedEditor()

    refreshByMorph()

    servedTheChange('Echoed words')
    mountedAgain()
    editor().should('contain.text', 'Echoed words')
  })

  // Rails stores the same document, not the same string: `to_json` escapes `&` as `\u0026`.
  it('takes the echo for its own when the server escapes it differently', () => {
    editor().find('p').first().click()
    editor().type('{end} & more', { delay: 0 })
    output().should($output => expect($output.val()).to.include('Echoed words & more'))
    blur()
    output().then($output => drawStoredOnRefresh($output.val().replace(/&/g, '\\u0026')))
    markTheMountedEditor()

    refreshByMorph()

    servedTheChange('\\u0026 more')
    mountedAgain()
    editor().should('contain.text', 'Echoed words & more')
  })

  // An edit undone back to what the server drew is the same draw coming back: nothing new to
  // compare, but the editor holds the server's version again.
  it('follows the server again after an edit undone back to what it drew', () => {
    output().then($output => drawStoredOnRefresh($output.val()))
    refreshByMorph()
    servedTheChange('Echoed words')

    editor().find('p').first().should('have.text', 'Echoed words').click()
    editor().type('{end} more', { delay: 0 })
    editor().find('p').first().should('have.text', 'Echoed words more')
    editor().type('{ctrl+z}{ctrl+z}{ctrl+z}')
    editor().find('p').first().should('have.text', 'Echoed words')
    blur()
    refreshByMorph()
    servedTheChange('Echoed words')

    output().then($output => drawStoredOnRefresh($output.val().replace('Echoed words', 'Words from someone else')))
    refreshByMorph()

    servedTheChange('Words from someone else')
    editor().find('p').first().should('have.text', 'Words from someone else')
  })

  // `turbo_stream.update <id>, method: :morph` morphs the editor's children and never visits the
  // editor itself, so the editor target and the hidden input are reached on their own.
  it('keeps the editor and its hidden input through a stream that morphs its contents', () => {
    cy.get('[data-controller~="block-editor"]').then(($element) => { $element[0].id = 'morphed-editor' })
    cy.window().then(async (win) => {
      const html = await (await win.fetch(win.location.href)).text()
      const drawn = new win.DOMParser().parseFromString(html, 'text/html').querySelector('[data-controller~="block-editor"]')
      win.Turbo.renderStreamMessage(
        '<turbo-stream action="update" method="morph" target="morphed-editor"><template>' +
        `${drawn.innerHTML}<span data-streamed></span></template></turbo-stream>`
      )
    })

    cy.get('#morphed-editor [data-streamed]').should('exist')
    editor().should('have.attr', 'contenteditable', 'true').and('contain.text', 'Echoed words')
    output().should($output => expect($output.val()).to.include('Echoed words'))
  })
})
