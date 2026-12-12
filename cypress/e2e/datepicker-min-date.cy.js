// #1764: flatpickr drops a preloaded date outside `minDate`, so a record saved before today's
// minimum showed an empty field over the hidden one that still submitted the date.
describe('Datepicker with min_date', () => {
  const saved = '#form_record_end_date'
  const mounted = () =>
    cy.get(saved).should(($input) => {
      expect($input[0]._flatpickr, 'flatpickr mounted').to.be.an('object')
    })
  const shown = (iso) => iso.split('-').reverse().join('/')

  it('shows a saved date earlier than the minimum', () => {
    cy.visit('/bali/form/date/min_date')
    mounted()

    cy.get(saved).invoke('val').then((iso) => {
      expect(iso, 'the saved date').to.match(/^\d{4}-\d{2}-\d{2}$/)
      cy.get(`${saved} + input`).should('have.value', shown(iso))
    })
  })

  // flatpickr runs `setDate` on the field's text when focus leaves it, which is what Tab does.
  it('keeps the saved date when focus moves on', () => {
    cy.visit('/bali/form/date/min_date')
    mounted()

    cy.get(saved).invoke('val').then((iso) => {
      cy.get(`${saved} + input`).focus()
      cy.get(saved).should(($input) => expect($input[0]._flatpickr.isOpen, 'calendar open').to.equal(true))
      cy.get('#form_record_date + input').focus()

      cy.get(saved).should('have.value', iso)
      cy.get(`${saved} + input`).should('have.value', shown(iso))
    })
  })

  it('shows the saved date again when its form is reset', () => {
    cy.visit('/bali/form/date/min_date')
    mounted()

    cy.get(saved).invoke('val').then((iso) => {
      cy.get(saved).then(($input) => {
        const flatpickr = $input[0]._flatpickr
        const later = new Date(flatpickr.config.minDate)
        later.setDate(later.getDate() + 3)
        flatpickr.setDate(later, true)
        $input[0].form.reset()
      })

      cy.get(saved).should('have.value', iso)
      cy.get(`${saved} + input`).should('have.value', shown(iso))
    })
  })

  it('still refuses a date typed before the minimum', () => {
    cy.visit('/bali/form/date/min_date')
    mounted()

    cy.get(saved).invoke('val').then((iso) => {
      const [y, m, d] = iso.split('-').map(Number)
      const earlier = new Date(y, m - 1, d - 1)
      const typed = [earlier.getDate(), earlier.getMonth() + 1].map((n) => String(n).padStart(2, '0'))

      cy.get(`${saved} + input`).clear().type(`${typed.join('/')}/${earlier.getFullYear()}`).blur()
      cy.get(saved).should('have.value', '')
    })
  })

  // With the option on, flatpickr keeps a value it cannot parse as well, and throws while it mounts.
  it('still mounts over a value it cannot read, and keeps it', () => {
    // When flatpickr fails to mount, `connect` throws on the next line too: only that error is left
    // to the assertion below. With flatpickr mounted, any error still fails the test.
    cy.on('uncaught:exception', () => Boolean(cy.$$(saved)[0]?._flatpickr))
    cy.intercept('GET', '**/bali/form/date/min_date', (req) => {
      req.continue((res) => {
        res.body = res.body.replace(/value="[\d-]+"(?=[^>]*id="form_record_end_date")/, 'value="not a date"')
      })
    })
    cy.visit('/bali/form/date/min_date')
    mounted()

    cy.get(saved).should('have.value', 'not a date')
    cy.get(`${saved} + input`).should('have.value', '')
  })

  // A phone user agent gets flatpickr's native date input instead of its calendar.
  it("leaves a phone's native field valid over the saved date", () => {
    cy.visit('/bali/form/date/min_date', {
      onBeforeLoad (win) {
        Object.defineProperty(win.navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })
      }
    })
    mounted()

    cy.get(saved).should(($input) => {
      const native = $input[0]._flatpickr.mobileInput
      expect(native?.type, 'the native field').to.equal('date')
      expect(native.value, 'its value').to.equal($input.val())
      expect($input[0].form.checkValidity(), 'the form is valid').to.equal(true)
      expect(native.min, 'the bound the native picker offers').to.equal($input.val())
    })
  })

  it("takes a later pick on a phone's native field", () => {
    cy.visit('/bali/form/date/min_date', {
      onBeforeLoad (win) {
        Object.defineProperty(win.navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile' })
      }
    })
    mounted()

    cy.get(saved).then(($input) => {
      const flatpickr = $input[0]._flatpickr
      const later = new Date(flatpickr.config.minDate)
      later.setDate(later.getDate() + 3)
      const iso = flatpickr.formatDate(later, 'Y-m-d')

      flatpickr.mobileInput.value = iso
      flatpickr.mobileInput.dispatchEvent(new Event('change', { bubbles: true }))

      cy.get(saved).should('have.value', iso)
      cy.get(saved).should(($field) => expect($field[0].form.checkValidity(), 'the form is valid').to.equal(true))
    })
  })
})
