// #1750 — a refresh of the page while Turbo waits on the confirm's answer starts a visit, and the
// visit stops the page submission that asked (`Navigator#stop` in @hotwired/turbo 8): «OK» sent
// nothing. /confirm_refresh refreshes by morph, as afal-apps' meeting page does.

// `baseUrl` points at the Lookbook preview mount; this is a real app page.
const appOrigin = new URL(Cypress.config('baseUrl')).origin

describe('Confirm dialog and a refresh of the page while it asks', () => {
  beforeEach(() => {
    cy.visit(`${appOrigin}/confirm_refresh`)
    // After the visit, so the page's own load is not counted.
    cy.intercept({ method: 'GET', pathname: '/confirm_refresh' }).as('page')
    cy.intercept('POST', '**/lookbook/noop').as('noop')
    cy.window().then(win => {
      win.__proposals = 0
      win.addEventListener('turbo:before-visit', () => { win.__proposals += 1 })
    })
  })

  const ask = trigger => {
    cy.contains(trigger).click()
    cy.get('dialog[data-bali-confirm][open]').should('exist')
  }

  // A broadcast's refresh. Turbo proposes its visit 150 ms after the stream, so the test waits
  // for the proposal: answering before it would answer before there was anything to hold. A
  // second stream inside those 150 ms would be merged into the first by Turbo itself.
  const refreshWhileAsking = (times = 1) => {
    for (let proposal = 1; proposal <= times; proposal++) {
      cy.window().then(win => win.Turbo.renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>'))
      cy.window().its('__proposals').should('equal', proposal)
    }
  }

  // A visit that is not held fetches as it starts; this long is enough for it to have left.
  const expectNoPageRequest = () => {
    cy.wait(500)
    cy.get('@page.all').should('have.length', 0)
  }

  const expectPageRequests = count => {
    cy.wait(1000)
    cy.get('@page.all').should('have.length', count)
  }

  it('sends the submission on accept, and refreshes the page after it', () => {
    cy.get('[data-test="page-token"]').invoke('text').as('token', { type: 'static' })
    ask('Archive the meeting')
    refreshWhileAsking()
    expectNoPageRequest()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
    cy.wait('@page')
    cy.get('@token').then(token => cy.get('[data-test="page-token"]').should('not.have.text', token))
    expectPageRequests(1)
  })

  it('refreshes the page once on cancel, however many refreshes arrived while it asked', () => {
    ask('Archive the meeting')
    refreshWhileAsking(3)
    expectNoPageRequest()

    cy.get('#bali-confirm-cancel-btn').click()
    cy.wait('@page')
    expectPageRequests(1)
    cy.get('@noop.all').should('have.length', 0)
  })

  it('keeps the errors of a 422: the refresh would morph them away', () => {
    cy.intercept('POST', '**/confirm_refresh/close').as('close')
    ask('Close the capture')
    refreshWhileAsking()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@close').its('response.statusCode').should('equal', 422)
    cy.get('[data-test="capture-error"]').should('contain', 'could not close')
    expectPageRequests(0)
    cy.get('[data-test="capture-error"]').should('contain', 'could not close')
  })

  it('keeps the errors a 422 Turbo Stream drew', () => {
    cy.intercept('POST', '**/confirm_refresh/lock').as('lock')
    ask('Lock the minutes')
    refreshWhileAsking()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@lock').its('response.statusCode').should('equal', 422)
    cy.get('[data-test="capture-error"]').should('contain', 'could not lock')
    expectPageRequests(0)
    cy.get('[data-test="capture-error"]').should('contain', 'could not lock')
  })

  // The answer is a page of its own, which Turbo renders as a visit: a refresh replayed after it
  // fetches the page a second time and morphs the flash away.
  it('leaves a redirect to the visit Turbo makes of it', () => {
    cy.intercept('POST', '**/confirm_refresh/reopen').as('reopen')
    ask('Reopen the meeting')
    refreshWhileAsking()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@reopen')
    cy.contains('Reopened').should('exist')
    // The one request is the redirect, which the browser follows.
    expectPageRequests(1)
    cy.contains('Reopened').should('exist')
  })

  // afal-apps answers a meeting's submissions with a refresh that shows the flash. The held refresh
  // goes through the same debounce and becomes that one: a second would come back without it.
  it('folds into a refresh the answer brings', () => {
    cy.intercept('POST', '**/confirm_refresh/review').as('review')
    ask('Mark as reviewed')
    refreshWhileAsking()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@review')
    cy.contains('Reviewed').should('exist')
    expectPageRequests(1)
    cy.contains('Reviewed').should('exist')
  })

  // Turbo submits it through a <form> of its own, appended to <body>, which the morph removed.
  it('sends a link with data-turbo-method on accept', () => {
    ask('Return the role')
    refreshWhileAsking()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
  })

  // A visit that replaces the body takes the open dialog with it, and its question stays pending
  // until the next confirm: the page's refreshes are not held meanwhile.
  it('lets refreshes through once the open dialog left the page', () => {
    ask('Archive the meeting')
    cy.get('dialog[data-bali-confirm][open]').then($dialog => $dialog[0].remove())
    refreshWhileAsking()
    cy.wait('@page')
  })

  // No visit stops a frame's submission, so its refresh is not held: the page morphs under the
  // dialog, and «OK» sends the form as it was when Turbo asked.
  it('lets the refresh through for a form in a frame, which still sends on accept', () => {
    cy.intercept('GET', '**/lookbook/token_frame').as('frame')
    ask('Draw a token')
    refreshWhileAsking()
    cy.wait('@page')
    cy.get('dialog[data-bali-confirm][open]').should('exist')

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@frame')
    cy.get('#token-frame [data-test="frame-token"]').should('exist')
  })
})
