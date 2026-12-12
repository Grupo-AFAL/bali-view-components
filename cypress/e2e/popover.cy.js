import { inRunner } from '../support/tap'

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }
}

const cdp = (command, params) => Cypress.automation('remote:debugger:protocol', { command, params })

// Through the browser's keyboard path, as in hover-card.cy.js: Enter on a button clicks it with
// `detail` 0, and Tab moves the focus, which a synthetic keydown never does.
const pressKey = (name, { shift = false } = {}) => {
  const key = { ...KEYS[name], modifiers: shift ? 8 : 0 }
  const text = name === 'Enter' ? { text: '\r' } : {}

  return cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...text, ...key })
    .then(() => cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...key }))
}

// A real press, drag and release: the browser selects the text and moves the place Tab starts
// from, which `setBaseAndExtent` does not.
const mouse = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...inRunner(x, y) })
const dragAcross = ($el, from, to) => {
  const r = $el[0].getBoundingClientRect()
  const y = r.top + 8

  return mouse('mousePressed', r.left + from, y)
    .then(() => mouse('mouseMoved', r.left + to, y))
    .then(() => mouse('mouseReleased', r.left + to, y))
}
const pressOn = $el => {
  const r = $el[0].getBoundingClientRect()
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]

  return mouse('mousePressed', x, y).then(() => mouse('mouseReleased', x, y))
}

const mounted = id => cy.get(`#${id}`).should($el => expect($el[0]._tippy, 'tippy mounted').to.exist)

// #1616, #1688
describe('Popover', () => {
  const panel = () => cy.get('.popover-panel')

  describe('one panel for many triggers', () => {
    const chip = n => cy.get('[aria-controls="condition-picker"]').eq(n)

    beforeEach(() => {
      cy.visit('/bali/popover/default')
      mounted('condition-picker')
      cy.document().then(doc => {
        const seen = []
        doc.addEventListener('bali:popover:opened', e => seen.push(['opened', e.detail.anchor]))
        doc.addEventListener('bali:popover:closed', e => seen.push(['closed', e.detail.anchor, e.detail.reason]))
        cy.wrap(seen).as('events')
      })
    })

    it('opens under whichever trigger is pressed, and moves to the next one without closing', () => {
      panel().should('not.be.visible')

      chip(1).click()
      panel().should('be.visible')
      chip(1).then($chip => panel().should($panel => {
        const chipBox = $chip[0].getBoundingClientRect()
        const box = $panel[0].getBoundingClientRect()
        expect(box.top, 'under the chip').to.be.closeTo(chipBox.bottom + 4, 1)
        expect(box.left, 'aligned with it').to.be.closeTo(chipBox.left, 1)
      }))
      chip(1).should('have.attr', 'aria-expanded', 'true')

      chip(2).click()
      chip(2).then($chip => panel().should($panel => {
        expect($panel[0].getBoundingClientRect().left).to.be.closeTo($chip[0].getBoundingClientRect().left, 1)
      }))
      chip(1).should('have.attr', 'aria-expanded', 'false')
      chip(2).should('have.attr', 'aria-expanded', 'true')
      cy.get('.popover-panel').should('have.length', 1)
      cy.get('@events').then(events => {
        expect(events.map(([type]) => type)).to.deep.equal(['opened', 'opened'])
      })
    })

    it('drops an open queued before Tippy loads when close() comes first', () => {
      cy.get('#condition-picker').then($el => {
        const popover = $el[0].ownerDocument.defaultView.Stimulus.getControllerForElementAndIdentifier($el[0], 'popover')
        // Back to before `setup()` resolved, where `open()` from a host only queues.
        popover.tippy.destroy()
        popover.tippy = null
        popover.open($el[0].ownerDocument.querySelector('[aria-controls="condition-picker"]'))
        popover.close()
        return popover.setup()
      })

      panel().should('not.be.visible')
      cy.get('@events').should('have.length', 0)
    })

    it('says which trigger opened it and why it closed', () => {
      chip(0).click()
      panel().should('be.visible')
      cy.focused().should('have.attr', 'type', 'search')
      cy.then(() => pressKey('Escape'))
      panel().should('not.be.visible')
      chip(0).should('have.focus')

      chip(1).click()
      panel().should('be.visible')
      cy.get('body').click('bottomRight')
      panel().should('not.be.visible')

      chip(3).click()
      chip(3).click()
      panel().should('not.be.visible')

      cy.get('@events').then(events => {
        cy.get('[aria-controls="condition-picker"]').then($chips => {
          expect(events).to.deep.equal([
            ['opened', $chips[0]], ['closed', $chips[0], 'escape'],
            ['opened', $chips[1]], ['closed', $chips[1], 'outside'],
            ['opened', $chips[3]], ['closed', $chips[3], 'trigger']
          ])
        })
      })
    })
  })

  describe('a shared menu inside a scrolling box', () => {
    const rowButton = n => cy.get('[aria-controls="line-people"]').eq(n)

    beforeEach(() => {
      cy.visit('/bali/popover/shared_menu')
      mounted('line-people')
    })

    it('stays in the host tree: a button in the panel reaches the host controller above it', () => {
      rowButton(4).click()
      cy.get('[data-popover-demo-target="line"]').should('have.text', 'Line 5')
      cy.contains('.popover-panel button', 'Luis Pérez').click()

      cy.get('[data-popover-demo-target="result"]').should('have.text', 'Line 5 → Luis Pérez')
      panel().should('not.be.visible')
      rowButton(4).should('have.focus')
    })

    it('is not clipped by the box it is rendered in', () => {
      cy.get('[data-testid="rows"]').scrollTo('bottom')
      rowButton(11).click()

      cy.get('[data-testid="rows"]').then($rows => panel().should($panel => {
        const box = $panel[0].getBoundingClientRect()
        const below = $rows[0].getBoundingClientRect().bottom + 20
        expect(box.bottom, 'the panel hangs below the box').to.be.greaterThan(below)
        const hit = $panel[0].ownerDocument.elementFromPoint(box.left + box.width / 2, below)
        expect(hit.closest('.popover-panel'), 'painted there, not clipped').to.equal($panel[0])
      }))
    })

    it('takes the focus when opened from the keyboard and gives Tab back to the trigger', () => {
      rowButton(2).focus()
      cy.then(() => pressKey('Enter'))
      cy.focused().should('contain.text', 'Ana García López')

      cy.then(() => pressKey('Tab').then(() => pressKey('Tab')).then(() => pressKey('Tab')))
      panel().should('not.be.visible')
      cy.focused().should('have.attr', 'data-line', 'Line 4')

      cy.then(() => pressKey('Tab', { shift: true }).then(() => pressKey('Enter')))
      cy.focused().should('contain.text', 'Ana García López')
      cy.then(() => pressKey('Tab', { shift: true }))
      panel().should('not.be.visible')
      cy.focused().should('have.attr', 'data-line', 'Line 3')
    })
  })

  // A refresh visits with `shouldCacheSnapshot: false`, so `turbo:before-cache` never closes the
  // panel first, and the server's markup is a closed popover.
  describe('through a morph', () => {
    const rowButton = n => cy.get('[aria-controls="line-people"]').eq(n)
    const refresh = () => cy.window().then(win => {
      // Control: an attribute the server's markup does not carry, gone only if the morph ran.
      win.document.body.setAttribute('data-morph-probe', '1')
      win.__morphed = false
      win.addEventListener('turbo:morph', () => { win.__morphed = true }, { once: true })
      win.Turbo.renderStreamMessage('<turbo-stream action="refresh" method="morph"></turbo-stream>')
    }).then(() => {
      cy.window().its('__morphed', { timeout: 15000 }).should('equal', true)
      cy.get('body').should('not.have.attr', 'data-morph-probe')
    })

    it('leaves the open panel, and its trigger, as they were', () => {
      cy.visit('/bali/popover/shared_menu')
      mounted('line-people')
      rowButton(4).click()
      cy.get('[data-popover-demo-target="line"]').should('have.text', 'Line 5')

      refresh()

      panel().should('be.visible')
      cy.get('[data-popover-demo-target="line"]').should('have.text', 'Line 5')
      rowButton(4).should('have.attr', 'aria-expanded', 'true')
      cy.contains('.popover-panel button', 'Luis Pérez').click()
      cy.get('[data-popover-demo-target="result"]').should('have.text', 'Line 5 → Luis Pérez')
      panel().should('not.be.visible')

      refresh()

      rowButton(7).click()
      panel().should('be.visible')
      cy.get('[data-popover-demo-target="line"]').should('have.text', 'Line 8')
    })
  })

  // SlimSelect hangs its list off `<body>` and takes the focus into its search box, and flatpickr
  // hangs its calendar there, as in dropdown-controller.cy.js (#1609).
  describe('with a form', () => {
    const select = 'select[name="form_record[select][]"]'

    it('stays open while its SlimSelect and its datepicker are used', () => {
      const slimMounted = () => cy.get(select).should($s => expect($s[0].slim, 'SlimSelect mounted').to.exist)
      cy.visit('/bali/popover/with_form')
      mounted('filter-form')
      // Opened while the parked SlimSelect is still mounting, the stale instance it destroys
      // takes `slim` and `aria-hidden` off the live one's <select>: slim-select-controller's race.
      slimMounted()
      cy.get('[aria-controls="filter-form"]').click()
      // The panel moves into tippy's positioner on the open, and the widgets in it mount again.
      slimMounted()
      cy.get('#form_record_date').should($i => expect($i[0]._flatpickr, 'flatpickr mounted').to.exist)

      cy.get('.popover-panel .ss-main').click()
      panel().should($panel => {
        expect($panel.is(':visible'), 'the panel open').to.equal(true)
        const focused = $panel[0].ownerDocument.activeElement
        expect(focused.matches('.ss-content .ss-search input'), 'the focus in its search').to.equal(true)
      })
      cy.get('.ss-content.ss-open').contains('.ss-option', 'Comedy').click()
      cy.get(select).should($s => {
        expect([...$s[0].selectedOptions].map(o => o.text)).to.deep.equal(['Comedy'])
      })
      panel().should('be.visible')

      cy.get('#form_record_date + input').click()
      cy.get('.flatpickr-calendar.open .flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)').eq(14).click()
      cy.get('#form_record_date').should('not.have.value', '')
      panel().should('be.visible')
    })
  })

  describe('inside a modal', () => {
    beforeEach(() => {
      cy.visit('/bali/popover/in_modal')
      cy.contains('button', 'Open modal').click()
      cy.get('dialog[open]').should('be.visible')
      mounted('modal-people')
    })

    it('closes when the focus leaves for a control that is not a trigger', () => {
      cy.document().then(doc => {
        const seen = []
        doc.addEventListener('bali:popover:closed', e => seen.push([e.detail.anchor, e.detail.reason]))
        cy.wrap(seen).as('closed')
      })
      cy.get('[aria-controls="modal-people"]').eq(0).as('trigger').click()
      panel().should('be.visible')
      cy.contains('.popover-panel button', 'Ana García López').focus()

      cy.get('dialog[open] [data-action="modal#close"]').first().focus()

      panel().should('not.be.visible')
      cy.get('@trigger').then($trigger => {
        cy.get('@closed').should('deep.equal', [[$trigger[0], 'focusout']])
      })
    })

    it('opens against its trigger, and Escape closes the panel before the modal', () => {
      cy.get('[aria-controls="modal-people"]').eq(1).as('trigger').click()

      // Popper keeps it inside the modal's box, so it may flip above or shift sideways; it stays
      // against the trigger.
      cy.get('@trigger').then($trigger => panel().should($panel => {
        const trigger = $trigger[0].getBoundingClientRect()
        const box = $panel[0].getBoundingClientRect()
        const gap = box.top > trigger.top ? box.top - trigger.bottom : trigger.top - box.bottom
        expect(gap, 'against the trigger').to.be.closeTo(4, 1)
        expect(box.right, 'overlapping it sideways').to.be.greaterThan(trigger.left)
        const hit = $panel[0].ownerDocument.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        expect(hit.closest('.popover-panel'), 'on screen and on top').to.equal($panel[0])
      }))

      cy.then(() => pressKey('Escape'))
      panel().should('not.be.visible')
      cy.get('dialog[open]').should('be.visible')
    })
  })

  describe('anchored to a text selection', () => {
    const line = () => cy.get('[data-text-selection-demo-target="line"]').eq(1)

    beforeEach(() => {
      cy.visit('/bali/popover/text_selection')
      mounted('spelling-action')
      line().then($line => dragAcross($line, 2, 140))
      panel().should('be.visible')
    })

    it('floats under the selected words and follows them when the box scrolls', () => {
      const under = () => cy.window().then(win => panel().should($panel => {
        const range = win.getSelection().getRangeAt(0).getBoundingClientRect()
        const box = $panel[0].getBoundingClientRect()
        expect(box.top, 'under the words').to.be.closeTo(range.bottom + 4, 1)
        expect(box.left, 'where they start').to.be.closeTo(range.left, 1)
      }))

      under()
      cy.get('[data-testid="transcript"]').scrollTo(0, 20)
      under()
    })

    it('keeps the selection, and itself, when the panel is pressed', () => {
      cy.window().then(win => {
        const selected = win.getSelection().toString().trim()
        // The panel's padding, around the button: a press there collapsed the selection.
        panel().then($panel => {
          const r = $panel[0].getBoundingClientRect()
          return mouse('mousePressed', r.left + 2, r.top + 2).then(() => mouse('mouseReleased', r.left + 2, r.top + 2))
        })
        cy.wrap(null).should(() => expect(win.getSelection().toString().trim(), 'selection').to.equal(selected))
        panel().should('be.visible')

        cy.contains('.popover-panel button', 'Spelled as').then(pressOn)
        cy.get('[data-text-selection-demo-target="result"]').should('have.text', `Spelled as: «${selected}»`)
      })
    })

    // The line's own buttons follow the words in the page, as in a transcript.
    it('is the next Tab stop while the selection is there', () => {
      cy.then(() => pressKey('Tab'))
      cy.focused().should('contain.text', 'Spelled as')
      cy.window().then(win => expect(win.getSelection().isCollapsed, 'selection kept').to.equal(false))
    })
  })
})
