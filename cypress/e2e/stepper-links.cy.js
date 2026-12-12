// A step with `href:` is a link stretched over the whole step (#1639), but the circle (the
// step's ::after) sits above it, and in a vertical stepper the next step's line (its ::before,
// moved up half its height) reaches over this step's circle. stepper/index.css lets both through.
describe('Stepper steps that link', () => {
  const circles = {
    // daisyUI's `.step`: a 2rem circle centred in the first 40px row, or the first 40px column.
    horizontal: box => [box.left + box.width / 2, box.top + 20],
    vertical: box => [box.left + 20, box.top + box.height / 2]
  }

  Object.entries(circles).forEach(([orientation, centre]) => {
    it(`hands a click on each circle to that step's link (${orientation})`, () => {
      cy.viewport(1000, 800)
      cy.visit(`/bali/stepper/with_links?orientation=${orientation}`)

      cy.get(`ul.steps-${orientation} li.step`).should('have.length', 5).then(($steps) => {
        const hits = [...$steps].map((step) => {
          const hit = step.ownerDocument.elementFromPoint(...centre(step.getBoundingClientRect()))
          return hit === step.querySelector('a.step-link') ? 'link' : `${hit.tagName}.${hit.className}`
        })

        expect(hits.join(', ')).to.eq('link, link, link, link, link')
      })
    })
  })
})
