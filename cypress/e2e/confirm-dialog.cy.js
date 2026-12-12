describe('Confirm dialog', () => {
  beforeEach(() => {
    cy.visit('/bali/confirm_dialog/default')
  })

  it('shows a styled dialog instead of the native confirm', () => {
    cy.contains('button', 'Eliminar registro').click()

    cy.get('dialog.modal[open]').should('be.visible')
    cy.get('#bali-confirm-title').should('have.text', 'Eliminar registro')
    cy.get('#bali-confirm-message').should('contain', 'eliminar este registro')
    cy.get('#bali-confirm-accept-btn')
      .should('have.class', 'btn-error')
      .and('have.text', 'Sí, eliminar')
  })

  it('cancelling closes the dialog without navigating', () => {
    cy.contains('button', 'Eliminar registro').click()
    cy.get('dialog.modal[open]').should('be.visible')

    cy.get('#bali-confirm-cancel-btn').click()
    cy.get('dialog.modal[open]').should('not.exist')
    cy.contains('button', 'Eliminar registro').should('be.visible')
  })

  it('confirming proceeds with the action', () => {
    cy.intercept('GET', '**/lookbook/preview/bali/confirm_dialog/default*').as('go')
    cy.contains('button', 'Publicar cambios').click()

    cy.get('dialog.modal[open]').should('be.visible')
    cy.get('#bali-confirm-accept-btn')
      .should('have.class', 'btn-info')
      .click()

    cy.wait('@go')
    cy.get('dialog.modal[open]').should('not.exist')
  })

  it('dismissing via the backdrop closes without navigating', () => {
    cy.contains('button', 'Eliminar registro').click()
    cy.get('dialog.modal[open]').should('be.visible')

    cy.get('dialog.modal .modal-backdrop button').click({ force: true })
    cy.get('dialog.modal[open]').should('not.exist')
    cy.contains('button', 'Eliminar registro').should('be.visible')
  })

  // #1532 — Turbo submits a link with a method through a <form> it builds, which copies no
  // `data-bali-confirm-*`, and asks for the confirm with no submitter.
  describe('a link with a method', () => {
    it('takes the title, accept label and variant off the link', () => {
      cy.intercept('POST', '**/lookbook/noop').as('noop')
      cy.contains('a[data-turbo-method="post"]', 'Return the role').click()

      cy.get('dialog.modal[open] #bali-confirm-title').should('have.text', 'Return the role')
      cy.get('#bali-confirm-message').should('have.text', 'Return the role to its holder?')
      cy.get('#bali-confirm-accept-btn')
        .should('have.class', 'btn-warning')
        .and('have.text', 'Return it')
        .click()

      cy.wait('@noop')
    })

    // A later confirm with no submitter (Modal's confirm-on-close) asks its own question, so
    // the link's labels stay with the link. The first dialog closes without a click, as
    // Escape closes it, since a click would forget the link on its own.
    it('leaves its labels off a later confirm that asks something else', () => {
      cy.contains('a[data-turbo-method="post"]', 'Return the role').click()
      cy.get('dialog.modal[open] #bali-confirm-title').should('have.text', 'Return the role')
      // The dialog's own `close` listener, added first, is what lets the next confirm open.
      cy.get('dialog.modal[open]').then($dialog => new Cypress.Promise(resolve => {
        $dialog[0].addEventListener('close', resolve, { once: true })
        $dialog[0].close()
      }))

      cy.window().then(win => { win.Turbo.config.forms.confirm('Discard your changes?') })
      cy.get('dialog.modal[open] #bali-confirm-message').should('have.text', 'Discard your changes?')
      cy.get('#bali-confirm-title').should('have.prop', 'hidden', true)
      cy.get('#bali-confirm-accept-btn')
        .should('have.class', 'btn-primary')
        .and('not.have.text', 'Return it')
    })
  })

  // #1409 — the labels of a trigger that sets none, in the language of the page.
  describe('button labels', () => {
    const openIn = (lang, trigger) => {
      cy.document().then(doc => { doc.documentElement.lang = lang })
      cy.contains('button', trigger).click()
    }
    const expectLabels = (accept, cancel) => {
      cy.get('dialog.modal[open] #bali-confirm-accept-btn').should('have.text', accept)
      cy.get('dialog.modal[open] #bali-confirm-cancel-btn').should('have.text', cancel)
    }
    const cancel = () => {
      cy.get('#bali-confirm-cancel-btn').click()
      cy.get('dialog.modal[open]').should('not.exist')
    }

    // The language changes after `registerAll` installed the dialog, as a Turbo visit
    // changes it, so it has to be read when the dialog opens. costa-norte writes
    // `lang="<%= I18n.locale %>"` with `es-MX` as its default.
    it('follow the page language on a bare data-turbo-confirm', () => {
      openIn('es', 'Guardar')
      expectLabels('Aceptar', 'Cancelar')
      cancel()

      openIn('en', 'Guardar')
      expectLabels('OK', 'Cancel')
      cancel()

      openIn('es-MX', 'Guardar')
      expectLabels('Aceptar', 'Cancelar')
    })

    it('keep a label the trigger sets, beside one that follows the page language', () => {
      openIn('es', 'Publicar cambios')
      expectLabels('Publicar', 'Cancelar')
    })

    it('keep the labels given to installConfirmDialog in any language', () => {
      cy.window().then(win => win.installConfirmDialog({ acceptText: 'Proceed', cancelText: 'Go back' }))

      openIn('es', 'Guardar')
      expectLabels('Proceed', 'Go back')
    })
  })

  it('still works after a Turbo navigation (singleton re-attaches to the new body)', () => {
    // Accepting triggers a Turbo Drive GET visit that replaces document.body,
    // detaching the singleton dialog. The next confirm must rebuild it.
    cy.contains('button', 'Guardar').click()
    cy.get('#bali-confirm-accept-btn').click()

    // Page re-rendered after the Turbo visit
    cy.contains('button', 'Eliminar registro').should('be.visible')

    // Confirm again — dialog must still appear (regression guard for the detach bug)
    cy.contains('button', 'Eliminar registro').click()
    cy.get('dialog.modal[open]').should('be.visible')
    cy.get('#bali-confirm-title').should('have.text', 'Eliminar registro')
  })
})

// #1521 — DeleteLink's form carries "Confirm deletion" / "Delete" / danger; the caller's `data:`
// lands on the button, which the dialog reads first.
describe('DeleteLink confirm labels', () => {
  it('takes the title, accept label and variant the caller puts in data:', () => {
    cy.visit('/bali/delete_link/with_custom_confirm?custom_confirm=Remove%20HILLO%20from%20Juan%3F' +
             '&title=Remove%20assignment&accept=Remove&variant=warning')
    cy.contains('form.bali-delete-link-form button', 'Delete').click()

    cy.get('dialog.modal[open] #bali-confirm-title').should('have.text', 'Remove assignment')
    cy.get('#bali-confirm-message').should('have.text', 'Remove HILLO from Juan?')
    cy.get('#bali-confirm-accept-btn')
      .should('have.class', 'btn-warning')
      .and('have.text', 'Remove')
  })
})

describe('Confirm dialog details', () => {
  beforeEach(() => {
    cy.intercept('POST', '**/lookbook/noop').as('noop')
    cy.visit('/bali/confirm_dialog/with_details')
  })

  // #1644 — a question with a list under it, out of a <template> the trigger names.
  it('shows a copy of the template the trigger names under the message', () => {
    cy.contains('button', 'Reopen the minutes').click()

    cy.get('dialog.modal[open] #bali-confirm-message')
      .should('have.text', 'The minutes go back to draft. Reopening does not undo:')
    cy.get('#bali-confirm-details').should('be.visible').find('li').should('have.length', 3)
    cy.get('#bali-confirm-details li').first().should('have.text', 'The email the 12 attendees received stays sent.')
    cy.get('dialog.modal[open] [role="alertdialog"]')
      .should('have.attr', 'aria-describedby', 'bali-confirm-message bali-confirm-details')
    // A copy: the page keeps its template for the next time.
    cy.get('template#reopen-consequences').should($t => expect($t[0].content.querySelectorAll('li')).to.have.length(3))
  })

  it('asks a later question without details with its message alone', () => {
    cy.contains('button', 'Reopen the minutes').click()
    cy.get('#bali-confirm-details li').should('have.length', 3)
    cy.get('#bali-confirm-cancel-btn').click()
    cy.get('dialog.modal[open]').should('not.exist')

    cy.contains('button', 'Archive the meeting').click()
    cy.get('dialog.modal[open] #bali-confirm-message').should('have.text', 'Archive this meeting?')
    cy.get('#bali-confirm-details').should('not.be.visible')
      .and($details => expect($details[0].childNodes).to.have.length(0))
  })
})

// #1623 — the page a refresh brings never carries the dialog: the morph took it away open, and a
// dialog removed open fires no `close`, so its question stayed pending and every later confirm on
// the page answered «no» without asking.
describe('Confirm dialog and the page changing under it', () => {
  const refreshByMorph = () => {
    // Control: an attribute the server markup does not carry. If the morph really ran it takes it
    // away; without this, a morph that never happened would look like one that kept the dialog.
    cy.window().then(win => {
      win.document.body.setAttribute('data-morph-probe', '1')
      win.__morphed = false
      win.addEventListener('turbo:morph', () => { win.__morphed = true }, { once: true })
      win.Turbo.renderStreamMessage('<turbo-stream action="refresh" method="morph"></turbo-stream>')
    })
    cy.window().its('__morphed', { timeout: 15000 }).should('equal', true)
    cy.get('body').should('not.have.attr', 'data-morph-probe')
  }

  beforeEach(() => {
    cy.intercept('POST', '**/lookbook/noop').as('noop')
    cy.visit('/bali/confirm_dialog/with_details')
  })

  // Asked with no form, as Modal's confirm-on-close asks: a question for a page submission holds
  // the refresh until it is answered (#1750, confirm-dialog-refresh.cy.js), so no morph would reach
  // the dialog.
  it('keeps an open dialog through a refresh by morph, and the confirmations after it ask and act', () => {
    cy.window().then(win => { win.Turbo.config.forms.confirm('Archive this meeting?') })
    cy.get('dialog[data-bali-confirm][open]').should('exist')

    refreshByMorph()

    cy.get('dialog[data-bali-confirm]').should($dialog => {
      expect($dialog, 'one dialog').to.have.length(1)
      expect($dialog[0].matches(':modal'), ':modal after the morph').to.equal(true)
    })
    cy.get('#bali-confirm-message').should('have.text', 'Archive this meeting?')
    cy.get('#bali-confirm-cancel-btn').click()
    cy.get('dialog[data-bali-confirm][open]').should('not.exist')

    cy.contains('button', 'Archive the meeting').click()
    cy.get('dialog[data-bali-confirm][open] #bali-confirm-message').should('have.text', 'Archive this meeting?')
    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
  })

  // A visit that replaces the body takes the dialog the same way, and nothing cancels that one.
  it('asks again after the open dialog left the page', () => {
    cy.contains('button', 'Archive the meeting').click()
    cy.get('dialog[data-bali-confirm][open]').then($dialog => $dialog[0].remove())
    cy.get('dialog[data-bali-confirm]').should('not.exist')

    cy.contains('button', 'Reopen the minutes').click()
    cy.get('dialog[data-bali-confirm][open] #bali-confirm-title').should('have.text', 'Reopen the minutes?')
    cy.get('#bali-confirm-accept-btn').click()
    cy.wait('@noop')
  })
})
