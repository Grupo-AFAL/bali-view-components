// #1512 — the one topbar icon. Its popover hangs off <body> (tippy), loads the dummy's
// /inbox/popover only when it first opens, and gives the focus back when it closes.
describe('Topbar inbox', () => {
  const trigger = 'a.bali-topbar-inbox-trigger'
  const panel = '#bali-inbox-panel'

  // Through the browser's own keyboard path (CDP), so Escape reaches the document the way a
  // person's key does.
  // `text` is what makes a key activate something: an Enter without it never submits a form.
  const sendKey = (key, code, keyCode, text) => {
    const send = (type) => Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: { type, key, code, text, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode }
    })
    return cy.then(() => send(text ? 'keyDown' : 'rawKeyDown').then(() => send('keyUp')))
  }

  beforeEach(() => {
    cy.intercept('GET', '**/inbox/popover*').as('popover')
    cy.visit('/bali/topbar/inbox/default')
  })

  it('sends no popover request before the first click', () => {
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-controller="topbar-inbox"]').should('exist')
    // Long enough for a lazy frame scrolled into view to have fired.
    cy.wait(500)
    cy.get('@popover.all').should('have.length', 0)
  })

  it('opens on click, loads the frame and moves the focus inside', () => {
    cy.get(trigger).click()

    cy.wait('@popover')
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
    cy.get(panel).should('be.visible').and('have.attr', 'role', 'dialog')
    cy.get(`${panel} .bali-inbox-popover-row`).should('have.length.at.least', 1)
    cy.focused().should('have.attr', 'id', 'bali-inbox-panel')
  })

  it('Escape closes it and returns the focus to the icon', () => {
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(panel).should('be.visible')

    sendKey('Escape', 'Escape', 27)

    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.focused().should('match', trigger)
  })

  it('a click outside closes it', () => {
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(panel).should('be.visible')

    cy.get('body').click(10, 400)

    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
  })

  // A document's file name has no spaces to break at. It wraps inside the panel instead of
  // scrolling it sideways, at the panel's 560px and at a phone's width (16px gutter each side).
  it('a title with no spaces wraps instead of scrolling the panel sideways', () => {
    const title = 'CAP-FOR-97_Solicitud_para_Capacitacion_Tecnica_o_Especializada_del_Personal'
    const clean = `Task.where(title: "${title}").delete_all`
    cy.task('railsRunner', `${clean}; Project.first.tasks.create!(title: "${title}", due_date: Date.yesterday)`)

    ;[[1440, 900, 560], [390, 844, 358]].forEach(([viewportWidth, viewportHeight, panelWidth]) => {
      cy.viewport(viewportWidth, viewportHeight)
      cy.visit('/bali/topbar/inbox/default')
      cy.get(trigger).click()
      cy.wait('@popover')
      cy.get(`${panel} .bali-inbox-popover-row`).contains(title).should('be.visible')
      cy.get(panel).should(($panel) => {
        expect($panel[0].getBoundingClientRect().width, 'panel width').to.equal(panelWidth)
        expect($panel[0].scrollWidth, 'nothing scrolls sideways').to.be.at.most($panel[0].clientWidth)
      })
    })

    cy.task('railsRunner', clean)
  })

  it('a second open reloads the frame', () => {
    cy.get(trigger).click()
    cy.wait('@popover')
    sendKey('Escape', 'Escape', 27)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')

    cy.get(trigger).click()

    cy.wait('@popover')
    cy.get('@popover.all').should('have.length', 2)
  })

  it('a modified click is the link, and opens no popover', () => {
    cy.get(trigger).should('have.attr', 'href', '/inbox')
    cy.get(trigger).then(($link) => {
      const doc = $link[0].ownerDocument
      let preventedByController = null
      // On the document, so it runs after the controller's own listener on the link. It records
      // what the controller did and then stops the navigation a real cmd-click would start.
      const record = (event) => {
        preventedByController = event.defaultPrevented
        event.preventDefault()
      }
      doc.addEventListener('click', record, { once: true })
      $link[0].dispatchEvent(new doc.defaultView.MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }))
      expect(preventedByController, 'the controller left the click alone').to.equal(false)
    })
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-tippy-root]').should('not.exist')

    // The same link, clicked plainly, does open it: the controller was there all along.
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
  })

  // The panel hangs off <body> while open and the row's link leaves the page from inside it.
  it('Back after following a row leaves a closed popover and a working icon', () => {
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(`${panel} .bali-inbox-popover-row`).first().click()
    cy.location('pathname').should('not.include', '/lookbook')

    cy.go('back')

    cy.location('pathname').should('include', '/bali/topbar/inbox/default')
    cy.get('[data-tippy-root]').should('not.exist')
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get(trigger).click()
    cy.get(panel).should('be.visible')
  })

  // What Bali::Inbox::Badge.refresh broadcasts: a fresh Bali::Topbar::Inbox::Component::SIGNAL_ID
  // element and no count. Its arrival is what makes the icon fetch its own badge.
  const announceNotice = () => cy.window().then((win) => win.Turbo.renderStreamMessage(
    '<turbo-stream action="replace" target="bali-inbox-signal"><template>' +
    '<span id="bali-inbox-signal" hidden data-topbar-inbox-target="signal"></span></template></turbo-stream>'
  ))

  it('a new notice on the stream makes the icon fetch its badge', () => {
    cy.intercept('GET', '**/inbox/badge').as('badge')
    cy.get('#bali-inbox-signal').should('exist')

    announceNotice()

    cy.wait('@badge')
    cy.get('#bali-inbox-badge .sr-only').should('exist')
  })

  // With the session expired, the badge request is redirected to the sign-in page, which has no
  // badge frame; an error page has none either.
  ;[200, 500].forEach((statusCode) => {
    it(`keeps its count when the badge request answers ${statusCode} without the frame`, () => {
      const errors = []
      cy.on('uncaught:exception', (error) => {
        errors.push(error.message)
        return false
      })
      cy.intercept({ method: 'GET', url: '**/inbox/badge', times: 1 }, {
        statusCode,
        headers: { 'content-type': 'text/html' },
        body: '<html><head></head><body><form id="sign-in"></form></body></html>'
      }).as('badge')
      cy.get('#bali-inbox-badge .sr-only').invoke('text').as('label')

      announceNotice()

      cy.wait('@badge')
      cy.get('#bali-inbox-badge[complete]').should('exist')
      // Turbo's rejection reaches the window in a task of its own: count the errors a frame later.
      cy.window().then((win) => new Cypress.Promise((resolve) => win.requestAnimationFrame(resolve)))
      cy.get('#bali-inbox-badge .turbo-frame-error').should('not.exist')
      cy.get('@label').then((label) => cy.get('#bali-inbox-badge .sr-only').should('have.text', label))
      cy.then(() => expect(errors.join('\n'), 'uncaught errors').to.be.empty)

      cy.intercept('GET', '**/inbox/badge').as('badgeAgain')
      announceNotice()
      cy.wait('@badgeAgain').its('response.body').should('include', 'id="bali-inbox-badge"')
      cy.get('#bali-inbox-badge .sr-only').should('exist')
      cy.then(() => expect(errors.join('\n'), 'uncaught errors').to.be.empty)
    })
  })

  // An opened panel turned away by an auth gate (a redirect to sign in once the session expired):
  // the page the person is on is asked for again, which the gate remembers to return to after
  // signing in, instead of Turbo's "Content missing" inside the panel or the popover's fragment as
  // the page. Also with a page that refreshes by morphing, as four of afal-apps' do.
  ;[false, true].forEach((morph) => {
    it(`visits the page again when an opened panel is redirected${morph ? ', on a morphing page' : ''}`, () => {
      const errors = []
      cy.on('uncaught:exception', (error) => {
        errors.push(error.message)
        return false
      })
      let morphed = false
      if (morph) {
        cy.document().then((doc) => {
          doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
          doc.addEventListener('turbo:morph', () => { morphed = true }, { once: true })
        })
      }
      cy.intercept({ method: 'GET', url: '**/inbox/popover*', times: 1 }, (req) => req.redirect('/stub-sign-in', 302))
      cy.intercept({ method: 'GET', pathname: '/stub-sign-in' }, {
        statusCode: 200,
        headers: { 'content-type': 'text/html' },
        body: '<html><head></head><body><form id="sign-in"></form></body></html>'
      }).as('signIn')
      cy.location('pathname').then((pathname) => cy.intercept({ method: 'GET', pathname }).as('samePage'))
      cy.window().its('history.length').as('historyLength')

      cy.get(trigger).click()

      cy.wait('@signIn')
      cy.wait('@samePage')
      if (morph) {
        cy.wrap(null).should(() => expect(morphed, 'the revisit is a morphing refresh').to.equal(true))
        cy.get(trigger).click()
        cy.get(panel).should('be.visible')
      }
      cy.get('form#sign-in').should('not.exist')
      cy.contains('Content missing').should('not.exist')
      cy.get('@historyLength').then((length) => cy.window().its('history.length').should('equal', length))
      cy.then(() => expect(errors.join('\n'), 'uncaught errors').to.be.empty)
    })
  })

  // On a morphing page the revisit itself is redirected to sign in, and the morph takes the icon
  // away with the popper: nothing is left to reset, and nothing may throw.
  it('lets a morph to the sign-in page take the icon away without an error', () => {
    const errors = []
    cy.on('uncaught:exception', (error) => {
      errors.push(error.message)
      return false
    })
    let morphed = false
    cy.document().then((doc) => {
      doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
      doc.addEventListener('turbo:morph', () => { morphed = true }, { once: true })
    })
    cy.intercept({ method: 'GET', url: '**/inbox/popover*', times: 1 }, (req) => req.redirect('/stub-sign-in', 302))
    cy.intercept({ method: 'GET', pathname: '/stub-sign-in' }, {
      statusCode: 200,
      headers: { 'content-type': 'text/html' },
      body: '<html><head></head><body><form id="sign-in"></form></body></html>'
    })
    cy.location('pathname').then((pathname) => cy.intercept({ method: 'GET', pathname, times: 1 }, (req) => {
      req.continue((res) => { res.body = res.body.replace(/<body[\s\S]*<\/body>/, '<body><form id="sign-in"></form></body>') })
    }).as('samePage'))

    cy.get(trigger).click()

    cy.wait('@samePage')
    cy.wrap(null).should(() => expect(morphed, 'the revisit is a morphing refresh').to.equal(true))
    cy.get('form#sign-in').should('exist')
    cy.get(trigger).should('not.exist')
    cy.then(() => expect(errors.join('\n'), 'uncaught errors').to.be.empty)
  })

  // #1605 — a morph that cannot keep the icon's element in place (here the response puts the icon
  // after the user menu) builds a new one and moves the panel into it by its id. The old element's
  // controller disconnects after that, and the panel has to stay where the morph put it.
  ;[false, true].forEach((open) => {
    it(`opens after a morphing refresh builds the icon anew${open ? ', the panel open when it lands' : ''}`, () => {
      let morphed = false
      cy.document().then((doc) => {
        doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">')
        doc.addEventListener('turbo:morph', () => { morphed = true }, { once: true })
      })
      cy.location('pathname').then((pathname) => cy.intercept({ method: 'GET', pathname, times: 1 }, (req) => {
        req.continue((res) => {
          const page = new DOMParser().parseFromString(res.body, 'text/html')
          const inbox = page.querySelector('.bali-topbar-inbox')
          page.querySelector('.bali-topbar-user-menu').after(inbox)
          res.body = `<!DOCTYPE html>${page.documentElement.outerHTML}`
        })
      }).as('samePage'))
      if (open) {
        cy.get(trigger).click()
        cy.wait('@popover')
        cy.get(panel).should('be.visible')
      }

      cy.window().then((win) => win.Turbo.renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>'))

      cy.wait('@samePage')
      cy.wrap(null).should(() => expect(morphed, 'the refresh morphs').to.equal(true))
      cy.get('.bali-topbar-user-menu + .bali-topbar-inbox').should('exist')
      cy.document().should((doc) => {
        const panels = doc.querySelectorAll(panel)
        expect(panels, 'panels in the document').to.have.length(1)
        expect(panels[0].closest('.bali-topbar-inbox'), "the panel's icon").to.equal(doc.querySelector('.bali-topbar-inbox'))
      })
      cy.get(trigger).click()
      cy.wait('@popover')
      cy.get(panel).should('be.visible')
    })
  })

  // The reclaim #1605 narrowed: the same element moved within the page (a `data-turbo-permanent`
  // topbar carried to the next page is one) reconnects its controller while the panel still hangs in
  // the popper tippy left it in, and has to get it back.
  it('opens again after its own element moves, the panel last left in its popper', () => {
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(panel).should('be.visible')
    cy.get(trigger).click()
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')

    cy.get('.bali-topbar-inbox').then(($inbox) => $inbox[0].parentElement.append($inbox[0]))

    cy.get('.bali-topbar-user-menu + .bali-topbar-inbox').should('exist')
    cy.document().should((doc) => {
      expect(doc.querySelector('.bali-topbar-inbox').querySelector(panel), 'the panel back in its icon').to.not.equal(null)
    })
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(panel).should('be.visible')
  })

  // An error page is no gate: it is shown as it came, and the page is not visited again (which
  // would drop what the person typed on it, with nothing said).
  it('shows the error page an opened panel gets instead of its frame', () => {
    const errors = []
    cy.on('uncaught:exception', (error) => {
      errors.push(error.message)
      return false
    })
    cy.intercept({ method: 'GET', url: '**/inbox/popover*', times: 1 }, {
      statusCode: 500,
      headers: { 'content-type': 'text/html' },
      body: '<html><head></head><body><h1 id="server-error">We are sorry</h1></body></html>'
    }).as('serverError')
    cy.location('pathname').then((pathname) => cy.intercept({ method: 'GET', pathname }, cy.spy().as('samePage')))

    cy.get(trigger).click()

    cy.wait('@serverError')
    cy.get('#server-error').should('exist')
    cy.get('@samePage').should('not.have.been.called')
    cy.then(() => expect(errors.join('\n'), 'uncaught errors').to.be.empty)
  })

  it('marking every notice read from the popover clears the icon\'s dot', () => {
    cy.task('railsRunner', 'Movie.order(:id).first.notify(recipient: User.demo, kind: :movie_released, ' +
            'message: "A notice for Cypress")')
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(`${panel} .bali-inbox-popover-row`).should('exist')
    cy.get('.bali-topbar-inbox-dot').should('exist')

    cy.get(`${panel} [role="tab"]`).eq(1).click()
    // By keyboard, as a person reaching it with Tab would: that is what leaves the focus on it.
    cy.get('#bali-inbox-popover-notices button[type="submit"]').focus()
    sendKey('Enter', 'Enter', 13, '\r')

    cy.get('.bali-topbar-inbox-dot').should('not.exist')
    cy.get(`${trigger} .sr-only`).should('not.contain', 'unread')
    // The button that had the focus was redrawn; the focus stays in the dialog.
    cy.focused().should('have.attr', 'id', 'bali-inbox-panel')
  })

  it('the Avisos tab loads on its first click', () => {
    cy.intercept('GET', '**/inbox/popover?tab=notices*').as('notices')
    cy.get(trigger).click()
    cy.wait('@popover')
    // The skeleton's tabs are inert; these are the loaded ones.
    cy.get(`${panel} .bali-inbox-popover-row`).should('exist')

    cy.get(`${panel} [role="tab"]`).eq(1).click()

    cy.wait('@notices')
    cy.get('#bali-inbox-popover-notices').should('exist')
  })
})

// #1567 — the open panel hangs off the <body> a Turbo visit replaces. The admin shell has the icon
// in its topbar and a sidebar link to a page whose response the test holds, so the visit stays in
// progress (`aria-busy` on <html>) for as long as the test needs.
describe('Topbar inbox across a Turbo visit', () => {
  const appOrigin = new URL(Cypress.config('baseUrl')).origin
  const trigger = 'a.bali-topbar-inbox-trigger'
  const panel = '#bali-inbox-panel'
  const destination = '/admin/studios'
  let release

  const holdDestination = () => {
    release = null
    cy.intercept({ method: 'GET', pathname: destination }, (req) =>
      new Promise((resolve) => { release = resolve }).then(() => req.continue())
    )
  }
  const releaseDestination = () =>
    cy.wrap(null).should(() => expect(release, 'the held request').to.be.a('function')).then(() => release())

  // The element's own `click()`: no pointer crosses the link, so Turbo's `mouseenter` prefetch sends
  // no second request for the hold to catch.
  const followSidebarLink = (path) => cy.get(`a[href="${path}"]:visible`).first().then(($link) => $link[0].click())

  const visitEnded = (path) => {
    cy.location('pathname').should('eq', path)
    cy.get('html[aria-busy]').should('not.exist')
  }

  beforeEach(() => {
    cy.intercept('GET', '**/inbox/popover*').as('popover')
  })

  it('a panel opened while the visit loads is open on the page it brings', () => {
    cy.visit(`${appOrigin}/admin`)
    holdDestination()
    followSidebarLink(destination)
    cy.get('html[aria-busy]').should('exist')

    cy.get(trigger).click()
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
    releaseDestination()

    visitEnded(destination)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
    cy.get(panel).should('be.visible')
    cy.get(`${panel} .bali-inbox-popover-row`).should('have.length.at.least', 1)
  })

  // Turbo paints the cached page first and then the response: two renders, two controllers.
  it('a panel opened before the cached preview paints is open once the response replaces it', () => {
    cy.visit(`${appOrigin}${destination}`)
    followSidebarLink('/admin')
    visitEnded('/admin')
    holdDestination()

    cy.get(trigger).then(($trigger) => {
      const doc = $trigger[0].ownerDocument
      doc.querySelector(`a[href="${destination}"]`).click()
      expect(doc.documentElement.hasAttribute('aria-busy'), 'the visit has started').to.equal(true)
      expect(doc.documentElement.hasAttribute('data-turbo-preview'), 'the preview has not painted yet').to.equal(false)
      $trigger[0].click()
    })
    cy.get('html[data-turbo-preview]').should('exist')
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    releaseDestination()

    visitEnded(destination)
    cy.get('html[data-turbo-preview]').should('not.exist')
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
    cy.get(panel).should('be.visible')
  })

  it('a panel opened and closed while the visit loads stays closed', () => {
    cy.visit(`${appOrigin}/admin`)
    holdDestination()
    followSidebarLink(destination)
    cy.get('html[aria-busy]').should('exist')

    cy.get(trigger).click()
    cy.get(trigger).should('have.attr', 'aria-expanded', 'true')
    cy.get(trigger).click()
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    releaseDestination()

    visitEnded(destination)
    // Long enough for an open on `turbo:load` to have shown the panel.
    cy.wait(300)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-tippy-root]').should('not.exist')
  })

  // The row's link renders the next page while the panel is still open.
  it('a panel opened on a loaded page arrives closed on the page one of its rows leads to', () => {
    cy.visit(`${appOrigin}/admin`)
    cy.get(trigger).click()
    cy.wait('@popover')
    cy.get(`${panel} .bali-inbox-popover-row`).first().click()

    visitEnded('/admin/projects/1')
    cy.get(trigger).should('exist')
    cy.wait(300)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-tippy-root]').should('not.exist')
  })

  // The row's visit cancels the held one; a click inside the panel never goes through `close()`.
  it('a panel opened while one visit loads arrives closed on the page a row leads to instead', () => {
    cy.visit(`${appOrigin}/admin`)
    holdDestination()
    followSidebarLink(destination)
    cy.get('html[aria-busy]').should('exist')
    cy.get(trigger).click()
    cy.wait('@popover')

    cy.get(`${panel} .bali-inbox-popover-row`).first().click()
    releaseDestination()

    visitEnded('/admin/projects/1')
    cy.get(trigger).should('exist')
    cy.wait(300)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-tippy-root]').should('not.exist')
  })

  // Brought over by the visit, it is now the panel of a loaded page.
  it('a panel the visit brought arrives closed on the page one of its rows leads to', () => {
    cy.visit(`${appOrigin}/admin`)
    holdDestination()
    followSidebarLink(destination)
    cy.get('html[aria-busy]').should('exist')
    cy.get(trigger).click()
    releaseDestination()
    visitEnded(destination)
    cy.get(`${panel} .bali-inbox-popover-row`).should('have.length.at.least', 1)

    cy.get(`${panel} .bali-inbox-popover-row`).first().click()

    visitEnded('/admin/projects/1')
    cy.get(trigger).should('exist')
    cy.wait(300)
    cy.get(trigger).should('have.attr', 'aria-expanded', 'false')
    cy.get('[data-tippy-root]').should('not.exist')
  })

  // A render can replace the page while `open()` waits for tippy.js, a chunk of its own in a split
  // build. Here the element leaves in the same task as the click, before the import resolves.
  it('an open whose element leaves the page before tippy.js arrives does not go to the full page', () => {
    cy.visit(`${appOrigin}/admin`)
    cy.intercept({ method: 'GET', pathname: '/inbox' }).as('fullPage')

    cy.get(trigger).then(($trigger) => {
      $trigger[0].click()
      $trigger[0].closest('[data-controller~="topbar-inbox"]').remove()
    })

    // Long enough for `location.assign` to have left.
    cy.wait(500)
    cy.get('@fullPage.all').should('have.length', 0)
    cy.location('pathname').should('eq', '/admin')
  })
})
