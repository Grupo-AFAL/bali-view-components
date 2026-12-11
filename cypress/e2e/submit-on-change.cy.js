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

    cy.document().then(doc => doc.body.setAttribute('data-cache-probe', ''))
    cy.window().then(win => win.Turbo.visit(new URL('../submit_on_change/default', win.location.href).href))
    cy.get('body').should('not.have.attr', 'data-cache-probe')
    cy.go('back')
    cy.get('body').should('have.attr', 'data-cache-probe')

    cy.get('#form_record_select').should('have.value', '2')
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

  // A frame navigation promoted to a visit fires `turbo:before-cache` too, and leaves the page
  // where it is: a reset there would put the select back under the results it just asked for.
  it('leaves the form alone when only a frame navigated', () => {
    cy.visit('/bali/submit_on_change/frame')
    cy.window().then(win => {
      win.__beforeCache = 0
      win.document.addEventListener('turbo:before-cache', () => { win.__beforeCache += 1 })
    })

    cy.get('#form_record_select').select('Comedy')

    cy.get('[data-testid="query"]').should('contain.text', 'form_record%5Bselect%5D=2')
    cy.location('search').should('include', 'form_record%5Bselect%5D=2')
    cy.window().its('__beforeCache').should('be.greaterThan', 0)
    cy.get('#form_record_select').should('have.value', '2')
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
})
