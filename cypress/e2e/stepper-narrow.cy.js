// daisyUI's horizontal step keeps a 4rem minimum, so a label wider than its share of the strip
// spilled out of its column and the strip's `overflow: auto hidden` cut it (#1657). The block at
// the end of bali/utilities.css lets that column widen, and redraws the line so it still joins
// the circles once the columns differ.
describe('Stepper in a narrow strip', () => {
  beforeEach(() => {
    cy.visit('/bali/stepper/narrow')
  })

  it('keeps every label inside its own column', () => {
    cy.get('#narrow-stepper li.step').should(($steps) => {
      const outside = [...$steps].filter((step) => {
        // The text, not the box: `scrollWidth` rounds away a cut under a pixel.
        const range = step.ownerDocument.createRange()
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

  // daisyUI's line is as wide as its own column and ends at its own circle, so with columns of
  // different widths it stopped short of the previous circle or ran past it. Each step now
  // draws its line from one edge of its column to the other (half on either side of its
  // circle), so neighbouring lines meet at the shared edge.
  it('draws each line from edge to edge of its own column', () => {
    cy.get('#narrow-stepper li.step').should(($steps) => {
      const widths = [...$steps].map(step => Math.round(step.getBoundingClientRect().width))
      expect(new Set(widths).size, 'columns of different widths').to.be.greaterThan(1)

      const off = [...$steps].flatMap((step, index) => {
        const box = step.getBoundingClientRect()
        const own = getComputedStyle(step)
        const line = getComputedStyle(step, '::before')
        const width = parseFloat(line.width)
        const [marginLeft, marginRight] = [parseFloat(line.marginLeft), parseFloat(line.marginRight)]
        // A grid item centred in the step's content box (daisyUI's `place-items: center`).
        const areaLeft = box.left + parseFloat(own.paddingLeft)
        const areaWidth = box.width - parseFloat(own.paddingLeft) - parseFloat(own.paddingRight)
        const left = areaLeft + (areaWidth - width - marginLeft - marginRight) / 2 + marginLeft
        const right = left + width
        return Math.abs(left - box.left) > 0.5 || Math.abs(right - box.right) > 0.5
          ? [`${index}: ${left.toFixed(1)}–${right.toFixed(1)} in ${box.left.toFixed(1)}–${box.right.toFixed(1)}`]
          : []
      })

      expect(off, 'lines that do not span their column').to.deep.eq([])
    })
  })

  // Each step paints the right half of the line to the next circle, so its `--step-next-bg`
  // has to be the colour daisyUI gives that connector on the next step's ::before
  // (`.step-primary + .step-primary`); the `:has()` list in bali/utilities.css mirrors it.
  it("paints the right half of each line in the next step's connector colour", () => {
    cy.get('#narrow-stepper li.step').should(($steps) => {
      const steps = [...$steps]
      const css = (element, name, pseudo) => getComputedStyle(element, pseudo).getPropertyValue(name).trim()
      const mismatched = steps.slice(0, -1).flatMap((step, index) => {
        const half = css(step, '--step-next-bg')
        const connector = css(steps[index + 1], '--step-bg', '::before')
        return half === connector ? [] : [`${index}: ${half} vs ${connector}`]
      })

      expect(steps.filter(step => step.classList.contains('step-primary')), 'coloured steps').to.have.length(3)
      expect(mismatched, 'right halves in another colour than their connector').to.deep.eq([])
      expect(css(steps[0], '--step-line-start', '::before'), 'before the first circle').to.eq('transparent')
      expect(css(steps.at(-1), '--step-next-bg'), 'after the last circle').to.eq('transparent')
    })
  })

  // daisyUI's vertical line is a .5rem bar from circle to circle; these rules sit above its
  // sublayers, so on a strip that also carries `md:steps-vertical` they would paint it as a
  // two-tone gradient.
  it('leaves the line of a strip that turns vertical to daisyUI', () => {
    cy.viewport(1000, 800)
    cy.get('#narrow-stepper-turns-vertical ul.steps').should('have.class', 'steps-horizontal')
    cy.get('#narrow-stepper-turns-vertical li.step').should(($steps) => {
      expect(getComputedStyle($steps[0]).gridTemplateColumns, 'turned vertical').to.match(/^40px /)
      const lines = [...$steps].slice(1).map(step => getComputedStyle(step, '::before'))

      expect(lines.map(line => line.backgroundImage), 'gradients').to.deep.eq(['none', 'none'])
      expect(lines.map(line => line.width), 'line widths').to.deep.eq(['8px', '8px'])
    })
  })

  // The rule is zero-specificity in `@layer utilities`, so a host's `min-w-*` on the step,
  // written after it in the same layer with a class's specificity, keeps winning.
  it("leaves a step's own min-w-* in charge", () => {
    cy.get('#narrow-stepper-floor li.step').each(($step) => {
      expect(getComputedStyle($step[0]).minWidth).to.eq('64px')
    })
  })

  // Without daisyUI's 4rem a stepper that is not full width sizes every column to its widest
  // label, so «Step 1»…«Step 4» touched: the padding is what keeps them apart now.
  it('keeps short labels apart in a stepper that is not full width', () => {
    cy.visit('/bali/stepper/colors')
    cy.get('ul.steps').each(($strip) => {
      const texts = [...$strip[0].children].map((step) => {
        const range = step.ownerDocument.createRange()
        range.selectNodeContents(step)
        return range.getBoundingClientRect()
      })
      const gaps = texts.slice(1).map((text, index) => text.left - texts[index].right)

      expect(Math.min(...gaps), 'space between neighbouring labels').to.be.at.least(4)
    })
  })
})
