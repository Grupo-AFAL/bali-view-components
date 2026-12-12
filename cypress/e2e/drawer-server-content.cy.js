// #1643 — a local drawer, over the content the server rendered for it, on a page that refreshes by
// morph. Open, the morph leaves it alone (`modal-morph-top-layer.cy.js`); closed, Turbo morphs it
// like the rest of the page. What closing puts back was the content of the first load.
describe('A local drawer and refreshes by morph', () => {
  const DRAWER = '#status-drawer'
  const contentToken = () => cy.get(`${DRAWER} [data-test="content-token"]`).invoke('text')
  const frameToken = () => cy.get(`${DRAWER} #token-frame[complete] [data-test="frame-token"]`).invoke('text')

  // Yields the content token in the page the refresh fetched: the one the server holds now.
  const refreshByMorph = () => {
    cy.intercept('GET', '**/bali/drawer/server_content*').as('refresh')
    cy.window().then(win => {
      win.__morphed = false
      win.addEventListener('turbo:morph', () => { win.__morphed = true }, { once: true })
      win.Turbo.renderStreamMessage('<turbo-stream action="refresh" method="morph"></turbo-stream>')
    })
    cy.window().its('__morphed', { timeout: 15000 }).should('equal', true)

    return cy.wait('@refresh').its('response.body').then(body => {
      const token = body.match(/data-test="content-token">([0-9a-f]+)</)[1]
      expect(token, 'the token in the refreshed page').to.match(/^[0-9a-f]{8}$/)
      return token
    })
  }

  const open = () => {
    cy.contains('button', 'Show status').click()
    cy.get(DRAWER).should('have.prop', 'open', true)
  }

  const close = () => {
    cy.get(`${DRAWER} button[data-action="drawer#close"]`).click()
    cy.get(DRAWER).should('have.prop', 'open', false)
  }

  beforeEach(() => {
    cy.visit('/bali/drawer/server_content')
    cy.get(`${DRAWER} #token-frame[complete]`).should('exist')
  })

  it('keeps the content a refresh gave it while closed once it opens and closes', () => {
    contentToken().then(first => {
      refreshByMorph().then(refreshed => {
        expect(refreshed, 'the server changed it').not.to.equal(first)
        contentToken().should('equal', refreshed)

        open()
        close()
        contentToken().should('equal', refreshed)
      })
    })
  })

  it('takes the content of a refresh that came while it was open when it closes', () => {
    open()
    contentToken().then(first => {
      refreshByMorph().then(refreshed => {
        // Open, the morph leaves it alone: what the reader is looking at does not move.
        contentToken().should('equal', first)

        close()
        contentToken().should('equal', refreshed)
      })
    })
  })

  // Turbo reloads a `turbo-frame[src][refresh=morph]` it meets in a refresh. The morph never
  // meets the ones inside an open panel.
  it('reloads a refresh: :morph frame inside it while it is open', () => {
    open()
    frameToken().then(before => {
      refreshByMorph()
      cy.get(DRAWER).should('have.prop', 'open', true)
      frameToken().should('not.equal', before)
    })
  })

  // What closing puts back is also what discards a form left half typed: it still does.
  it('still discards what was typed when it is closed', () => {
    open()
    cy.get('#form_record_text').type('A draft')
    cy.get(`${DRAWER} button[data-action="drawer#close"]`).click()
    cy.get('#bali-confirm-accept-btn').click()
    cy.get(DRAWER).should('have.prop', 'open', false)

    open()
    cy.get('#form_record_text').should('have.value', '')
  })
})
