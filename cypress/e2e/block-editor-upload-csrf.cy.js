// #1599: with no <meta name="csrf-token"> on the page -- what `csrf_meta_tags` renders where
// forgery protection is off, as in every Rails test environment -- the upload threw before
// sending anything, past the error toast, and the image block stayed on "Loading..." for good.
// The upload endpoint is stubbed as a server that does not ask for the token.
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('BlockEditor: an upload on a page without a csrf-token meta', () => {
  it('is sent without the header, and the image block takes the URL the server answers', () => {
    cy.viewport(1280, 900)
    cy.intercept('POST', '**/bali/block_editor/uploads', { body: { url: '/uploads/pixel.png' } }).as('upload')
    cy.visit('/bali/block_editor/default')
    cy.get('.bn-editor[contenteditable="true"]').should('exist')
    cy.document().then(doc => doc.querySelector('meta[name="csrf-token"]').remove())

    cy.get('.bn-editor').type('/image', { delay: 0 })
    cy.contains('.bn-suggestion-menu-item', 'Image').click()
    cy.get('.bn-panel input[type="file"]').selectFile(
      { contents: Cypress.Buffer.from(PIXEL, 'base64'), fileName: 'pixel.png', mimeType: 'image/png' },
      { force: true }
    )

    cy.get('.bn-editor img').should('have.attr', 'src', '/uploads/pixel.png')
    cy.get('.bn-file-loading-preview').should('not.exist')
    cy.get('@upload').its('request.headers').should('not.have.property', 'x-csrf-token')
  })
})
