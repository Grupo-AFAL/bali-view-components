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
    cy.on('uncaught:exception', () => false)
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
    })
  })
})
