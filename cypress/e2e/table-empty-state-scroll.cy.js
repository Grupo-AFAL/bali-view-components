// A table wider than its box scrolls sideways, and an empty state centred on the whole table sat
// off the box at 390px: on screen, a blank card under the headers (#1696). These measure where
// the message is painted against the box, at rest and after scrolling the box to its end.
describe('Table empty state on a table wider than its box', () => {
  const preview = '/bali/table/empty_wider_than_the_screen'

  const expectMessageInsideTheBox = () => {
    cy.get('.table-component').should(($box) => {
      const box = $box[0].getBoundingClientRect()
      const texts = [...$box[0].querySelectorAll('td.empty-table p, td.empty-table a')]
      expect(texts, 'empty state texts').to.have.length.above(0)
      texts.forEach((text) => {
        const rect = text.getBoundingClientRect()
        expect(rect.left, `left of "${text.textContent.trim()}"`).to.be.at.least(box.left)
        expect(rect.right, `right of "${text.textContent.trim()}"`).to.be.at.most(box.right)
      })
    })
  }

  const scrollTheBoxToItsEnd = () => {
    cy.get('.table-component').then(($box) => { $box[0].scrollLeft = $box[0].scrollWidth })
    cy.get('.table-component').should(($box) => expect($box[0].scrollLeft).to.be.above(0))
  }

  context('on a phone', () => {
    beforeEach(() => cy.viewport(390, 844))

    ;['custom=false', 'custom=true'].forEach((variant) => {
      it(`keeps the message inside the box (${variant})`, () => {
        cy.visit(`${preview}?${variant}`)
        // Without the overflow there would be nothing to measure.
        cy.get('.table-component').should(($box) => {
          expect($box[0].scrollWidth).to.be.above($box[0].clientWidth)
        })

        expectMessageInsideTheBox()
        scrollTheBoxToItsEnd()
        expectMessageInsideTheBox()
      })
    })
  })

  // The message's box is capped to the visible width, never set to it: a table that fits must
  // not grow by the cell's padding.
  it('leaves a table that fits without a scrollbar', () => {
    cy.viewport(1440, 900)
    cy.visit(`${preview}?custom=true`)
    cy.get('.table-component').should(($box) => {
      expect($box[0].scrollWidth).to.be.at.most($box[0].clientWidth)
    })
    expectMessageInsideTheBox()
  })
})
