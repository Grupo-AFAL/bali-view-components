// flatpickr marks a calendar built with `inline: true` with `.inline`, never `.open`. Bali's
// controller does not build one, but a host calling flatpickr itself does, and datepicker.css
// left it `display: none` (#1637). The class is added by hand to a calendar flatpickr built.
describe('Datepicker inline calendar', () => {
  it('shows a calendar flatpickr marks inline, in flow', () => {
    cy.visit('/bali/form/date/default')
    cy.get('.flatpickr-calendar').first().then(($calendar) => {
      $calendar[0].classList.add('inline')
    })

    cy.get('.flatpickr-calendar.inline').should(($calendar) => {
      const style = getComputedStyle($calendar[0])
      expect(style.display, 'display').to.equal('block')
      expect(style.visibility, 'visibility').to.equal('visible')
      expect(style.position, 'position').to.equal('relative')
      expect($calendar[0].offsetHeight, 'height').to.be.greaterThan(200)
    })
  })
})
