// #1750 — a refresh of the page starts a visit, and the visit stops the page submission that is
// asking or in flight (`Navigator#stop` in @hotwired/turbo 8): «OK» sent nothing. /confirm_refresh
// refreshes by morph, as afal-apps' meeting page does.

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
  const refreshThePage = (times = 1) => {
    for (let i = 0; i < times; i++) {
      cy.window().then(win => {
        const proposals = win.__proposals
        win.Turbo.renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>')
        cy.window().its('__proposals').should('equal', proposals + 1)
      })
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
    refreshThePage()
    expectNoPageRequest()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
    cy.wait('@page')
    cy.get('@token').then(token => cy.get('[data-test="page-token"]').should('not.have.text', token))
    expectPageRequests(1)
  })

  it('refreshes the page once on cancel, however many refreshes arrived while it asked', () => {
    ask('Archive the meeting')
    refreshThePage(3)
    expectNoPageRequest()

    cy.get('#bali-confirm-cancel-btn').click()
    cy.wait('@page')
    expectPageRequests(1)
    cy.get('@noop.all').should('have.length', 0)
  })

  it('keeps the errors of a 422: the refresh would morph them away', () => {
    cy.intercept('POST', '**/confirm_refresh/close').as('close')
    ask('Close the capture')
    refreshThePage()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@close').its('response.statusCode').should('equal', 422)
    cy.get('[data-test="capture-error"]').should('contain', 'could not close')
    expectPageRequests(0)
    cy.get('[data-test="capture-error"]').should('contain', 'could not close')
  })

  it('keeps the errors a 422 Turbo Stream drew', () => {
    cy.intercept('POST', '**/confirm_refresh/lock').as('lock')
    ask('Lock the minutes')
    refreshThePage()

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
    refreshThePage()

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
    refreshThePage()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@review')
    cy.contains('Reviewed').should('exist')
    expectPageRequests(1)
    cy.contains('Reviewed').should('exist')
  })

  // Turbo submits it through a <form> of its own, appended to <body>, which the morph removed.
  it('sends a link with data-turbo-method on accept, and refreshes the page after it', () => {
    ask('Return the role')
    refreshThePage()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
    cy.wait('@page')
    expectPageRequests(1)
  })

  // Turbo then dispatches the submission's end on <html>.
  it('refreshes the page after a submission whose form left the page while it asked', () => {
    ask('Archive the meeting')
    cy.window().then(win => win.Turbo.renderStreamMessage(
      '<turbo-stream action="remove" targets="form[action=\'/lookbook/noop\']"></turbo-stream>'))
    cy.get('form[action="/lookbook/noop"]').should('not.exist')
    refreshThePage()

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
    cy.wait('@page')
    expectPageRequests(1)
  })

  describe('while the accepted submission is on its way', () => {
    const slow = (route, alias) => cy.intercept('POST', route, req => {
      req.on('response', res => { res.setDelay(2500) })
    }).as(alias)

    it('holds a refresh until it succeeds', () => {
      slow('**/lookbook/noop', 'delayed')
      ask('Archive the meeting')
      cy.get('#bali-confirm-accept-btn').click()
      refreshThePage()
      expectNoPageRequest()

      cy.wait('@delayed')
      cy.wait('@page')
      expectPageRequests(1)
    })

    // The other submission aborts the request, and Turbo still ends it, with no answer.
    it('drops a refresh once another submission stopped it', () => {
      let first = true
      cy.intercept('POST', '**/lookbook/noop', req => {
        if (first) req.on('response', res => { res.setDelay(2500) })
        first = false
      })
      ask('Archive the meeting')
      cy.get('#bali-confirm-accept-btn').click()
      refreshThePage()
      cy.document().then(doc => {
        doc.body.insertAdjacentHTML('beforeend', '<form id="autosave" method="post" action="/lookbook/noop"></form>')
        doc.getElementById('autosave').requestSubmit()
      })
      expectPageRequests(0)

      refreshThePage()
      cy.wait('@page')
      expectPageRequests(1)
    })

    // The question that stopped it holds the refresh in turn: its own cancel brings it.
    it('hands a refresh to the question that stopped it', () => {
      cy.intercept('POST', '**/confirm_refresh/review').as('review')
      slow('**/lookbook/noop', 'delayed')
      ask('Archive the meeting')
      cy.get('#bali-confirm-accept-btn').click()
      refreshThePage()

      ask('Mark as reviewed')
      cy.window().its('__proposals').should('equal', 2)
      expectNoPageRequest()
      cy.get('#bali-confirm-cancel-btn').click()
      cy.wait('@page')
      expectPageRequests(1)
      cy.get('@review.all').should('have.length', 0)
    })

    it('refreshes the page after it when it got no answer', () => {
      // Turbo rethrows the failed fetch, unhandled.
      cy.on('uncaught:exception', () => false)
      cy.intercept('POST', '**/lookbook/noop', { forceNetworkError: true }).as('lost')
      ask('Archive the meeting')
      refreshThePage()
      cy.get('#bali-confirm-accept-btn').click()
      cy.wait('@lost')
      cy.wait('@page')
      expectPageRequests(1)
    })

    it('hears its end even when the page stops that event on its way up', () => {
      cy.get('form[action="/lookbook/noop"]').then($form => {
        $form[0].addEventListener('turbo:submit-end', event => event.stopPropagation())
      })
      ask('Archive the meeting')
      refreshThePage()
      cy.get('#bali-confirm-accept-btn').click()
      cy.wait('@noop')
      cy.wait('@page')
      expectPageRequests(1)
    })

    it('drops a refresh when it answers 422', () => {
      slow('**/confirm_refresh/close', 'delayed')
      ask('Close the capture')
      cy.get('#bali-confirm-accept-btn').click()
      refreshThePage()
      expectNoPageRequest()

      cy.wait('@delayed').its('response.statusCode').should('equal', 422)
      cy.get('[data-test="capture-error"]').should('contain', 'could not close')
      expectPageRequests(0)
      cy.get('[data-test="capture-error"]').should('contain', 'could not close')
    })
  })

  // Another submission to the page (an autosave) stops the one that asked, which then sends nothing
  // and never ends.
  describe('once another submission stopped the one that asked', () => {
    const autosave = () => cy.document().then(doc => {
      doc.body.insertAdjacentHTML('beforeend', '<form id="autosave" method="post" action="/lookbook/noop"></form>')
      doc.getElementById('autosave').requestSubmit()
    })

    it('refreshes the page on the answer if that one is done', () => {
      ask('Archive the meeting')
      refreshThePage()
      autosave()
      cy.wait('@noop')

      cy.get('#bali-confirm-accept-btn').click()
      cy.wait('@page')
      expectPageRequests(1)
      cy.get('@noop.all').should('have.length', 1)
    })

    it('drops the refresh if that one is still on its way, which the refresh would stop', () => {
      cy.intercept('POST', '**/lookbook/noop', req => {
        req.on('response', res => { res.setDelay(2500) })
      }).as('delayed')
      ask('Archive the meeting')
      refreshThePage()
      autosave()

      cy.get('#bali-confirm-accept-btn').click()
      expectNoPageRequest()
      cy.wait('@delayed').its('response.statusCode').should('equal', 200)
      expectPageRequests(0)
    })
  })

  const leave = () => {
    cy.window().then(win => win.Turbo.visit('/confirm_refresh?away=1'))
    cy.location('search').should('equal', '?away=1')
  }

  const expectPagesRequested = (...searches) => {
    cy.wait(1000)
    cy.get('@page.all').then(calls => {
      expect(calls.map(call => new URL(call.request.url).search)).to.deep.equal(searches)
    })
  }

  // Off this page, nothing of the question is left: no refresh of it, and no hold on the next one.
  it('holds nothing on the next page after a visit stopped the submission on its way', () => {
    cy.intercept('POST', '**/lookbook/noop', req => {
      req.on('response', res => { res.setDelay(2500) })
    })
    ask('Archive the meeting')
    cy.get('#bali-confirm-accept-btn').click()
    refreshThePage()
    expectNoPageRequest()

    leave()
    refreshThePage()
    expectPagesRequested('?away=1', '?away=1')
  })

  // A host that pauses the request in `turbo:before-fetch-request` and never resumes it, as
  // afal-apps' autosave does after a failed save: Turbo never ends that submission, and a refresh
  // is held for it until it stops being the page's.
  describe('a submission a host paused for good', () => {
    beforeEach(() => {
      cy.document().then(doc => {
        let paused = false
        doc.addEventListener('turbo:before-fetch-request', event => {
          if (paused || event.detail.fetchOptions.method.toUpperCase() !== 'POST') return
          paused = true
          event.preventDefault()
        })
      })
      ask('Archive the meeting')
      cy.get('#bali-confirm-accept-btn').click()
      refreshThePage()
      expectNoPageRequest()
    })

    it('holds no refresh once the page sends something else', () => {
      cy.document().then(doc => {
        doc.body.insertAdjacentHTML('beforeend', '<form id="autosave" method="post" action="/lookbook/noop"></form>')
        doc.getElementById('autosave').requestSubmit()
      })
      cy.wait('@noop')
      refreshThePage()
      cy.wait('@page')
      expectPageRequests(1)
    })

    it('holds none on the next page, once a question there puts a dialog back', () => {
      leave()
      cy.window().then(win => { win.Turbo.config.forms.confirm('Leave the meeting?') })
      cy.get('#bali-confirm-cancel-btn').click()
      refreshThePage()
      expectPagesRequested('?away=1', '?away=1')
    })
  })

  // Turbo keeps the page's last submission after it ends. A frame's question about the same form
  // is not that submission's, and its refreshes are not held.
  describe('when the form, after a submission to the page, submits to a frame', () => {
    const toTheFrame = () => cy.get('form[action="/lookbook/noop"]').invoke('attr', 'data-turbo-frame', 'token-frame')

    const acceptAndRefresh = () => {
      ask('Archive the meeting')
      cy.get('#bali-confirm-accept-btn').click()
      cy.wait('@noop')
      refreshThePage()
      cy.wait('@page')
    }

    it('does not hold for the one the page declined', () => {
      ask('Archive the meeting')
      cy.get('#bali-confirm-cancel-btn').click()
      toTheFrame()
      acceptAndRefresh()
    })

    it('does not hold for the one the page sent', () => {
      cy.contains('button', 'Archive the meeting').as('trigger').invoke('removeAttr', 'data-turbo-confirm')
      cy.get('@trigger').click()
      cy.wait('@noop')
      cy.get('@trigger').invoke('attr', 'data-turbo-confirm', 'Archive this meeting?')
      toTheFrame()
      acceptAndRefresh()
    })
  })

  // A visit that replaces the body takes the open dialog with it, and its question stays pending
  // until the next confirm: the page's refreshes are not held meanwhile.
  it('lets refreshes through once the open dialog left the page', () => {
    ask('Archive the meeting')
    cy.get('dialog[data-bali-confirm][open]').then($dialog => $dialog[0].remove())
    refreshThePage()
    cy.wait('@page')
  })

  // No visit stops a frame's submission, so its refresh is not held: the page morphs under the
  // dialog, and «OK» sends the form as it was when Turbo asked.
  it('lets the refresh through for a form in a frame, which still sends on accept', () => {
    cy.intercept('GET', '**/lookbook/token_frame').as('frame')
    ask('Draw a token')
    refreshThePage()
    cy.wait('@page')
    cy.get('dialog[data-bali-confirm][open]').should('exist')

    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@frame')
    cy.get('#token-frame [data-test="frame-token"]').should('exist')
  })
})
