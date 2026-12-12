// #717 PR2 — the connect guard and the `debouncedSubmit` action of submit-on-change.
//
// A submit is counted by intercepting the GET the form makes, never by reading the page:
// the form GETs its own URL, so the only difference between "not submitted yet" and
// "submitted" is the query string on the request. Asserting on the rendered value would
// pass on the initial render too.
//
// The connect guard is for the `change` SlimSelect 3.x dispatched on the native <select> while
// it built its widget over the preview's `data-inner-html` options: measured then with
// `skip-initial-value="false"`, the page navigated to `?form_record[select]=1&form_record[text]=`
// on its own. 4.5.0 dispatches none, so loading the page no longer reaches the guard, and the
// first two tests dispatch that `change` themselves.
const PREVIEW = '/bali/submit_on_change/default'

// Only a submit carries a query string — `cy.visit(PREVIEW)` does not, so the initial
// page load never matches.
const spyOnSubmits = () => cy.intercept('GET', '**/bali/submit_on_change/default?*').as('submit')

const form = () => cy.get('form[data-controller="submit-on-change"]')

// Leaves for another preview with a full visit and comes back with Back. The probe on <body> is
// what tells Turbo's snapshot from a fresh render. Waits for the visit in progress first: one
// started under it is dropped.
const leaveAndComeBack = () => {
  cy.window().should(win => expect(win.Turbo.navigator.currentVisit).to.equal(undefined))
  cy.document().then(doc => doc.body.setAttribute('data-cache-probe', ''))
  cy.window().then(win => win.Turbo.visit(new URL('../submit_on_change/default', win.location.href).href))
  cy.get('body').should('not.have.attr', 'data-cache-probe')
  cy.go('back')
  cy.get('body').should('have.attr', 'data-cache-probe')
}

// Moving the form connects its controller again, and the `change` goes out before the frame the
// guard waits for: Stimulus connects from a MutationObserver, whose callback runs ahead of the
// `await`.
const changeAsTheFormConnects = () =>
  form().then(async ([element]) => {
    element.parentNode.append(element)
    await Promise.resolve()

    const { Event } = element.ownerDocument.defaultView
    element.querySelector('#form_record_select').dispatchEvent(new Event('change', { bubbles: true }))
  })

describe('SubmitOnChangeController', () => {
  beforeEach(() => {
    spyOnSubmits()
    cy.visit(PREVIEW)
    cy.get('.ss-main').should('exist')
  })

  it('drops a change fired in the frame the form connects in', () => {
    changeAsTheFormConnects()
    cy.wait(500)

    cy.get('@submit.all').should('have.length', 0)
    cy.location('search').should('eq', '')
  })

  it('submits that change with skip-initial off', () => {
    form().invoke('attr', 'data-submit-on-change-skip-initial-value', 'false')
    changeAsTheFormConnects()

    cy.wait('@submit').its('request.url').should('include', 'form_record%5Bselect%5D=1')
  })

  it('submits as soon as the select changes', () => {
    cy.get('.ss-main').click()
    cy.get('.ss-content .ss-list .ss-option').contains('Comedy').click()

    cy.wait('@submit').its('request.url').should('include', 'form_record%5Bselect%5D=2')
    cy.get('@submit.all').should('have.length', 1)
  })

  it('submits once after the delay when typing, not once per keystroke', () => {
    // Four keystrokes well inside the 300ms default: without the debounce this is four
    // submits, and the count below is what tells them apart.
    cy.get('#form_record_text').type('noir')

    cy.wait('@submit').its('request.url').should('include', 'form_record%5Btext%5D=noir')
    cy.get('@submit.all').should('have.length', 1)
  })
})

// A `required` field still empty must not block the re-render that `action`/`method` set up,
// and must keep blocking the form's own submit. The submitter that carries `formaction` is the
// only one the controller creates, so it is the only path that skips validation.
describe('SubmitOnChangeController with a required field empty', () => {
  const pickComedy = () => cy.get('#form_record_select').select('Comedy')

  it('re-renders through action/method without validating', () => {
    cy.intercept('GET', '**/bali/submit_on_change/refresh?*').as('refresh')
    cy.visit('/bali/submit_on_change/refresh')

    pickComedy()

    cy.wait('@refresh').its('request.url').should('include', 'form_record%5Bselect%5D=2')
  })

  it('still validates when the form submits itself', () => {
    cy.intercept('GET', '**/bali/submit_on_change/validated?*').as('submit')
    cy.visit('/bali/submit_on_change/validated')
    cy.window().then(w => cy.spy(w.HTMLFormElement.prototype, 'requestSubmit').as('requestSubmit'))

    pickComedy()

    // The change reached requestSubmit, and validation alone stopped the request
    cy.get('@requestSubmit').should('have.been.calledOnce')
    cy.get('@submit.all').should('have.length', 0)
    cy.location('search').should('eq', '')
  })
})

// #1686. A saved record's form carries a hidden `_method=patch`, which Rails reads over the
// method the request arrives with. The request is a POST either way, so what tells them apart is
// how Rails routed it: `/lookbook/noop` routes POST only, and a PATCH there answers 404.
describe('SubmitOnChangeController on the form of a saved record', () => {
  beforeEach(() => {
    cy.intercept('POST', '**/lookbook/noop').as('noop')
    cy.visit('/bali/submit_on_change/saved_record')
  })

  it('sends `method` over the form\'s own `_method`', () => {
    cy.get('#form_record_select').select('Comedy')

    cy.wait('@noop').its('response.statusCode').should('eq', 200)
  })

  // The choice was saved and the page never left, so its rendered `Drama` is the stale one:
  // only a GET form is put back before Turbo caches the page.
  it('keeps a saved choice in the page Back restores', () => {
    cy.get('#form_record_select').select('Comedy')
    cy.wait('@noop')

    leaveAndComeBack()

    cy.get('#form_record_select').should('have.value', '2')
  })

  // The submitter is the default button of a form with no button of its own, and implicit
  // submission clicks it, hidden as it is.
  it('sends Enter in a field through action/method as well', () => {
    cy.get('#form_record_text').type('note{enter}')

    cy.wait('@noop').its('response.statusCode').should('eq', 200)
  })

  // A browser reads `formmethod="delete"` as GET: with Turbo off the fields went out in the URL,
  // the CSRF token among them.
  for (const turbo of ['true', 'false']) {
    it(`sends method: "delete" as a POST carrying _method, with data-turbo ${turbo}`, () => {
      cy.intercept('**/lookbook/noop*', { statusCode: 200, body: '<p>Sent</p>' }).as('anyNoop')
      form().invoke('attr', 'data-turbo', turbo)
      form().invoke('attr', 'data-submit-on-change-method-value', 'delete')
      // Put back by the next change, with the method the form has now.
      form().find('[data-submit-on-change-target="submitter"]').invoke('remove')
      cy.get('#form_record_select').select('Comedy')

      cy.wait('@anyNoop').its('request').then(request => {
        expect(request.method).to.equal('POST')
        expect(new URL(request.url).search, 'the query').to.equal('')
        expect(new URLSearchParams(request.body).getAll('_method')).to.deep.equal(['patch', 'delete'])
      })
    })
  }

  for (const turbo of ['true', 'false']) {
    it(`sends the verb of a form written method="delete", with only action, with data-turbo ${turbo}`, () => {
      cy.intercept('**/lookbook/noop*', { statusCode: 200, body: '<p>Sent</p>' }).as('anyNoop')
      form().invoke('attr', 'data-turbo', turbo)
      form().invoke('attr', 'method', 'delete')
      form().invoke('removeAttr', 'data-submit-on-change-method-value')
      form().find('input[type="hidden"][name="_method"]').invoke('remove')
      form().find('[data-submit-on-change-target="submitter"]').invoke('remove')
      cy.get('#form_record_select').select('Comedy')

      cy.wait('@anyNoop').its('request').then(request => {
        expect(request.method).to.equal('POST')
        expect(new URLSearchParams(request.body).getAll('_method')).to.deep.equal(['delete'])
      })
    })

    it(`leaves the CSRF token out of a GET's URL, with data-turbo ${turbo}`, () => {
      cy.intercept('**/lookbook/noop*', { statusCode: 200, body: '<p>Sent</p>' }).as('anyNoop')
      form().invoke('attr', 'data-turbo', turbo)
      form().invoke('attr', 'data-submit-on-change-method-value', 'get')
      form().find('[data-submit-on-change-target="submitter"]').invoke('remove')
      form().then(([element]) => {
        const token = element.querySelector('input[name="authenticity_token"]')
        expect(token, 'the form carries a token').not.to.equal(null)
        element.ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier(element, 'submit-on-change').submitNow()
        expect(token.disabled, 'the token once the submit is out').to.equal(false)
      })

      cy.wait('@anyNoop').its('request').then(request => {
        const query = new URL(request.url).searchParams
        expect(request.method).to.equal('GET')
        expect(query.get('form_record[select]')).to.equal('1')
        expect(query.has('authenticity_token'), 'the token in the URL').to.equal(false)
      })
    })
  }

  it('still sends Enter through action/method after a morph refresh', () => {
    form().invoke('attr', 'data-before-refresh', '')
    cy.document().then(doc => doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">'))
    cy.window().then(win => win.Turbo.session.refresh(win.document.baseURI))
    form().should('not.have.attr', 'data-before-refresh')

    cy.get('#form_record_text').type('note{enter}')

    cy.wait('@noop').its('response.statusCode').should('eq', 200)
  })
})

// #1602. Turbo copies each control's current value into the snapshot of the page it leaves, and
// on a filter that value is the one that just took the reader away. Back has to show what the
// server rendered for the URL it returns to. The snapshot is what is under test, so Back must
// not fetch the page: a fresh render would pass with or without the fix.
describe('SubmitOnChangeController on Back', () => {
  const spyOnLoads = path => cy.intercept({ method: 'GET', url: new RegExp(`/bali/submit_on_change/${path}(\\?|$)`) }).as('load')
  const noRequestOnBack = () => {
    cy.wait(300)
    cy.get('@load.all').should('have.length', 0)
  }

  it('shows the option the server rendered, not the one that left the page', () => {
    cy.visit('/bali/submit_on_change/refresh')
    cy.get('#form_record_select').select('Comedy')
    cy.location('search').should('include', 'form_record%5Bselect%5D=2')
    spyOnLoads('refresh')

    cy.go('back')

    cy.location('search').should('eq', '')
    cy.get('#form_record_select').should('have.value', '1')
    // The snapshot's submitter is adopted, not joined by a second one.
    form().find('input[type="submit"]').should('have.length', 1)
    noRequestOnBack()
  })

  it('puts SlimSelect and a debounced text field back as well', () => {
    cy.visit(PREVIEW)
    cy.get('.ss-main').should('exist')
    cy.get('#form_record_text').type('noir')
    cy.location('search').should('include', 'form_record%5Btext%5D=noir')
    cy.get('.ss-main').click()
    cy.get('.ss-content .ss-list .ss-option').contains('Comedy').click()
    cy.location('search').should('include', 'form_record%5Bselect%5D=2')
    spyOnLoads('default')

    cy.go('back')
    cy.location('search').should('not.include', 'form_record%5Bselect%5D=2')
    cy.get('#form_record_select').should('have.value', '1')
    cy.get('.ss-main').should('contain.text', 'Drama')
    cy.get('#form_record_text').should('have.value', 'noir')

    cy.go('back')
    cy.location('search').should('eq', '')
    cy.get('#form_record_text').should('have.value', '')
    noRequestOnBack()
  })

  // flatpickr makes its field `type="hidden"`, which `reset()` leaves alone, and the next
  // flatpickr mounts from that field (#1764).
  it('puts a datepicker back as well', () => {
    const date = '#form_record_date'
    const mounted = () => cy.get(date).should(($input) => {
      expect($input[0]._flatpickr, 'flatpickr mounted').to.be.an('object')
    })

    cy.visit(`${PREVIEW}?form_record%5Bdate%5D=2026-03-10`)
    mounted().then(($input) => $input[0]._flatpickr.setDate('2026-05-20', true))
    cy.get('[data-testid="query"]').should('contain.text', 'form_record%5Bdate%5D=2026-05-20')
    spyOnLoads('default')

    cy.go('back')
    cy.location('search').should('eq', '?form_record%5Bdate%5D=2026-03-10')
    mounted().should('have.value', '2026-03-10')
    cy.get(`${date} + input`).should('have.value', '10/03/2026')
    noRequestOnBack()
  })

  // On a form still on screen, flatpickr's altInput kept showing the date picked.
  it('shows the rendered date again when a form on screen is reset', () => {
    cy.visit(`${PREVIEW}?form_record%5Bdate%5D=2026-03-10`)
    cy.get('#form_record_date').should(($input) => {
      expect($input[0]._flatpickr, 'flatpickr mounted').to.be.an('object')
    }).then(($input) => $input[0]._flatpickr.setDate('2026-05-20', false))
    cy.get('#form_record_date + input').should('have.value', '20/05/2026')

    form().then(([element]) => element.reset())

    cy.get('#form_record_date').should('have.value', '2026-03-10')
    cy.get('#form_record_date + input').should('have.value', '10/03/2026')
  })

  // The form is not rendered with the frame it fills, so its defaults are those of the first
  // render: reset when the page is left, Back to `?select=2` showed Drama over Comedy's results.
  it('leaves alone a form that fills a frame', () => {
    cy.visit('/bali/submit_on_change/frame')
    // The frame promotes its visit only once it has loaded, and that visit cancels one started
    // before it: its `turbo:load` is the signal to leave.
    cy.window().then(win => {
      win.__loads = 0
      win.document.addEventListener('turbo:load', () => { win.__loads += 1 })
    })
    cy.get('#form_record_select').select('Comedy')
    cy.get('[data-testid="query"]').should('contain.text', 'form_record%5Bselect%5D=2')
    cy.window().its('__loads').should('be.greaterThan', 0)

    leaveAndComeBack()

    cy.get('[data-testid="query"]').should('contain.text', 'form_record%5Bselect%5D=2')
    cy.get('#form_record_select').should('have.value', '2')
  })

  // A permanent field is moved into the next page, never rendered again: its default is the
  // first load's, and a reset as the page left emptied the search being typed.
  it('leaves alone a form with a permanent field', () => {
    cy.visit('/bali/submit_on_change/permanent')
    cy.get('#form_record_text').type('ana')

    cy.get('[data-testid="query"]').should('contain.text', 'form_record%5Btext%5D=ana')
    cy.get('#form_record_text').should('have.value', 'ana')
  })

  // What Turbo does on a history entry with no visit behind it (an anchor): it caches the page
  // and leaves it on screen.
  it('leaves the form alone when no visit replaces the page', () => {
    cy.visit('/bali/submit_on_change/refresh')
    cy.get('#form_record_text').type('draft')

    cy.document().then(doc => doc.dispatchEvent(new CustomEvent('turbo:before-cache', { bubbles: true })))

    cy.get('#form_record_text').should('have.value', 'draft')
  })
})

// The submitter that carries `action`/`method` used to be appended once, on connect. A morph
// refresh takes out what the server did not render, and the next change threw NotFoundError
// from `requestSubmit` and sent nothing.
describe('SubmitOnChangeController after a morph refresh', () => {
  it('still submits through action/method', () => {
    cy.intercept('GET', '**/bali/submit_on_change/refresh?*').as('refresh')
    cy.visit('/bali/submit_on_change/refresh')

    cy.get('form[data-controller="submit-on-change"]').invoke('attr', 'data-before-refresh', '')
    cy.document().then(doc => doc.head.insertAdjacentHTML('beforeend', '<meta name="turbo-refresh-method" content="morph">'))
    cy.window().then(win => win.Turbo.session.refresh(win.document.baseURI))
    cy.get('form[data-controller="submit-on-change"]').should('not.have.attr', 'data-before-refresh')

    cy.get('#form_record_select').select('Comedy')

    cy.wait('@refresh').its('request.url').should('include', 'form_record%5Bselect%5D=2')
  })

  // A stream that replaces what is inside the form takes the submitter too, and fires no morph
  // event to put it back before the next change.
  it('still submits after a Turbo Stream replaces the form\'s fields', () => {
    cy.intercept('GET', '**/bali/submit_on_change/refresh?*').as('refresh')
    cy.visit('/bali/submit_on_change/refresh')

    form().then(([element]) => {
      const server = element.cloneNode(true)
      server.querySelector('input[type="submit"]')?.remove()
      server.querySelector('#form_record_select').setAttribute('data-streamed', '')
      element.id = 'streamed_form'

      element.ownerDocument.defaultView.Turbo.renderStreamMessage(`
        <turbo-stream action="update" target="streamed_form"><template>${server.innerHTML}</template></turbo-stream>`)
    })
    cy.get('#form_record_select[data-streamed]').should('exist')
    form().find('input[type="submit"]').should('have.length', 0)

    cy.get('#form_record_select').select('Comedy')

    cy.wait('@refresh').its('request.url').should('include', 'form_record%5Bselect%5D=2')
  })
})
