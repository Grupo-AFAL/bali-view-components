describe('DrawerController', () => {
  // `submit` is inherited from ModalController, so this covers both overlays.
  //
  // The waiting state used to be `classList.add('loading')` on the button. In
  // daisyUI 5 `.loading` is not a modifier that adds a spinner — it IS the
  // spinner: `aspect-ratio: 1`, a six-unit width, and `background-color:
  // currentColor` masked by the spinner SVG. On the <button> it collapsed the box
  // (measured 66x40 to 34x40) and painted the button itself as the spinner, with
  // the label still inside showing through the holes in the mask (#839).
  context('submit button waiting state', () => {
    const SUBMIT = '[data-action="drawer#submit"]'

    beforeEach(() => {
      cy.visit('/bali/drawer/turbo_stream_form')
      cy.get('.drawer-open').should('exist')
    })

    it('keeps the button box and puts the spinner inside it', () => {
      // Held pending on purpose: the waiting state is only observable while the
      // request is in flight.
      cy.intercept('POST', '/fake/submit*', {
        delay: 8000,
        headers: { 'Content-Type': 'text/vnd.turbo-stream.html' },
        body: '<turbo-stream action="append" target="stream-target"><template><p>ok</p></template></turbo-stream>'
      }).as('submit')

      let width
      cy.get(SUBMIT).then($b => { width = $b[0].getBoundingClientRect().width })
      cy.get(SUBMIT).click()

      cy.get(SUBMIT).should('have.attr', 'disabled')
      cy.get(SUBMIT).should('have.attr', 'aria-busy', 'true')
      cy.get(SUBMIT).should('not.have.class', 'loading')
      cy.get(SUBMIT).should($b => {
        // The box the user was looking at does not move. Without pinning, swapping
        // the label for a 20px spinner resizes the actions row at exactly the
        // moment the user is waiting on it. And the button paints itself, not the
        // spinner: `mask-image` is what `.loading` on the <button> turned on.
        expect($b[0].getBoundingClientRect().width).to.be.closeTo(width, 1)
        expect(getComputedStyle($b[0]).maskImage).to.equal('none')
      })

      // The spinner is a child, and it takes the label's place.
      cy.get(`${SUBMIT} .loading.loading-spinner`).should('be.visible')
      cy.get(SUBMIT).should($b => expect($b[0].textContent.trim()).to.equal(''))
    })

    it('leaves the button alone when the form does not validate', () => {
      cy.get('#name').invoke('attr', 'required', 'required')

      let width
      cy.get(SUBMIT).then($b => { width = $b[0].getBoundingClientRect().width })
      cy.get(SUBMIT).click()

      // `reportValidity()` runs before the waiting state goes on: the user fixing the
      // field is left a button ready for the next try.
      cy.get(SUBMIT).should('not.have.attr', 'disabled')
      cy.get(SUBMIT).should('not.have.attr', 'aria-busy')
      cy.get(SUBMIT).should('contain.text', 'Save')
      cy.get(`${SUBMIT} .loading`).should('not.exist')
      cy.get(SUBMIT).should($b => {
        expect($b[0].getBoundingClientRect().width).to.be.closeTo(width, 1)
        expect($b[0].style.minWidth).to.equal('')
      })
    })
  })

  // `submit` calls `event.preventDefault()` before validating, so the browser is not going
  // to report anything on its own: if the controller does not ask for it, nobody does. Until
  // #894 it asked by walking `input` by hand, so a required `<textarea>` or a `<select>`
  // blocked the submit silently — no request, no message, no bubble and no focus anywhere.
  // The native bubble cannot be read from the DOM; focus can, and it is where
  // `reportValidity()` leaves the first invalid control.
  context('required fields that are not <input>', () => {
    const SUBMIT = '[data-action="drawer#submit"]'
    const focusedId = () => cy.window().then(win => win.document.activeElement.id)

    beforeEach(() => {
      cy.visit('/bali/drawer/required_fields')
      cy.get('.drawer-open').should('exist')
      cy.intercept('POST', '/fake/submit*', { body: 'ok' }).as('submit')
    })

    it('stops at the first invalid control and sends nothing', () => {
      cy.get(SUBMIT).click()

      focusedId().should('equal', 'required-name')
      cy.get('@submit.all').should('have.length', 0)
    })

    it('reports a required <textarea>', () => {
      cy.get('#required-name').type('Something')
      cy.get(SUBMIT).click()

      focusedId().should('equal', 'required-description')
      cy.get('@submit.all').should('have.length', 0)
    })

    it('reports a required <select>', () => {
      cy.get('#required-name').type('Something')
      cy.get('#required-description').type('A description')
      cy.get(SUBMIT).click()

      focusedId().should('equal', 'required-urgency')
      cy.get('@submit.all').should('have.length', 0)
    })

    it('lets the submit through once every control is filled', () => {
      cy.get('#required-name').type('Something')
      cy.get('#required-description').type('A description')
      cy.get('#required-urgency').select('high')
      cy.get(SUBMIT).click()

      cy.wait('@submit')
    })

    // #1603 — the two ways HTML has to send a form unvalidated, so that the server's errors are
    // the ones shown. A page form honours both; the overlay validated regardless.
    it('sends a form with novalidate as it is, empty required controls included', () => {
      cy.get('.drawer-open form').invoke('attr', 'novalidate', '')
      cy.get(SUBMIT).click()

      cy.wait('@submit')
    })

    it('sends as it is from a button with formnovalidate', () => {
      cy.get(SUBMIT).invoke('attr', 'formnovalidate', '')
      cy.get(SUBMIT).click()

      cy.wait('@submit')
    })
  })

  // Read off the request the overlay sends, not the DOM: the body it builds and the
  // `Accept` it asks with are all the server gets to see.
  context('what the submit sends', () => {
    const STREAM = 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml'
    const HTML = 'text/html, application/xhtml+xml'
    const APPROVE = 'button[value="approve"]'

    const fields = request => {
      const body = typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)
      return [...body.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map(([, name, value]) => `${name}=${value}`)
    }

    beforeEach(() => {
      cy.intercept('POST', '/fake/submit*', { statusCode: 422, body: '<p>Not saved</p>' }).as('submit')
      cy.visit('/bali/drawer/submitter_form')
      cy.get('.drawer-open form').should('exist')
      cy.get('#comment').type('Looks right')
    })

    it('sends the name and value of the button pressed', () => {
      cy.get(APPROVE).click()

      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['comment=Looks right', 'decision=approve'])
        expect(fields(request)).not.to.include.members(['decision=reject'])
      })
    })

    it('sends the other value from the other button', () => {
      cy.get('button[value="reject"]').click()

      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['decision=reject'])
        expect(fields(request)).not.to.include.members(['decision=approve'])
      })
    })

    it('sends the commit of an <input type="submit">', () => {
      cy.get('input[type="submit"][name="commit"]').click()

      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['comment=Looks right', 'commit=Save Draft'])
        expect(fields(request).some(field => field.startsWith('decision='))).to.equal(false)
      })
    })

    // FormData throws when handed a button that does not submit, and Stimulus catches the
    // error into `console.error`: what shows is that no request leaves.
    it('sends the form without a submitter from a type="button", what Bali::Button renders', () => {
      cy.get(APPROVE).invoke('attr', 'type', 'button')
      cy.get(APPROVE).click()

      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['comment=Looks right'])
        expect(fields(request).some(field => field.startsWith('decision='))).to.equal(false)
      })
    })

    it('sends the form a button outside it names with form="…"', () => {
      cy.get('.drawer-open form').then($form => {
        const form = $form[0]
        form.id = 'decision-form'
        const button = form.querySelector('button[value="approve"]')
        button.setAttribute('form', form.id)
        form.after(button)
      })
      cy.get(APPROVE).click()

      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['comment=Looks right', 'decision=approve'])
      })
    })

    it('shows the wait in the value of an <input type="submit">, which holds no spinner', () => {
      // Held past the assertions' 4 s, so the input is still there to be asked about.
      cy.intercept('POST', '/fake/submit*', { delay: 5000, statusCode: 422, body: '<p>Not saved</p>' }).as('heldSubmit')
      cy.get('input[type="submit"][name="commit"]').click()

      cy.get('input[type="submit"][name="commit"]')
        .should('have.value', '…').and('have.attr', 'aria-busy', 'true').and('have.attr', 'disabled')
      cy.wait('@heldSubmit').its('request').then(request => {
        expect(fields(request)).to.include.members(['commit=Save Draft'])
      })
    })

    it('shows its data-turbo-submits-with instead, when the <input type="submit"> has one', () => {
      cy.intercept('POST', '/fake/submit*', { delay: 5000, statusCode: 422, body: '<p>Not saved</p>' }).as('heldSubmit')
      cy.get('input[type="submit"][name="commit"]').invoke('attr', 'data-turbo-submits-with', 'Saving…')
      cy.get('input[type="submit"][name="commit"]').click()

      cy.get('input[type="submit"][name="commit"]').should('have.value', 'Saving…')
      cy.wait('@heldSubmit')
    })

    it('takes the button carrying the action, not the element under the pointer', () => {
      // Held past the assertions' 4 s, so the button is still there to be asked about.
      cy.intercept('POST', '/fake/submit*', { delay: 5000, statusCode: 422, body: '<p>Not saved</p>' }).as('heldSubmit')
      cy.get(APPROVE).invoke('html', '<span id="approve-label">Approve</span>')
      cy.get('#approve-label').click()

      cy.get(APPROVE).should('have.attr', 'aria-busy', 'true').and('have.attr', 'disabled')
      cy.get(`${APPROVE} > .loading.loading-spinner`).should('exist')
      cy.wait('@heldSubmit').its('request').then(request => {
        expect(fields(request)).to.include.members(['decision=approve'])
      })
    })

    // A host that runs its own step first and calls `submit` from a callback, once the
    // click is dispatched and `currentTarget` is back to null (enjoykitchen's payment form).
    it('still sends when a host calls submit after the click is over', () => {
      let outcome

      cy.get(APPROVE).then($button => {
        const button = $button[0]
        const win = button.ownerDocument.defaultView
        const drawer = win.Stimulus.getControllerForElementAndIdentifier(
          button.closest('[data-controller~="drawer"]'), 'drawer'
        )

        // Capture, so it runs ahead of the button's own `drawer#submit` and stands in for it.
        button.addEventListener('click', event => {
          event.preventDefault()
          event.stopImmediatePropagation()
          win.setTimeout(() => {
            try {
              drawer.submit(event)
              outcome = 'returned'
            } catch (error) {
              outcome = error
            }
          })
        }, { capture: true, once: true })
      })
      cy.get(APPROVE).click()

      cy.wrap(null).should(() => expect(outcome, 'what submit did').to.equal('returned'))
      cy.wait('@submit').its('request').then(request => {
        expect(fields(request)).to.include.members(['decision=approve'])
      })
    })

    // Bali's switch is opt-in, so "false" and no attribute at all read the same; the
    // nearest value wins: the button's over the form's, the form's over a container's.
    const turboCases = [
      { button: null, form: null, accept: HTML },
      { button: null, form: 'true', accept: STREAM },
      { button: null, form: 'false', accept: HTML },
      { button: 'true', form: null, accept: STREAM },
      { button: 'false', form: 'true', accept: HTML },
      { button: 'true', form: 'false', accept: STREAM },
      { container: 'true', button: null, form: null, accept: STREAM },
      { container: 'true', button: null, form: 'false', accept: HTML }
    ]

    // #1687 — the form's own token is minted for its action and method, so a submitter that
    // changes the method (`name="_method"`) was refused with a 422 unless this went too.
    for (const turbo of ['true', 'false']) {
      it(`sends the page's CSRF token in X-CSRF-Token, as Turbo does, with data-turbo ${turbo}`, () => {
        cy.get(APPROVE).invoke('attr', 'data-turbo', turbo)
        cy.get('meta[name="csrf-token"]').invoke('attr', 'content').then(token => {
          expect(token, 'the page carries a token').to.match(/\S/)
          cy.get(APPROVE).click()

          cy.wait('@submit').its('request.headers').should('have.property', 'x-csrf-token', token)
        })
      })
    }

    turboCases.forEach(({ container, button, form, accept }) => {
      const asks = accept === STREAM ? 'Turbo Streams' : 'HTML only'
      const around = container ? ` inside a container with ${container}` : ''

      it(`asks for ${asks} with data-turbo ${button ?? 'absent'} on the button and ${form ?? 'absent'} on the form${around}`, () => {
        if (container) cy.get('.drawer-open form').parent().invoke('attr', 'data-turbo', container)
        if (form) cy.get('.drawer-open form').invoke('attr', 'data-turbo', form)
        if (button) cy.get(APPROVE).invoke('attr', 'data-turbo', button)
        cy.get(APPROVE).click()

        cy.wait('@submit').its('request.headers.accept').should('equal', accept)
      })
    })

    // `submit` read only the form, so a button that sends it somewhere else went to its action.
    it("sends to the pressed button's formaction", () => {
      cy.intercept('POST', '/fake/elsewhere*', { statusCode: 422, body: '<p>Not saved</p>' }).as('elsewhere')
      cy.get(APPROVE).invoke('attr', 'formaction', '/fake/elsewhere')
      cy.get(APPROVE).click()

      cy.wait('@elsewhere').its('request').then(request => {
        expect(fields(request)).to.include.members(['comment=Looks right', 'decision=approve'])
      })
      cy.get('@submit.all').should('have.length', 0)
    })

    it('sends a button with formmethod="get" as a GET, its fields in the query and the token left out', () => {
      cy.intercept('GET', '/fake/elsewhere*', { statusCode: 422, body: '<p>Not saved</p>' }).as('elsewhere')
      cy.get(APPROVE).invoke('attr', 'formaction', '/fake/elsewhere?step=2')
      cy.get(APPROVE).invoke('attr', 'formmethod', 'get')
      cy.get('.drawer-open form input[name="authenticity_token"]').should('exist')
      cy.get(APPROVE).click()

      cy.wait('@elsewhere').its('request').then(request => {
        const query = new URL(request.url).searchParams
        expect(query.get('comment')).to.equal('Looks right')
        expect(query.get('decision')).to.equal('approve')
        expect(query.get('layout')).to.equal('false')
        expect(query.has('authenticity_token'), 'the token in the URL').to.equal(false)
        expect(query.has('step'), "the action's own query").to.equal(false)
      })
      cy.get('@submit.all').should('have.length', 0)
    })

    it('asks a GET for HTML only, data-turbo="true" included, as Turbo does', () => {
      cy.intercept('GET', '/fake/elsewhere*', { body: '<p id="get-answer">Results</p>' }).as('elsewhere')
      cy.get(APPROVE).invoke('attr', 'data-turbo', 'true')
      cy.get(APPROVE).invoke('attr', 'formaction', '/fake/elsewhere')
      cy.get(APPROVE).invoke('attr', 'formmethod', 'get')
      cy.get(APPROVE).click()

      cy.wait('@elsewhere').its('request.headers.accept').should('equal', HTML)
    })

    it('shows what a GET answers in the panel, without saying the form saved', () => {
      cy.intercept('GET', '/fake/elsewhere*', { body: '<p id="get-answer">Results</p>' }).as('elsewhere')
      cy.document().then(doc => {
        doc.successes = 0
        doc.addEventListener('bali:modal:success', () => { doc.successes += 1 })
      })
      cy.get(APPROVE).invoke('attr', 'formaction', '/fake/elsewhere')
      cy.get(APPROVE).invoke('attr', 'formmethod', 'get')
      cy.get(APPROVE).click()

      cy.wait('@elsewhere')
      cy.get('.drawer-open #get-answer').should('exist')
      cy.document().its('successes').should('equal', 0)
    })
  })

  context('turbo_stream form submit', () => {
    beforeEach(() => {
      cy.visit('/bali/drawer/turbo_stream_form')
    })

    it('applies the turbo stream response and closes the drawer', () => {
      cy.intercept('POST', '/fake/submit*', {
        headers: { 'Content-Type': 'text/vnd.turbo-stream.html' },
        body: `
          <turbo-stream action="append" target="stream-target">
            <template><p id="stream-result">It worked</p></template>
          </turbo-stream>
        `
      }).as('submit')

      cy.get('.drawer-open').should('exist')
      cy.get('[data-action="drawer#submit"]').click()
      cy.wait('@submit')

      // The stream is applied to the page...
      cy.get('#stream-result').should('have.text', 'It worked')
      // ...not injected as inert markup inside the drawer
      cy.get('turbo-stream').should('not.exist')
      // ...and the drawer closes
      cy.get('.drawer-open').should('not.exist')
    })

    it('keeps HTML error responses inside the drawer (unchanged behavior)', () => {
      cy.intercept('POST', '/fake/submit*', {
        statusCode: 422,
        headers: { 'Content-Type': 'text/html' },
        body: '<form action="/fake/submit" data-turbo="true"><p id="form-error">Name is required</p></form>'
      }).as('submit')

      cy.get('[data-action="drawer#submit"]').click()
      cy.wait('@submit')

      // Error form re-renders inside the drawer, which stays open
      cy.get('.drawer-open').should('exist')
      cy.get('.drawer-open #form-error').should('have.text', 'Name is required')
    })

    // The error branch used to route through `openModal`, which resets the dirty
    // flag. So a failed submit disarmed the confirm-on-close at the exact moment
    // the form held the most unsaved input.
    it('still guards the unsaved form after a failed submit', () => {
      cy.intercept('POST', '/fake/submit*', {
        statusCode: 422,
        headers: { 'Content-Type': 'text/html' },
        body: '<form action="/fake/submit" data-turbo="true"><p id="form-error">Name is required</p></form>'
      }).as('submit')

      cy.get('#name').type('Something worth keeping')
      cy.get('[data-action="drawer#submit"]').click()
      cy.wait('@submit')
      cy.get('#form-error').should('exist')

      // The re-rendered error body has nothing focusable, so focus falls back to
      // the panel — which is what keeps Escape reaching the drawer at all.
      cy.focused().type('{esc}', { force: true })

      cy.get('dialog[data-bali-confirm]').should('be.visible')
      cy.get('.drawer-open').should('exist')
    })
  })

  context('confirm on close (unsaved changes)', () => {
    beforeEach(() => {
      cy.visit('/bali/drawer/dirty_form')
      cy.get('.drawer-open').should('exist')
    })

    it('prompts before discarding an edited form on Escape; cancel keeps the values', () => {
      cy.get('#form_record_text').type('Hello')

      // Escape originates inside the drawer so it reaches the drawer#close action
      cy.get('#form_record_text').type('{esc}')

      // Confirmation dialog appears and the drawer stays open
      cy.get('dialog[data-bali-confirm]').should('be.visible')
      cy.get('.drawer-open').should('exist')

      // Cancelling keeps the drawer open with the typed value intact
      cy.get('#bali-confirm-cancel-btn').click()
      cy.get('.drawer-open').should('exist')
      cy.get('#form_record_text').should('have.value', 'Hello')

      // Escape again + accept closes the drawer
      cy.get('#form_record_text').type('{esc}')
      cy.get('#bali-confirm-accept-btn').click()
      cy.get('dialog[data-bali-confirm]').should('not.be.visible')
      cy.get('.drawer-open').should('not.exist')
    })

    it('closes without prompting when the form is untouched', () => {
      cy.get('#form_record_text').type('{esc}')

      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('not.exist')
    })
  })

  context('flatpickr calendar inside the drawer', () => {
    beforeEach(() => {
      cy.visit('/bali/drawer/dirty_form')
      cy.get('.drawer-open').should('exist')
    })

    it('first Escape closes the calendar, second Escape closes the (clean) drawer', () => {
      // flatpickr renders its calendar on document.body, outside the drawer DOM.
      // Its alt input is readonly, so Escape needs `force` to dispatch the keydown.
      cy.get('.flatpickr input').filter(':visible').first().click()
      cy.get('.flatpickr-calendar.open').should('exist')

      // First Escape: flatpickr consumes it and closes the calendar; drawer stays
      cy.get('.flatpickr input').filter(':visible').first().type('{esc}', { force: true })
      cy.get('.flatpickr-calendar.open').should('not.exist')
      cy.get('.drawer-open').should('exist')

      // Second Escape: form is still clean, so the drawer closes without a prompt
      cy.get('.flatpickr input').filter(':visible').first().type('{esc}', { force: true })
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('not.exist')
    })

    // #1013 — the calendar enters the top layer INSIDE the dialog (enterTopLayer),
    // as a sibling of the wrapper: to the overlay detection its clicks were "a
    // click outside" and, with a dirty form, paging the month asked whether you
    // wanted to close the drawer. The days never surfaced it, only because
    // selecting closes the calendar before the click finishes its path.
    it('paging the calendar month does not ask to close the dirty drawer', () => {
      cy.get('#form_record_text').type('Hello')

      cy.get('.flatpickr input').filter(':visible').first().click()
      cy.get('.flatpickr-calendar.open').should('exist')

      cy.get('.flatpickr-calendar.open .flatpickr-next-month').click()
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.flatpickr-calendar.open').should('exist')
      cy.get('.drawer-open').should('exist')

      cy.get('.flatpickr-calendar.open .flatpickr-prev-month').click()
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('exist')
    })

    // #1013, the other half: SlimSelect's .ss-content enters the dialog through the
    // same enterTopLayer (it ends up [popover]) and its clicks — the search field,
    // picking an option that re-renders the content — counted as a click outside
    // just like the calendar.
    it('searching and picking in the slim select does not ask to close the dirty drawer', () => {
      cy.get('#form_record_text').type('Hello')

      cy.get('.drawer-open .ss-main').first().click()
      cy.get('.ss-content .ss-search input').should('be.visible').click().type('Com')
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('exist')

      // Picking re-renders the content: the target can reach the click already
      // detached, and composedPath still counts it as inside.
      cy.get('.ss-content .ss-list .ss-option').contains('Comedy').click()
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('exist')
    })

    // #1013, third half: dismissing the system file picker fires a `cancel` event
    // that DOES bubble from the input (unlike the dialog's own cancel, which does
    // not), and the drawer's cancel listener took it as a platform close request.
    // Cypress cannot touch the native picker, so the test dispatches the same event
    // the browser dispatches.
    it('cancelling the file picker does not ask to close the dirty drawer', () => {
      cy.get('#form_record_text').type('Hello')

      cy.get('.drawer-open input[type="file"]').then(([input]) => {
        input.dispatchEvent(new Event('cancel', { bubbles: true }))
      })
      cy.get('dialog[data-bali-confirm]').should('not.exist')
      cy.get('.drawer-open').should('exist')
    })

    // The control case for the fix: the real close gesture must not get run over —
    // the actual overlay still asks about a dirty form.
    it('clicking the real overlay still asks for confirmation on a dirty form', () => {
      cy.get('#form_record_text').type('Hello')

      cy.get('[data-drawer-target="background"]').click({ force: true })
      cy.get('dialog[data-bali-confirm]').should('be.visible')
      cy.get('.drawer-open').should('exist')
    })
  })

  // #1610 — flatpickr opens its calendar on focus, where the field is at that moment: in a drawer
  // still sliding in, past the edge of the window.
  context('a date as the first field', () => {
    const PANEL = '#due-date-drawer [data-drawer-target="wrapper"]'

    beforeEach(() => {
      cy.viewport(1280, 800)
      cy.visit('/bali/drawer/date_first_field')
      // flatpickr arrives in a chunk after `load`: until it is there, a calendar that does not
      // open proves nothing.
      cy.get('#due-date-drawer input.flatpickr-input').should($input => expect($input[0]._flatpickr).to.exist)
    })

    it('gives the first focus to the panel, and Tab opens the calendar inside the window', () => {
      cy.contains('button', 'Set due date').click()
      // The class and the focus land in the same task, so the calendar had its chance by now.
      cy.get('#due-date-drawer').should('have.class', 'drawer-open')

      cy.get('.flatpickr-calendar.open').should('not.exist')
      cy.focused().should('match', PANEL)

      // The slide-in over, as a person reaching for the field would find it.
      cy.get(PANEL).should($panel => expect($panel[0].getAnimations()).to.have.length(0))
      cy.press(Cypress.Keyboard.Keys.TAB)
      cy.get('.flatpickr-calendar.open').should($calendar => {
        expect($calendar[0].getBoundingClientRect().right).to.be.at.most(1280)
      })
    })

    // `Filters` puts the controller on the input itself, so once mounted the field the reader
    // types into is flatpickr's altInput, beside the original and outside the controller.
    it('also gives the panel the focus when the date field carries the controller itself', () => {
      cy.get('#due-date-drawer [data-drawer-target="content"]').then($content => {
        $content[0].innerHTML = '<input type="text" name="on" data-controller="datepicker" class="input">' +
                                '<input type="text" name="note" class="input">'
      })
      cy.get('#due-date-drawer input[name="on"]').should($input => expect($input[0]._flatpickr).to.exist)

      cy.contains('button', 'Set due date').click()
      cy.get('#due-date-drawer').should('have.class', 'drawer-open')

      cy.get('.flatpickr-calendar.open').should('not.exist')
      cy.focused().should('match', PANEL)
    })

    // The content a 422 brings is a field before its controller mounts: what opened the calendar
    // there was the datepicker finding the focus already on it.
    it('leaves the calendar closed when a rejected submit puts the form back', () => {
      cy.intercept('POST', '/fake/submit*', {
        statusCode: 422,
        body: '<form action="/fake/submit" method="post">' +
              '<div data-controller="datepicker"><input type="text" name="date" value="2026-12-01"></div>' +
              '<p id="date-error">must be today or later</p>' +
              '<button type="button" data-action="drawer#submit">Save</button></form>'
      }).as('submit')
      cy.contains('button', 'Set due date').click()
      cy.get('#due-date-drawer [data-action*="drawer#submit"]').click()
      cy.wait('@submit')

      cy.get('#date-error').should('exist')
      cy.get('#due-date-drawer input[name="date"]').should($input => expect($input[0]._flatpickr).to.exist)
      cy.get('.flatpickr-calendar.open').should('not.exist')
      cy.focused().should('match', PANEL)
    })
  })
})
