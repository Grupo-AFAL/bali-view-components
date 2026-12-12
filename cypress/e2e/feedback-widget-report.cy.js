// #1618 — the panel opened on one report instead of the list: from `report_param` in the
// page's address, and from `bali:feedback:open`. The previews point the widget at the dummy
// app, whose stand-in embed answers `/embed/feedback_posts/:id` and prints the path it got.
describe('FeedbackWidget opened on a report', () => {
  const appOrigin = new URL(Cypress.config('baseUrl')).origin
  const preview = '/bali/feedback_widget/open_on_a_report'
  // `cy.visit` resolves against the base URL; `Turbo.visit` against the page's origin.
  const full = (path) => `${Cypress.config('baseUrl')}${path}`
  const drawer = () => cy.get('#feedback-widget')
  const frame = () => cy.get('[data-feedback-widget-target="iframe"]')

  const spyOnEmbed = () => cy.intercept('GET', `${appOrigin}/embed/**`).as('embed')

  const expectOpenOn = (path) => {
    drawer().should('have.class', 'drawer-open')
    frame().should(($frame) => {
      const src = new URL($frame.attr('src'))
      expect(src.pathname).to.equal(path)
      expect(src.searchParams.get('color_scheme')).to.equal('light')
    })
  }

  // The address is read on `turbo:load`, once the page has loaded, so "nothing opened" is
  // only worth asserting after that has had time to happen.
  const expectShut = () => {
    cy.wait(500)
    cy.get('@embed.all').should('have.length', 0)
    drawer().should('not.have.class', 'drawer-open')
  }

  beforeEach(() => {
    // The widget asks for its badge as it connects: waiting on it is waiting on the controller.
    cy.intercept('GET', `${appOrigin}/api/v1/projects/*/badge*`, { body: { unread_count: 0 } }).as('badge')
    cy.intercept('POST', `${appOrigin}/api/v1/projects/*/badge/read`, { statusCode: 204 })
  })

  it('opens straight on the report the address names, and takes the parameter out of it', () => {
    spyOnEmbed()
    cy.visit(`${preview}?report=42`)

    expectOpenOn('/embed/feedback_posts/42')
    cy.location('search').should('equal', '')
    // Turbo's own record of the address too: it is the `Referer` of the next visit, and what
    // tells a form's same-page redirect (`replace`) from a new entry (`advance`).
    cy.window().its('Turbo.session.history.location.search').should('equal', '')
    // The first page the frame asks for is the report, not the list on the way to it.
    cy.wait('@embed').its('request.url').should('include', '/embed/feedback_posts/42?')

    // The report gets the token like the list does: by message, once the frame has loaded.
    frame().its('0.contentDocument.body').find('#received-token').should(($token) => {
      expect($token.text()).to.match(/^ey/)
    })
  })

  it('ignores the parameter when the widget was given no report_param', () => {
    spyOnEmbed()
    cy.visit('/bali/feedback_widget/default?report=42')

    expectShut()
    cy.location('search').should('equal', '?report=42')
  })

  // Nothing that could leave the report's path segment is let through, and the parameter
  // leaves the address anyway.
  ;['..', '%2e%2e', '42/answers'].forEach((report) => {
    it(`refuses ${report} as a report id`, () => {
      spyOnEmbed()
      cy.visit(`${preview}?report=${encodeURIComponent(report)}`)

      expectShut()
      cy.location('search').should('equal', '')
    })
  })

  // The inbox's row and notice go through `open_item`/`open_notice`, which redirect: Turbo
  // renders the page at the address it asked for and puts the redirect's in place afterwards.
  it('opens on the report after a Turbo visit that followed a redirect', () => {
    cy.intercept('GET', `${appOrigin}/inbox-open-item`, (req) => {
      req.redirect(full(`${preview}?report=42`), 302)
    })
    cy.visit(preview)
    cy.wait('@badge')
    spyOnEmbed()

    cy.window().then((win) => win.Turbo.visit(`${appOrigin}/inbox-open-item`))

    expectOpenOn('/embed/feedback_posts/42')
    cy.location('search').should('equal', '')
  })

  // A second visit to the same address shows Turbo's cached copy first. Opened there, the
  // panel went with the copy when the response replaced it, and the parameter was already gone.
  it('opens on the page Turbo renders from the response, not on its cached preview', () => {
    cy.visit(preview)
    cy.wait('@badge')
    cy.window().then((win) => win.Turbo.visit(full(`${preview}?report=42`)))
    expectOpenOn('/embed/feedback_posts/42')
    cy.window().then((win) => win.Turbo.visit(full('/bali/feedback_widget/default')))
    cy.get('[data-feedback-widget-report-param-value]').should('not.exist')

    cy.intercept({ method: 'GET', pathname: `/lookbook/preview${preview}`, query: { report: '42' } }, (req) => {
      req.on('response', (res) => { res.setDelay(1000) })
    }).as('page')
    cy.window().then((win) => {
      win.document.addEventListener('turbo:render', () => {
        win.firstRenderWasPreview = win.document.documentElement.hasAttribute('data-turbo-preview')
      }, { once: true })
      win.Turbo.visit(full(`${preview}?report=42`))
    })
    cy.wait('@page')
    cy.window().its('firstRenderWasPreview').should('equal', true)

    expectOpenOn('/embed/feedback_posts/42')
  })

  // A drawer or modal whose response is a whole page swaps the body and fires `turbo:load`
  // before Stimulus has disconnected the outgoing widget (modal/index.js `_replaceBodyAndURL`).
  // That widget must leave the parameter alone, for a reload to open the report.
  it('leaves the address alone when the widget hearing turbo:load is no longer on the page', () => {
    cy.visit(preview)
    cy.wait('@badge')
    spyOnEmbed()

    // The three steps of `_replaceBodyAndURL`, in one tick as there.
    cy.window().then((win) => {
      win.document.body.replaceWith(win.document.createElement('body'))
      win.Turbo.session.history.push(new URL(`${win.location.pathname}?report=42`, win.location.href))
      win.Turbo.session.pageBecameInteractive()
    })

    cy.wait(500)
    cy.get('@embed.all').should('have.length', 0)
    cy.location('search').should('equal', '?report=42')
  })

  describe('bali:feedback:open', () => {
    const send = (detail) => cy.document().then((doc) => {
      doc.dispatchEvent(new CustomEvent('bali:feedback:open', { detail }))
    })

    it('opens on the report it names', () => {
      cy.visit(preview)
      cy.wait('@badge')

      send({ report: 7 })

      expectOpenOn('/embed/feedback_posts/7')
    })

    it('opens on the list without a report, as the button does', () => {
      cy.visit(preview)
      cy.wait('@badge')

      send()

      expectOpenOn('/embed/feedback_posts')
    })
  })

  // afal-apps' `feedback_widget_opener_controller.js`, until it moves to `report_param`: it
  // clicks the trigger target, reads the iframe target's `src` on the next line and rewrites
  // it. A `src` assigned any later than inside the click leaves it nothing to rewrite.
  it('keeps the trigger and iframe targets the afal-apps opener rewrites in the same tick', () => {
    spyOnEmbed()
    cy.visit('/bali/feedback_widget/default')
    cy.wait('@badge')

    cy.document().then((doc) => {
      const trigger = doc.querySelector('[data-feedback-widget-target="trigger"]')
      const iframe = doc.querySelector('[data-feedback-widget-target="iframe"]')

      trigger.click()
      const src = new URL(iframe.src, doc.location.href)
      expect(src.pathname).to.equal('/embed/feedback_posts')
      src.pathname = `${src.pathname}/42`
      iframe.src = src.toString()
    })

    expectOpenOn('/embed/feedback_posts/42')
  })
})
