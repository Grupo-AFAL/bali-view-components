// An upload that never got an answer, or got one with no usable URL, threw past the error toast:
// the person saw nothing but BlockNote's own block. Each failure shows exactly one toast.
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const upload = (response, locale = 'en') => {
  cy.viewport(1280, 900)
  cy.intercept('POST', '**/bali/block_editor/uploads', response).as('upload')
  cy.visit(`/bali/block_editor/default?locale=${locale}`)
  cy.get('.bn-editor[contenteditable="true"]').should('exist')

  cy.get('.bn-editor').type('/image', { delay: 0 })
  cy.contains('.bn-suggestion-menu-item', /^Image|^Imagen/).click()
  cy.get('.bn-panel input[type="file"]').selectFile(
    { contents: Cypress.Buffer.from(PIXEL, 'base64'), fileName: 'pixel.png', mimeType: 'image/png' },
    { force: true }
  )
  cy.wait('@upload')
}

const saysOnce = (text) => {
  cy.get('.block-editor-upload-toast').should('be.visible').and('have.text', text)
  cy.get('.block-editor-upload-toast').should('have.length', 1)
}

describe('BlockEditor: an upload that fails without a refusal', () => {
  it('says so when the request never reaches the server', () => {
    upload({ forceNetworkError: true })

    saysOnce('Upload failed')
  })

  it('says so when the server answers with no usable URL', () => {
    upload({ body: { url: 'javascript:alert(1)' } })

    saysOnce('Upload failed')
  })

  it('says so when the server answers with something that is not JSON', () => {
    upload({ body: '<html>Signed in?</html>', headers: { 'content-type': 'text/html' } })

    saysOnce('Upload failed')
  })

  it('says it in the language of the page', () => {
    upload({ forceNetworkError: true }, 'es')

    saysOnce('Error al subir el archivo')
  })

  it('still says a refusal once, with its status', () => {
    upload({ statusCode: 500, body: '' })

    saysOnce('Upload failed (500)')
  })
})
