describe('RevealController', () => {
  context('show and hide', () => {
    beforeEach(() => {
      cy.visit('/bali/reveal/external_controls')
    })

    // show() used to REMOVE is-revealed and hide() used to ADD it, so the two
    // named methods did the opposite of what they say. Only toggle() worked.
    it('reveals on show', () => {
      cy.get('#external-item').should('not.be.visible')
      cy.contains('#external-controls button', 'Show').click()
      cy.get('#external-item').should('be.visible')
      cy.get('#external-controls').should('have.class', 'is-revealed')
    })

    it('hides on hide', () => {
      cy.contains('#external-controls button', 'Show').click()
      cy.get('#external-item').should('be.visible')

      cy.contains('#external-controls button', 'Hide').click()
      cy.get('#external-item').should('not.be.visible')
      cy.get('#external-controls').should('not.have.class', 'is-revealed')
    })

    it('is idempotent — showing twice leaves it shown', () => {
      cy.contains('#external-controls button', 'Show').click()
      cy.contains('#external-controls button', 'Show').click()
      cy.get('#external-item').should('be.visible')
    })

    it('is idempotent — hiding twice leaves it hidden', () => {
      cy.contains('#external-controls button', 'Show').click()
      cy.contains('#external-controls button', 'Hide').click()
      cy.contains('#external-controls button', 'Hide').click()
      cy.get('#external-item').should('not.be.visible')
    })

    it('agrees with toggle', () => {
      cy.contains('#external-controls button', 'Toggle').click()
      cy.get('#external-item').should('be.visible')
      cy.contains('#external-controls button', 'Toggle').click()
      cy.get('#external-item').should('not.be.visible')
    })
  })

  context('trigger', () => {
    beforeEach(() => {
      cy.visit('/bali/reveal/external_controls')
    })

    it('reveals the content it points at', () => {
      cy.get('#with-trigger .reveal-trigger').then(($trigger) => {
        const contentId = $trigger.attr('aria-controls')
        cy.get(`#${contentId}`).should('not.be.visible')
        cy.wrap($trigger).click()
        cy.get(`#${contentId}`).should('be.visible')
      })
    })

    it('is a button, so it is reachable and operable from the keyboard', () => {
      cy.get('#with-trigger .reveal-trigger')
        .should('match', 'button')
        .should('have.attr', 'type', 'button')
        .focus()
        .type('{enter}')

      cy.get('#with-trigger').should('have.class', 'is-revealed')
    })

    it('reports its state with aria-expanded', () => {
      cy.get('#with-trigger .reveal-trigger')
        .should('have.attr', 'aria-expanded', 'false')
        .click()
        .should('have.attr', 'aria-expanded', 'true')
        .click()
        .should('have.attr', 'aria-expanded', 'false')
    })
  })
})

// #1685. A morph puts the server's `class`, `hidden` and `aria-expanded` back on the same
// elements, and the server draws the reveal as it was first asked for.
describe('RevealController through a morph', () => {
  const refreshByMorph = () => {
    cy.document().then((doc) => {
      doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
      doc.querySelectorAll('.reveal-component, [data-controller~="reveal"]').forEach(el => el.setAttribute('data-before-refresh', ''))
    })
    cy.window().then(win => new Cypress.Promise((resolve) => {
      win.document.addEventListener('turbo:morph', resolve, { once: true })
      win.Turbo.visit(win.location.href, { action: 'replace' })
    }))
    // Morph strips the attribute the server did not render: the refresh landed on these elements.
    cy.get('[data-before-refresh]').should('not.exist')
  }

  // The server's own markup for `id`, with `edit` applied, streamed in with `method="morph"`.
  const streamMorph = (id, edit) => {
    cy.request(cy.config('baseUrl') + '/bali/reveal/external_controls').then(({ body }) => {
      const served = new DOMParser().parseFromString(body, 'text/html').getElementById(id)
      edit(served)
      served.setAttribute('data-streamed', '')
      cy.window().then(win => win.Turbo.renderStreamMessage(
        `<turbo-stream action="replace" method="morph" target="${id}"><template>${served.outerHTML}</template></turbo-stream>`
      ))
    })
    cy.get(`#${id}[data-streamed]`).should('exist')
  }

  const opened = selector => cy.get(selector).should('have.class', 'is-revealed')
  const closed = selector => cy.get(selector).should('not.have.class', 'is-revealed')

  it('stays open, expanded and showing its content when the reader opened it', () => {
    cy.visit('/bali/reveal/external_controls')
    cy.get('#with-trigger .reveal-trigger').click()
    opened('#with-trigger')

    refreshByMorph()

    opened('#with-trigger')
    cy.get('#with-trigger .reveal-trigger').should('have.attr', 'aria-expanded', 'true')
    cy.get('#with-trigger-content').should('be.visible')
  })

  it('keeps an item the reader revealed', () => {
    cy.visit('/bali/reveal/external_controls')
    cy.contains('#external-controls button', 'Show').click()
    cy.get('#external-item').should('be.visible')

    refreshByMorph()

    cy.get('#external-item').should('be.visible')
  })

  // Without `id:` the server names the content box at random on every render, and idiomorph
  // replaces a node whose id changed instead of updating it.
  it('updates the content box of one drawn without an id instead of replacing it', () => {
    cy.visit('/bali/reveal/default?opened=true')
    cy.intercept({ method: 'GET', pathname: '/lookbook/preview/bali/reveal/default' }).as('refresh')
    cy.get('.reveal-content').invoke('attr', 'id').then((id) => {
      cy.get('.reveal-content p').first().then(($p) => { $p[0].keptBefore = true })

      refreshByMorph()

      cy.wait('@refresh').its('response.body').then((body) => {
        const drawn = new DOMParser().parseFromString(body, 'text/html').querySelector('.reveal-content')
        expect(drawn.id, 'the server drew another id').to.match(/^reveal-content-/).and.not.equal(id)
      })
      cy.get('.reveal-content').should('have.attr', 'id', id)
      cy.get('.reveal-trigger').should('have.attr', 'aria-controls', id)
    })
    cy.get('.reveal-content p').first().should($p => expect($p[0].keptBefore, 'the same node').to.equal(true))
  })

  it('keeps the content box named when a later listener cancels the morph', () => {
    cy.visit('/bali/reveal/default?opened=true')
    cy.get('.reveal-content').invoke('attr', 'id').then((id) => {
      cy.document().then((doc) => {
        doc.addEventListener('turbo:before-morph-element', (event) => {
          if (event.target.matches('[data-controller~="reveal"]')) event.preventDefault()
        })
        doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
      })
      cy.window().then(win => new Cypress.Promise((resolve) => {
        win.document.addEventListener('turbo:morph', resolve, { once: true })
        win.Turbo.visit(win.location.href, { action: 'replace' })
      }))

      cy.get('.reveal-content').should('have.attr', 'id', id)
      cy.get('.reveal-trigger').should('have.attr', 'aria-controls', id)
    })
  })

  it('stays closed when the reader closed one the server opens', () => {
    cy.visit('/bali/reveal/default?opened=true')
    cy.get('.reveal-trigger').click()
    closed('.reveal-component')

    refreshByMorph()

    closed('.reveal-component')
    cy.get('.reveal-trigger').should('have.attr', 'aria-expanded', 'false')
    cy.get('.reveal-content').should('not.be.visible')
  })

  it('follows the server when the reader has not touched it', () => {
    cy.visit('/bali/reveal/external_controls')
    closed('#with-trigger')

    streamMorph('with-trigger', (el) => {
      el.classList.add('is-revealed')
      el.querySelector('.reveal-trigger').setAttribute('aria-expanded', 'true')
    })

    opened('#with-trigger')
  })

  it('keeps the reader\'s choice against a stream morph that says otherwise', () => {
    cy.visit('/bali/reveal/external_controls')
    cy.get('#with-trigger .reveal-trigger').click()
    cy.get('#with-trigger .reveal-trigger').click()
    closed('#with-trigger')

    streamMorph('with-trigger', (el) => {
      el.classList.add('is-revealed')
      el.querySelector('.reveal-trigger').setAttribute('aria-expanded', 'true')
    })

    closed('#with-trigger')
    cy.get('#with-trigger .reveal-trigger').should('have.attr', 'aria-expanded', 'false')
  })
})

describe('RevealController Cancel inside the content', () => {
  beforeEach(() => {
    cy.visit('/bali/reveal/inline_form')
    cy.get('#add-decision .reveal-trigger').click()
    cy.get('#add-decision-form input[type="text"]').type('Approve the budget')
  })

  // `hide()` did this before #1685; this guards the wiring the guide copies from the preview,
  // `reset->reveal#hide` on the form.
  it('folds the reveal and empties the form', () => {
    cy.contains('#add-decision-form button', 'Cancel').click()

    cy.get('#add-decision').should('not.have.class', 'is-revealed')
    cy.get('#add-decision-content').should('not.be.visible')
    cy.get('#add-decision-form input[type="text"]').should('have.value', '')
  })

  // The Cancel button hides itself: left alone, focus would drop to <body>.
  it('hands focus back to the trigger', () => {
    cy.contains('#add-decision-form button', 'Cancel').focus().click()

    cy.focused().should('match', '#add-decision .reveal-trigger')
  })
})
