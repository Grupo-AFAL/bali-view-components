// #1041 — Clipboard had no E2E spec. Two things can go wrong and neither is
// visible in the markup: WHAT gets copied (the source is read with `innerText`,
// and the source box truncates with CSS — the user must get the whole string,
// not what fits) and the trigger swap, which replaces the button's innerHTML
// and has to put the original back afterwards.
describe('Clipboard', () => {
  const trigger = () => cy.get('[data-clipboard-target="button"]')

  const visitWithStubbedClipboard = (path) => {
    cy.visit(path, {
      onBeforeLoad (win) {
        // Writing to the real clipboard needs a permission prompt no test can
        // answer, and the question here is what the component hands over.
        cy.stub(win.navigator.clipboard, 'writeText').resolves().as('writeText')
      }
    })
  }

  it('copies the source text', () => {
    visitWithStubbedClipboard('/bali/clipboard/default')

    trigger().click()

    cy.get('@writeText').should(
      'have.been.calledOnceWith',
      'https://example.com/api/v1/token/abc123xyz'
    )
  })

  it('copies the whole string even where the box truncates it', () => {
    visitWithStubbedClipboard('/bali/clipboard/long_text')

    trigger().click()

    cy.get('@writeText').should(
      'have.been.calledOnceWith',
      'https://example.com/very/long/url/path/that/should/be/truncated/when/displayed'
    )
  })

  it('shows the success content and restores the trigger afterwards', () => {
    visitWithStubbedClipboard('/bali/clipboard/default')

    trigger().find('svg').invoke('attr', 'class').should('exist')
    trigger().then(($button) => {
      const original = $button.html()

      // The success mark is in the DOM from the start, hidden; the controller
      // copies its HTML into the button rather than building anything.
      cy.get('[data-clipboard-target="successContent"]').should('not.be.visible')

      cy.clock()
      trigger().click()

      cy.get('[data-clipboard-target="successContent"]').then(($success) => {
        trigger().should('have.html', $success.html())
      })

      // successDurationValue defaults to 2000ms.
      cy.tick(1999)
      cy.get('[data-clipboard-target="successContent"]').then(($success) => {
        trigger().should('have.html', $success.html())
      })

      cy.tick(1)
      trigger().should('have.html', original)
    })
  })

  it('does not restore a stale trigger when clicked twice', () => {
    visitWithStubbedClipboard('/bali/clipboard/default')

    trigger().then(($button) => {
      const original = $button.html()

      cy.clock()
      trigger().click()
      cy.tick(1500)
      // The second copy has to reset the countdown: otherwise the mark from the
      // click the user just made disappears 500ms later.
      trigger().click()
      cy.tick(1500)

      cy.get('[data-clipboard-target="successContent"]').then(($success) => {
        trigger().should('have.html', $success.html())
      })

      cy.tick(500)
      trigger().should('have.html', original)
    })
  })

  // #1647. `value:` is copied as written: the source is read through innerText, which
  // follows the CSS, and the source box's `truncate` puts every line on one.
  describe('value', () => {
    it('copies the value, not the source shown beside it', () => {
      visitWithStubbedClipboard('/bali/clipboard/value_and_source')

      cy.get('#copy-secret [data-clipboard-target="button"]').click()

      cy.get('@writeText').should('have.been.calledOnceWith', 'token-8f3a91c2e7d04b6f')
    })

    it('keeps its line breaks and tabs', () => {
      visitWithStubbedClipboard('/bali/clipboard/value_and_source')

      cy.get('#copy-lines [data-clipboard-target="button"]').click()

      cy.get('@writeText').should('have.been.calledOnceWith', 'Coffee\t2\nTea\t1')
    })

    it('copies with no source at all', () => {
      visitWithStubbedClipboard('/bali/clipboard/with_value')

      cy.get('#copy-text [data-clipboard-target="button"]').click()

      cy.get('@writeText').should('have.been.calledOnceWith', 'Item\tQty\nCoffee\t2\nTea\t1')
    })
  })

  // The trigger is the first child exactly when there is no source: `first:rounded-l-lg` gives
  // it back the corners the group takes away.
  describe('corners', () => {
    const corners = $button => {
      const style = getComputedStyle($button[0])
      return [style.borderTopLeftRadius, style.borderBottomLeftRadius,
        style.borderTopRightRadius, style.borderBottomRightRadius]
    }

    it('draws a trigger with no source with all four corners', () => {
      cy.visit('/bali/clipboard/with_value')

      cy.get('#copy-code [data-clipboard-target="button"]').should($button => {
        const [topLeft, bottomLeft, topRight, bottomRight] = corners($button)
        expect(topRight).to.not.equal('0px')
        expect([topLeft, bottomLeft, bottomRight]).to.deep.equal([topRight, topRight, topRight])
      })
    })

    it('keeps the left corners square beside a source, in either slot order', () => {
      cy.visit('/bali/clipboard/value_and_source')

      cy.get('#copy-secret [data-clipboard-target="button"], #copy-lines [data-clipboard-target="button"]')
        .should('have.length', 2)
        .each($button => {
          const [topLeft, bottomLeft, topRight] = corners($button)
          expect([topLeft, bottomLeft]).to.deep.equal(['0px', '0px'])
          expect(topRight).to.not.equal('0px')
        })
    })
  })
})
