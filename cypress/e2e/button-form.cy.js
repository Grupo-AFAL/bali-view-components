// #1646. A Button with `href:` and `method:` submits a form of its own (`button_to`); with
// `in_form: true` its form waits in a <template> and the `detached-form` controller places it
// before the outer form when the button is pressed, as DeleteLink's does (#1473).
const streamReply = req => req.reply({
  headers: { 'Content-Type': 'text/vnd.turbo-stream.html' },
  body: '<turbo-stream action="remove" target="nothing"></turbo-stream>'
})

describe('Button with href', () => {
  it('sends its method and params', () => {
    cy.intercept('POST', '/lookbook/verdict', streamReply).as('verdict')
    cy.visit('/bali/button/submits_a_form')

    cy.get('#verdict-rejected').should('have.attr', 'aria-pressed', 'false').click()

    cy.wait('@verdict').its('request.body').should(body => {
      const params = new URLSearchParams(body)
      expect(params.get('_method')).to.equal('patch')
      expect(params.get('verdict')).to.equal('rejected')
    })
  })

  it('asks the confirm the button carries before it sends', () => {
    cy.intercept('POST', '/lookbook/verdict', streamReply).as('verdict')
    cy.visit('/bali/button/submits_a_form')

    cy.get('#verdict-confirmed').click()
    cy.get('#bali-confirm-accept-btn').should('have.class', 'btn-warning').click()

    cy.wait('@verdict').its('request.body').should(body => {
      expect(new URLSearchParams(body).get('_method')).to.equal('delete')
    })
  })
})

describe('Button with href inside another form', () => {
  beforeEach(() => {
    cy.intercept('POST', '/lookbook/noop').as('outer')
    cy.intercept('POST', '/lookbook/health', streamReply).as('health')
    cy.visit('/bali/button/in_a_form')
  })

  it('leaves the outer form whole', () => {
    cy.get('#record-form').should($form => {
      const controls = [...$form[0].elements].map(el => el.name || el.textContent.trim())
      expect(controls).to.include('notes')
      expect(controls).to.include('Save')
    })
  })

  // The outer form is `data-turbo="false"`: without Turbo on the button the PATCH would go
  // out as a plain submission, and without the confirm.
  it('sends its own PATCH and params after the confirm, not the outer form', () => {
    cy.get('#health-to-auto').click()
    cy.get('#bali-confirm-message').should('have.text', 'Return the health to automatic?')
    cy.get('#bali-confirm-accept-btn').click()

    cy.wait('@health').its('request.body').should(body => {
      const params = new URLSearchParams(body)
      expect(params.get('_method')).to.equal('patch')
      expect(params.get('project[clear]')).to.equal('1')
      expect(params.has('notes')).to.equal(false)
    })
    cy.get('@outer.all').should('have.length', 0)
  })
})
