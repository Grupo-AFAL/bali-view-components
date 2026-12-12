// `truncate: true` lives in tag/index.css and tag/daisyui-overrides.css, which a component test
// cannot see: each box below holds a label far wider than itself (#1665).
describe('tag truncate', () => {
  const fitsItsBox = (testid) => {
    cy.get(`[data-testid="${testid}"]`).should(($box) => {
      const box = $box[0]
      const style = getComputedStyle(box)
      const right = box.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
      const long = box.querySelector('.is-truncated')
      const label = long.querySelector('.truncate')

      expect(long.getBoundingClientRect().right, `${testid}: the pill ends inside its box`).to.be.at.most(right + 0.5)
      expect(label.scrollWidth, `${testid}: the label is cut`).to.be.greaterThan(label.clientWidth)
      expect(getComputedStyle(label).textOverflow, `${testid}: with an ellipsis`).to.equal('ellipsis')
    })
  }

  beforeEach(() => {
    cy.viewport(390, 844)
    cy.visit('/bali/tag/long_text')
  })

  it('cuts a pill at the width of a wrapping box', () => fitsItsBox('truncate-box'))

  it('cuts a pill at the width of a block box', () => fitsItsBox('truncate-block'))

  it('lets the pill give way beside another item in a row', () => fitsItsBox('truncate-row'))

  it('lets a Tags list in a PageHeader title row give way', () => fitsItsBox('truncate-header'))
})
