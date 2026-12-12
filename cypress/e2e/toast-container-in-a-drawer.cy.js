// A stack that shows while a Drawer is open joins the drawer's top layer, and in a
// top corner it covered the drawer's header and close button (#1673). Geometry, so
// only a browser can say whether it clears them.
describe('ToastContainer in an open drawer', () => {
  const PREVIEW = '/bali/toast_container/in_a_drawer'
  const HEADER = '#toast-drawer > .drawer-panel > .drawer-header'

  const inTheDrawer = () =>
    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].parentElement.id, 'moved into the drawer').to.equal('toast-drawer')
      expect($stack[0].matches(':popover-open'), ':popover-open').to.equal(true)
    })

  const clearsTheHeader = () =>
    cy.get(HEADER).then($header => {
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

  const addToast = doc => {
    const stack = doc.getElementById('drawer-toasts')
    stack.appendChild(stack.querySelector('.toast-component').cloneNode(true))
  }

  // Inside the drawer's content, as a component that ships its own confirm would
  // render it: the dialog inherits everything the drawer declares.
  const openDialogOverTheDrawer = doc => {
    const dialog = doc.createElement('dialog')
    dialog.id = 'over-the-drawer'
    dialog.innerHTML = '<p>Discard the changes?</p><button type="button">Discard</button>'
    doc.querySelector('#toast-drawer .drawer-inner').appendChild(dialog)
    dialog.showModal()
    addToast(doc)
  }

  // The drawer writes its header's height from a ResizeObserver, a frame after it
  // opens: a margin read before then is 0px whatever the CSS says, and a `should`
  // that expects 0px passes on that first read. Two frames: the observer reports
  // after the first frame's animation callbacks.
  const afterTheObserver = () =>
    cy.window().then(win => new Cypress.Promise(resolve => {
      win.requestAnimationFrame(() => win.requestAnimationFrame(resolve))
    }))

  const headerHeightPublished = id =>
    cy.get(`#${id}`).should($dialog => {
      const height = $dialog[0].style.getPropertyValue('--bali-drawer-header-height')
      expect(height, `#${id} --bali-drawer-header-height`).to.match(/^[1-9]\d*px$/)
    })

  const marginTop = expected =>
    cy.get('#drawer-toasts').should($stack => {
      expect(getComputedStyle($stack[0]).marginTop, 'margin-top').to.equal(expected)
    })

  it('starts a top stack under the header, leaving the close button reachable', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()
    clearsTheHeader()
  })

  it('follows the header when its title wraps onto a second line', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.get(HEADER).then($header => {
      const before = $header[0].offsetHeight
      $header[0].querySelector('h2').textContent = 'Subjects carried over from the extraordinary session of the board'
      cy.get(HEADER).should($grown => {
        expect($grown[0].offsetHeight, 'header height').to.be.greaterThan(before)
      })
    })
    clearsTheHeader()
  })

  it('clears the header of a drawer a morph refreshed while it was closed', () => {
    cy.visit(`${PREVIEW}?position=top_end&active=false`)
    cy.get('#toast-drawer').should('not.match', '[open]')

    cy.window().then(win => {
      win.__morphed = false
      win.addEventListener('turbo:morph', () => { win.__morphed = true }, { once: true })
      win.Turbo.renderStreamMessage('<turbo-stream action="refresh" method="morph"></turbo-stream>')
    })
    cy.window().its('__morphed', { timeout: 15000 }).should('equal', true)

    cy.contains('button', 'Show subjects').click()
    cy.get('#toast-drawer').should('match', ':modal')
    // The panel slides in; the close button is measured where it comes to rest.
    cy.get('#toast-drawer > .drawer-panel').should($panel => {
      expect($panel[0].getAnimations(), 'slide-in still running').to.have.length(0)
    })
    cy.document().then(addToast)
    inTheDrawer()
    clearsTheHeader()
  })

  it('returns to the corner when the drawer closes', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.get(`${HEADER} button`).click()

    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].closest('dialog'), 'back out of the drawer').to.equal(null)
    })
    marginTop('0px')
  })

  it('drops the offset in a dialog opened over the drawer, and takes it back when that closes', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.document().then(openDialogOverTheDrawer)
    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].parentElement.id, 'moved into the dialog on top').to.equal('over-the-drawer')
    })
    marginTop('0px')

    cy.document().then(doc => doc.getElementById('over-the-drawer').close())
    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].parentElement.id, 'back in the drawer').to.equal('toast-drawer')
    })
    clearsTheHeader()
  })

  it('clears the header of a drawer the user had scrolled before the toast arrived', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    let stack
    cy.document().then(doc => {
      const panel = doc.querySelector('#toast-drawer > .drawer-panel')
      const filler = doc.createElement('div')
      filler.style.height = '2000px'
      panel.querySelector('.drawer-inner').appendChild(filler)
      panel.scrollTop = 400

      stack = doc.getElementById('drawer-toasts')
      stack.remove()
    })
    cy.get('#toast-drawer > .drawer-panel').should($panel => {
      expect($panel[0].scrollTop, 'panel scrolled').to.equal(400)
    })

    // Appended in a later step, so Stimulus sees the stack arrive and joins it to
    // the drawer while the panel is scrolled.
    cy.document().then(doc => doc.body.appendChild(stack))
    inTheDrawer()

    cy.get('#toast-drawer > .drawer-panel').then($panel => { $panel[0].scrollTop = 0 })
    clearsTheHeader()
  })

  it('leaves the bottom stack and a drawer without a header where they were', () => {
    cy.visit(`${PREVIEW}?position=bottom_end`)
    inTheDrawer()
    headerHeightPublished('toast-drawer')
    marginTop('0px')

    // The closed drawer inside has a header of its own; it is not this drawer's.
    cy.visit(`${PREVIEW}?position=top_end&title=false`)
    inTheDrawer()
    cy.get(HEADER).should('not.exist')
    afterTheObserver()
    marginTop('0px')
  })

  it('takes no offset into a drawer without a header opened inside one with a header', () => {
    cy.visit(`${PREVIEW}?position=top_end`)
    inTheDrawer()

    cy.contains('button', 'Show notes').click()
    cy.get('#subject-notes').should('match', ':modal')
    cy.document().then(addToast)

    cy.get('#drawer-toasts').should($stack => {
      expect($stack[0].parentElement.id, 'moved into the inner drawer').to.equal('subject-notes')
    })
    marginTop('0px')
  })
})
