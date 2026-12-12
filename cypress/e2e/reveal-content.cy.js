const display = el => getComputedStyle(el).display

describe('Reveal content', () => {
  // `select-none` on the root reached everything it reveals: an open FAQ answer could not be
  // selected or copied (#1692).
  it('can be selected once revealed', () => {
    cy.visit('/bali/reveal/default?opened=true')

    cy.get('.reveal-content p').first().should(($p) => {
      expect(getComputedStyle($p[0]).userSelect).to.equal('auto')
    })
  })

  // The group variants that showed the content and turned the chevron reached every reveal
  // nested inside an open one.
  it('keeps a reveal nested in an open one shut until it is opened itself', () => {
    cy.visit('/bali/reveal/default?opened=true')
    cy.get('.reveal-component').then(($outer) => {
      const inner = $outer[0].cloneNode(true)
      inner.id = 'nested-reveal'
      inner.classList.remove('is-revealed')
      $outer[0].querySelector('.reveal-content').append(inner)
    })

    cy.get('#nested-reveal > .reveal-content').should($content => expect(display($content[0])).to.equal('none'))
    cy.get('#nested-reveal > .reveal-trigger > .trigger-icon').should(($icon) => {
      expect(getComputedStyle($icon[0]).rotate).to.equal('270deg')
    })
    cy.get('.reveal-component:not(#nested-reveal) > .reveal-trigger > .trigger-icon').first().should(($icon) => {
      expect(getComputedStyle($icon[0]).rotate).to.equal('0deg')
    })
  })
})

// #1672. On the `open_from` preview the host writes `lg:contents` on the reveal and on its
// content box, without `!`, to put the fields in the form's grid.
describe('Reveal open_from', () => {
  context('from the breakpoint', () => {
    beforeEach(() => cy.viewport(1280, 800))

    ;[false, true].forEach((opened) => {
      it(`hides the trigger and lets the host's lg:contents win, ${opened ? 'open' : 'shut'}`, () => {
        cy.visit(`/bali/reveal/open_from?opened=${opened}`)

        cy.get('#more-filters > .reveal-trigger').should($t => expect(display($t[0])).to.equal('none'))
        cy.get('#more-filters-content').should($c => expect(display($c[0])).to.equal('contents'))
      })
    })

    it('shows the content shut, with no display class from the host', () => {
      cy.visit('/bali/reveal/open_from')
      cy.get('#more-filters-content').then($c => $c[0].classList.remove('lg:contents'))

      cy.get('#more-filters-content').should($c => expect(display($c[0])).to.equal('block'))
    })
  })

  context('below the breakpoint', () => {
    beforeEach(() => cy.viewport(390, 800))

    it('folds under its trigger and opens on a tap', () => {
      cy.visit('/bali/reveal/open_from')
      cy.get('#more-filters-content').should($c => expect(display($c[0])).to.equal('none'))

      cy.get('#more-filters > .reveal-trigger').should('be.visible').click()

      cy.get('#more-filters-content').should($c => expect(display($c[0])).to.equal('block'))
    })
  })
})
