import { holdChunk } from '../support/chunks'
import { drag, hover, press, release, tap, unhover } from '../support/tap'

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }
}

// Through the browser's keyboard path: a button's click from Enter carries `detail` 0 as a
// real one does, and Tab moves the focus, which a synthetic keydown never does.
const pressKey = (name, { shift = false } = {}) => {
  const send = params => Cypress.automation('remote:debugger:protocol', { command: 'Input.dispatchKeyEvent', params })
  const key = { ...KEYS[name], modifiers: shift ? 8 : 0 }
  const text = name === 'Enter' ? { text: '\r' } : {}

  return send({ type: 'keyDown', ...text, ...key }).then(() => send({ type: 'keyUp', ...key }))
}

// The press moves the focus as the browser's own does, which `.click()` only imitates.
const click = $el => press($el).then(() => release($el))

// #1041 — HoverCard had no E2E spec. Everything it shows is built at runtime:
// tippy is imported on connect, the card is portaled out of the component into
// <body>, and with `hover_url` the content arrives over the network — behind a
// `contentLoaded` flag that has to keep the second hover from asking again.
describe('HoverCard', () => {
  const trigger = () => cy.get('[data-hovercard-target="trigger"]')
  const card = () => cy.get('body > [data-tippy-root]')
  // tippy arrives in a chunk after the page is interactive. A synthetic `mouseenter` sent
  // before it does reaches no listener, and a focus is caught up by `triggeredBeforeMount`
  // instead of the listener these tests are about.
  const mounted = () => trigger().should($t => expect($t[0]._tippy, 'tippy mounted').to.exist)

  describe('with template content', () => {
    beforeEach(() => {
      cy.visit('/bali/hover_card/default')
      mounted()
    })

    it('shows the template content on hover and hides it on leave', () => {
      card().should('not.exist')

      trigger().trigger('mouseenter')

      card().should('be.visible')
      card().should('contain.text', 'This is the hovercard content')

      trigger().trigger('mouseleave')

      card().should('not.exist')
    })

    it('marks the component active only while the card is up', () => {
      // The class is what a host styles the trigger with; it is not decoration.
      cy.get('.hover-card-component').should('not.have.class', 'is-active')

      trigger().trigger('mouseenter')
      cy.get('.hover-card-component').should('have.class', 'is-active')

      trigger().trigger('mouseleave')
      cy.get('.hover-card-component').should('not.have.class', 'is-active')
    })

    it('announces itself through bali:hovercard events', () => {
      cy.window().then((win) => {
        const seen = []
        win.document.addEventListener('bali:hovercard:show', () => seen.push('show'))
        win.document.addEventListener('bali:hovercard:hide', () => seen.push('hide'))
        cy.wrap(seen).as('events')
      })

      trigger().trigger('mouseenter')
      card().should('be.visible')
      trigger().trigger('mouseleave')
      card().should('not.exist')

      cy.get('@events').should('deep.equal', ['show', 'hide'])
    })

    it('opens on focus, so the keyboard reaches it too', () => {
      trigger().find('button').focus()

      card().should('be.visible')
    })

    // WCAG 1.4.13: content that hover or focus brings up can be dismissed without moving
    // either.
    it('closes on Escape and leaves the focus on its trigger', () => {
      trigger().find('button').focus()
      card().should('be.visible')

      cy.then(() => pressKey('Escape'))

      card().should('not.exist')
      cy.focused().should('contain.text', 'Hover me!')
    })

    it('closes on Escape under the pointer, with the focus elsewhere', () => {
      trigger().trigger('mouseenter')
      card().should('be.visible')
      cy.focused().should('not.exist')

      cy.then(() => pressKey('Escape'))

      card().should('not.exist')
      cy.focused().should('not.exist')
    })

    // tippy wrote `aria-expanded` on the slot's `<div>`, which has no role, and wrapped the card
    // in `role="tooltip"`; a card that only hover opens is no disclosure.
    it('leaves aria-expanded off and gives the card no tooltip role', () => {
      trigger().find('button').focus()
      card().should('be.visible')

      trigger().should('not.have.attr', 'aria-expanded')
      trigger().find('button').should('not.have.attr', 'aria-expanded')
      card().find('.tippy-box').should('have.attr', 'role', 'presentation')
    })
  })

  describe('with remote content', () => {
    beforeEach(() => {
      cy.intercept('GET', '/show-content-in-hovercard', {
        statusCode: 200,
        body: '<p>Loaded from the server</p>'
      }).as('content')
      cy.visit('/bali/hover_card/with_hover_url')
      mounted()
    })

    it('shows a spinner first and replaces it with the response', () => {
      trigger().trigger('mouseenter')

      card().find('.loading-spinner').should('exist')

      cy.wait('@content')

      card().should('contain.text', 'Loaded from the server')
      card().find('.loading-spinner').should('not.exist')
      // content_padding: true wraps the response, which is what gives the card
      // its inner spacing.
      card().find('.hover-card-content').should('exist')
    })

    it('fetches once, however many times it is opened', () => {
      trigger().trigger('mouseenter')
      cy.wait('@content')
      trigger().trigger('mouseleave')
      card().should('not.exist')

      trigger().trigger('mouseenter')
      card().should('contain.text', 'Loaded from the server')

      cy.get('@content.all').should('have.length', 1)
    })
  })

  describe('with a link as the trigger', () => {
    const link = () => trigger().find('a')
    const destination = '/lookbook/preview/bali/hover_card/default'

    // Read on `document`: after the trigger's own listener, and before Turbo's on
    // `window`, which prevents every click it follows.
    const recordClicks = () => cy.document().then(doc => {
      const prevented = []
      doc.addEventListener('click', e => prevented.push(e.defaultPrevented))
      cy.wrap(prevented).as('prevented')
    })

    const pressEnter = () => pressKey('Enter')

    beforeEach(() => {
      cy.viewport(390, 844)
      cy.visit('/bali/hover_card/link_trigger')
      mounted()
    })

    it('opens the card on the first tap and follows the link on the second', () => {
      recordClicks()

      link().then(tap)
      card().should('be.visible')
      cy.get('@prevented').should('deep.equal', [true])

      link().then(tap)
      cy.location('pathname').should('eq', destination)
    })

    it('lets a tap reach a link inside the card', () => {
      link().then(tap)
      card().find('a').should('be.visible').then(tap)

      cy.location('pathname').should('eq', '/lookbook/preview/bali/hover_card/with_hover_url')
    })

    it('a tap, then Enter, follows the link', () => {
      link().then(tap)
      card().should('be.visible')
      cy.focused().should('match', 'a')

      cy.then(pressEnter)
      cy.location('pathname').should('eq', destination)
    })

    // A drag sets the mark of a touch press and fires no click to use it.
    it('a drag, then Enter, follows the link', () => {
      link().then($a => drag($a, 150))
      link().focus()
      card().should('be.visible')

      cy.then(pressEnter)
      cy.location('pathname').should('eq', destination)
    })

    it('follows the link on the first click with a mouse', () => {
      link().trigger('mouseenter')
      card().should('be.visible')

      link().click()
      cy.location('pathname').should('eq', destination)
    })

    it('follows a mouse click that comes after a drag started on the link', () => {
      link().then($a => drag($a, 150))
      link().trigger('mouseenter')
      card().should('be.visible')

      link().click()
      cy.location('pathname').should('eq', destination)
    })
  })

  // Moved while `connect()` awaits tippy, the component is disconnected and connected again, and
  // both connects resume: each built a card on the trigger, two per hover.
  describe('moved while tippy loads', () => {
    beforeEach(() => {
      cy.visit('/bali/hover_card/default')
      trigger().should(($trigger) => expect($trigger[0]._tippy, 'tippy built').to.be.an('object'))
    })

    it('shows one card per hover', () => {
      cy.get('[data-controller~="hovercard"]').then(($component) => {
        const component = $component[0]
        const controller = component.ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier(component, 'hovercard')
        const connect = controller.connect.bind(controller)
        const move = () => component.parentNode.insertBefore(component, component.nextSibling)

        return new Cypress.Promise((resolve) => {
          controller.connect = () => {
            delete controller.connect
            const connecting = connect()
            move()
            connecting.then(resolve)
            return connecting
          }
          move()
        })
      })

      trigger().trigger('mouseenter')

      card().should('be.visible')
      card().should('have.length', 1)
    })
  })

  describe('opened by click', () => {
    beforeEach(() => {
      cy.visit('/bali/hover_card/default?open_on_click=true')
      mounted()
    })

    it('ignores hover and waits for the click', () => {
      trigger().trigger('mouseenter')
      // Twice tippy's 100ms show duration: were hover still wired, the card
      // would already be up, and asserting its absence would prove nothing.
      cy.wait(200)
      card().should('not.exist')

      trigger().click()

      card().should('be.visible')
    })
  })

  // tippy closes a click-opened card only on a `mousedown` or `touchstart` outside, and the card
  // hangs at the end of <body>: from the keyboard, Escape did nothing, a second card stacked
  // on the first (#1664), and Tab never reached the controls inside (#1662).
  describe('opened by click, from the keyboard', () => {
    // Monday's card holds a link; Tuesday's holds only text.
    const triggerButton = day => cy.contains('[data-hovercard-target="trigger"] button', `${day} review`)
    const visibleCards = () => cy.get('.tippy-box[data-state="visible"]')
    const openFromKeyboard = (day) => {
      triggerButton(day).focus()
      cy.then(() => pressKey('Enter'))
      visibleCards().should('have.length', 1).and('contain.text', day)
    }

    beforeEach(() => {
      cy.visit('/bali/hover_card/opened_by_click')
      trigger().should($t => $t.each((_, t) => expect(t._tippy, 'tippy mounted').to.exist))
    })

    it('moves the focus into the card it opens', () => {
      openFromKeyboard('Monday')

      cy.focused().should('contain.text', 'Open Monday')
    })

    it('Tab past the card carries on after its trigger and closes it', () => {
      openFromKeyboard('Monday')
      cy.focused().should('contain.text', 'Open Monday')

      cy.then(() => pressKey('Tab'))

      cy.focused().should('contain.text', 'Tuesday review')
      visibleCards().should('not.exist')
    })

    it('Shift+Tab before the card goes back to its trigger and closes it', () => {
      openFromKeyboard('Monday')
      cy.focused().should('contain.text', 'Open Monday')

      cy.then(() => pressKey('Tab', { shift: true }))

      cy.focused().should('contain.text', 'Monday review')
      visibleCards().should('not.exist')
    })

    it('Escape closes the card and hands the focus back to its trigger', () => {
      openFromKeyboard('Monday')
      cy.focused().should('contain.text', 'Open Monday')

      cy.then(() => pressKey('Escape'))

      visibleCards().should('not.exist')
      cy.focused().should('contain.text', 'Monday review')
    })

    it('leaves the focus on the trigger of a card with nothing to focus, where Escape closes it', () => {
      openFromKeyboard('Tuesday')
      cy.focused().should('contain.text', 'Tuesday review')

      cy.then(() => pressKey('Escape'))

      visibleCards().should('not.exist')
    })

    it('closes a card once Tab leaves its trigger', () => {
      openFromKeyboard('Tuesday')

      cy.then(() => pressKey('Tab'))

      cy.focused().should('contain.text', 'Next link on the page')
      visibleCards().should('not.exist')
    })

    it('opening another card leaves only that one up', () => {
      openFromKeyboard('Tuesday')
      cy.then(() => pressKey('Tab', { shift: true }))
      cy.focused().should('contain.text', 'Monday review')

      cy.then(() => pressKey('Enter'))

      cy.focused().should('contain.text', 'Open Monday')
      visibleCards().should('have.length', 1).and('contain.text', 'Monday')
    })

    it('says on the button, not on the slot, whether its card is open', () => {
      triggerButton('Monday').should('have.attr', 'aria-expanded', 'false')

      openFromKeyboard('Monday')
      triggerButton('Monday').should('have.attr', 'aria-expanded', 'true')
      trigger().first().should('not.have.attr', 'aria-expanded')

      cy.then(() => pressKey('Escape'))
      triggerButton('Monday').should('have.attr', 'aria-expanded', 'false')
    })

    it('leaves the focus on the trigger when a pointer opens the card', () => {
      triggerButton('Monday').then(click)

      visibleCards().should('have.length', 1)
      cy.focused().should('contain.text', 'Monday review')
    })

    // The press focuses tippy's box, which has `tabindex="-1"`.
    it('stays up under a press on its own text', () => {
      triggerButton('Monday').then(click)
      visibleCards().find('p').then(click)

      cy.focused().should('have.class', 'tippy-box')
      visibleCards().should('have.length', 1)
    })

    it('Shift+Tab after a press on its text goes back to its trigger and closes it', () => {
      triggerButton('Monday').then(click)
      visibleCards().find('p').then(click)
      cy.focused().should('have.class', 'tippy-box')

      cy.then(() => pressKey('Tab', { shift: true }))

      cy.focused().should('contain.text', 'Monday review')
      visibleCards().should('not.exist')
    })

    // utils/focusable.js counted neither a `summary` nor a `contenteditable`: a card that opened
    // with one first left the focus on its trigger, and Tab past one last went on from the end
    // of <body>. A control the browser skips — disabled, or `tabindex="-1"` — is no first stop.
    it('walks a card whose controls are a summary and an editable region', () => {
      triggerButton('Monday').parents('[data-hovercard-target="trigger"]').then(($t) => {
        $t[0]._tippy.setContent(
          '<fieldset disabled><button>Off</button></fieldset><a href="#" tabindex="-1">Skipped</a>' +
          '<details><summary>Monday notes</summary><p>Agenda</p></details><div contenteditable="true">Draft</div>'
        )
      })
      openFromKeyboard('Monday')
      cy.focused().should('have.prop', 'localName', 'summary')

      cy.then(() => pressKey('Tab'))
      cy.focused().should('have.attr', 'contenteditable', 'true')

      cy.then(() => pressKey('Tab'))
      cy.focused().should('contain.text', 'Tuesday review')
      visibleCards().should('not.exist')
    })

    // What a switch to another window does to the focused element: `focusout` with no
    // `relatedTarget`.
    it('stays up when the focus goes nowhere', () => {
      openFromKeyboard('Monday')
      cy.focused().should('contain.text', 'Open Monday').blur()

      visibleCards().should('have.length', 1)
    })
  })

  // Next to its trigger, the card sits in the tab order already. Closed with tippy's fade, its
  // box stays `visibility: visible` for the fade's 100ms, and Tab walked back into it.
  describe('opened by click, appended to the parent', () => {
    beforeEach(() => {
      cy.visit('/bali/hover_card/opened_by_click?append_to=parent')
      trigger().should($t => $t.each((_, t) => expect(t._tippy, 'tippy mounted').to.exist))
    })

    it('Tab past the card carries on after its trigger', () => {
      cy.contains('[data-hovercard-target="trigger"] button', 'Monday review').focus()
      cy.then(() => pressKey('Enter'))
      cy.focused().should('contain.text', 'Open Monday')

      cy.then(() => pressKey('Tab'))

      cy.focused().should('contain.text', 'Tuesday review')
      cy.get('.tippy-box[data-state="visible"]').should('not.exist')
    })
  })

  // `keydown.esc->modal#close` sits on the dialog, an ancestor of the card portaled into it.
  describe('opened by click inside a modal', () => {
    const dialog = '#hover-card-modal'
    const isModal = expected => $dialog => expect($dialog[0].matches(':modal'), ':modal').to.equal(expected)

    beforeEach(() => {
      cy.visit('/bali/hover_card/in_modal')
      trigger().should($t => expect($t[0]._tippy, 'tippy mounted').to.exist)
      cy.window().then((win) => {
        win.document.dispatchEvent(new win.CustomEvent('bali:modal:open', { detail: { id: 'hover-card-modal', options: {} } }))
      })
      cy.get(dialog).should(isModal(true))
    })

    it('closes only the card on the first Escape and the modal on the second', () => {
      cy.get(`${dialog} [data-hovercard-target="trigger"] button`).focus()
      cy.then(() => pressKey('Enter'))
      cy.focused().should('contain.text', 'Open Monday')

      cy.then(() => pressKey('Escape'))

      cy.get('.tippy-box[data-state="visible"]').should('not.exist')
      cy.get(dialog).should(isModal(true))
      cy.focused().should('contain.text', 'Monday review')

      cy.then(() => pressKey('Escape'))

      cy.get(dialog).should(isModal(false))
    })
  })

  describe('opened by hover inside a modal', () => {
    const dialog = '#hover-card-modal'
    const isModal = expected => $dialog => expect($dialog[0].matches(':modal'), ':modal').to.equal(expected)

    beforeEach(() => {
      cy.visit('/bali/hover_card/in_modal?open_on_click=false')
      trigger().should($t => expect($t[0]._tippy, 'tippy mounted').to.exist)
      cy.window().then((win) => {
        win.document.dispatchEvent(new win.CustomEvent('bali:modal:open', { detail: { id: 'hover-card-modal', options: {} } }))
      })
      cy.get(dialog).should(isModal(true))
    })

    it('closes only the card on the first Escape from its trigger and the modal on the second', () => {
      cy.get(`${dialog} [data-hovercard-target="trigger"] button`).focus()
      cy.get('.tippy-box[data-state="visible"]').should('have.length', 1)

      cy.then(() => pressKey('Escape'))

      cy.get('.tippy-box[data-state="visible"]').should('not.exist')
      cy.get(dialog).should(isModal(true))
      cy.focused().should('contain.text', 'Monday review')

      cy.then(() => pressKey('Escape'))

      cy.get(dialog).should(isModal(false))
    })
  })

  // It connects while the modal is closed and its button is not laid out yet.
  it('opened by click inside a modal, says it is collapsed before the first click', () => {
    cy.visit('/bali/hover_card/in_modal?open_on_click=true')
    trigger().should($t => expect($t[0]._tippy, 'tippy mounted').to.exist)
    cy.window().then((win) => {
      win.document.dispatchEvent(new win.CustomEvent('bali:modal:open', { detail: { id: 'hover-card-modal', options: {} } }))
    })

    cy.get('#hover-card-modal [data-hovercard-target="trigger"] button')
      .should('be.visible')
      .and('have.attr', 'aria-expanded', 'false')
  })

  // A refresh morphs `<body>`, whose server copy has no popper and no `aria-expanded` on the button.
  describe('opened by click, through a refresh by morph', () => {
    const opener = '[data-hovercard-target="trigger"] button'
    const refresh = () => cy.window().then((win) => {
      win.__morphs = 0
      win.document.addEventListener('turbo:morph', () => { win.__morphs += 1 })
      win.Turbo.renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>')
    }).its('__morphs').should('eq', 1)

    beforeEach(() => {
      cy.intercept({ method: 'GET', pathname: '/lookbook/preview/bali/hover_card/opened_by_click' }, (req) => {
        req.continue((res) => {
          res.body = res.body.replace('<head>', '<head><meta name="turbo-refresh-method" content="morph">')
        })
      })
      cy.visit('/bali/hover_card/opened_by_click')
      mounted()
    })

    it('keeps the open card, and says so on its button and its element', () => {
      cy.get(opener).first().click()
      card().should('be.visible')

      refresh()

      card().should('be.visible')
      cy.get(opener).first().should('have.attr', 'aria-expanded', 'true')
      cy.get('[data-controller~="hovercard"]').first().should('have.class', 'is-active')
    })

    it('keeps saying the closed card is collapsed', () => {
      refresh()

      cy.get(opener).first().should('have.attr', 'aria-expanded', 'false')
    })
  })

  describe('opened by click, with remote content', () => {
    beforeEach(() => {
      cy.intercept('GET', '/show-content-in-hovercard', {
        statusCode: 200,
        body: '<a href="#loaded">Loaded link</a>',
        delay: 300
      }).as('content')
      cy.visit('/bali/hover_card/with_hover_url?open_on_click=true')
      mounted()
    })

    it('moves the focus into the content once it arrives', () => {
      trigger().find('button').focus()
      cy.then(() => pressKey('Enter'))
      card().find('.loading-spinner').should('exist')

      cy.wait('@content')

      cy.focused().should('have.text', 'Loaded link')
    })
  })

  // Popper's `flip` keeps a side placement on its sides and `preventOverflow` does not push it
  // sideways: with no room on either side a `right-start` card opened off a phone's screen
  // (#1655). The component gives side placements `bottom` and `top` to fall back on.
  describe('with a side placement', () => {
    const open = (width) => {
      cy.viewport(width, 700)
      cy.visit('/bali/hover_card/default?placement=right-start&open_on_click=true')
      mounted()
      trigger().find('button').click()
    }

    it('falls back below when neither side has room, as on a phone', () => {
      open(390)

      card().find('.tippy-box').should('have.attr', 'data-placement', 'bottom').then(($box) => {
        const box = $box[0].getBoundingClientRect()
        expect(box.left, 'left edge').to.be.at.least(0)
        expect(box.right, 'right edge').to.be.at.most(390)
      })
    })

    it('keeps the side it was given where there is room', () => {
      open(1280)

      card().find('.tippy-box').should('have.attr', 'data-placement', 'right-start')
    })

    // A list handed to `flip` replaces Popper's own: without `right-end` at its head, a card low
    // on a wide screen, with room on the right, left its side for `top`.
    it('tries the other alignment on its side before leaving it', () => {
      cy.viewport(1280, 700)
      cy.visit('/bali/hover_card/opened_by_click?placement=right-start')
      trigger().should($t => $t.each((_, t) => expect(t._tippy, 'tippy mounted').to.exist))
      trigger().first().then(($trigger) => {
        const row = $trigger[0].closest('.hover-card-component').parentElement
        row.style.marginTop = `${670 - $trigger[0].getBoundingClientRect().bottom}px`
        row.style.marginLeft = '340px'
      })

      trigger().first().find('button').click()

      cy.get('.tippy-box[data-state="visible"]').should('have.attr', 'data-placement', 'right-end')
    })
  })

  // The `focusin` and `mouseenter` that reach the trigger before tippy listens do not come
  // again until the user leaves it.
  describe('reached while tippy is still on its way', () => {
    afterEach(unhover)

    it('opens for the focus it missed and fetches what it shows', () => {
      cy.intercept('GET', '/show-content-in-hovercard', {
        statusCode: 200,
        body: '<p>Loaded from the server</p>'
      }).as('content')
      const tippy = holdChunk('tippy.esm')
      cy.visit('/bali/hover_card/with_hover_url')
      tippy.requested()

      trigger().find('button').focus()
      trigger().should($t => expect($t[0]._tippy, 'tippy not mounted yet').to.equal(undefined))
      tippy.release()
      mounted()

      card().should('contain.text', 'Loaded from the server')
    })

    it('opens under a pointer already resting on it', () => {
      const tippy = holdChunk('tippy.esm')
      cy.visit('/bali/hover_card/default')
      tippy.requested()

      trigger().then(hover)
      trigger().should($t => expect($t[0]._tippy, 'tippy not mounted yet').to.equal(undefined))
      tippy.release()
      mounted()

      card().should('be.visible')
      card().should('contain.text', 'This is the hovercard content')
      cy.then(unhover)
      card().should('not.exist')
    })
  })
})
