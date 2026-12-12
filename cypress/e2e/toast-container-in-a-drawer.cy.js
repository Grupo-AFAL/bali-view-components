// A stack that shows while a Drawer is open joins the drawer's top layer, and in a
// top corner it covered the drawer's header and close button (#1673). Geometry, so
// only a browser can say whether it clears them.
describe('ToastContainer in an open drawer', () => {
  const PREVIEW = '/bali/toast_container/in_a_drawer'

  const inTheDrawer = () =>
    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].closest('dialog'), 'moved into the drawer').to.not.equal(null)
      expect($stack[0].matches(':popover-open'), ':popover-open').to.equal(true)
    })

  it('starts a top stack under the header, leaving the close button reachable', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.get('.drawer-header').then($header => {
      const header = $header[0].getBoundingClientRect()
      const close = $header[0].querySelector('button').getBoundingClientRect()

      cy.get('#drawer-toasts').should($stack => {
        expect($stack[0].getBoundingClientRect().top, 'stack top').to.be.at.least(header.bottom)

        const hit = $stack[0].ownerDocument.elementFromPoint(
          close.left + close.width / 2,
          close.top + close.height / 2
        )
        expect(hit.closest('.drawer-header button'), 'what is under the close button').to.not.equal(null)
      })
    })
  })

  it('returns to the corner when the drawer closes', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.get('.drawer-header button').click()

    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].closest('dialog'), 'back out of the drawer').to.equal(null)
      expect(getComputedStyle($stack[0]).marginTop).to.equal('0px')
    })
  })

  it('drops the offset when it moves on to a dialog opened over the drawer', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.document().then(doc => {
      const dialog = doc.createElement('dialog')
      dialog.id = 'over-the-drawer'
      dialog.innerHTML = '<p>Discard the changes?</p><button type="button">Discard</button>'
      doc.body.appendChild(dialog)
      dialog.showModal()

      const stack = doc.getElementById('drawer-toasts')
      stack.appendChild(stack.querySelector('.toast-component').cloneNode(true))
    })

    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].parentElement.id, 'moved into the dialog on top').to.equal('over-the-drawer')
      expect(getComputedStyle($stack[0]).marginTop).to.equal('0px')
    })
  })

  it('leaves the bottom stack and a drawer without a header where they were', () => {
    cy.visit(`${PREVIEW}?position=bottom_end`)
    inTheDrawer()
    cy.get('#drawer-toasts').should($stack => {
      expect(getComputedStyle($stack[0]).marginTop).to.equal('0px')
    })

    cy.visit(`${PREVIEW}?position=top_end&title=false`)
    inTheDrawer()
    cy.get('.drawer-header').should('not.exist')
    cy.get('#drawer-toasts').should($stack => {
      expect(getComputedStyle($stack[0]).marginTop).to.equal('0px')
    })
  })
})
