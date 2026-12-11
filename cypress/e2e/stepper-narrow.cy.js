// daisyUI's horizontal step keeps a 4rem minimum, so a label wider than its share of the strip
// spilled out of its column and the strip's `overflow: auto hidden` cut it (#1657).
// stepper/daisyui-overrides.css lets that column widen instead.
describe('Stepper in a narrow strip', () => {
  beforeEach(() => {
    cy.visit('/bali/stepper/narrow')
  })

  it('keeps every label inside its own column', () => {
    cy.get('#narrow-stepper li.step').should(($steps) => {
      const outside = [...$steps].filter((step) => {
        // The text, not the box: `scrollWidth` rounds away a cut under a pixel.
        const range = document.createRange()
        range.selectNodeContents(step)
        const text = range.getBoundingClientRect()
        const box = step.getBoundingClientRect()
        return text.left < box.left - 0.5 || text.right > box.right + 0.5
      })

      expect(outside.map(step => step.textContent.trim()), 'labels outside their column').to.deep.eq([])
    })
    cy.get('#narrow-stepper ul.steps').should(($strip) => {
      expect($strip[0].scrollWidth, 'the strip overflows').to.be.at.most($strip[0].clientWidth)
    })
  })
})
