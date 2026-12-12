// `Table(stack_below: :sm)` (#1645): under 640px each row is a block and each cell carries its
// column's header in `::before`, read from a custom property the table carries per position.
describe('Table stacked on a phone', () => {
  const preview = '/bali/table/stacked'
  const label = (el) => getComputedStyle(el, '::before').content
  const display = (el) => getComputedStyle(el).display
  // What a tap at the cell's centre reaches: `sr-only` clips the cell out of hit testing.
  const tappable = (el) => {
    const { left, top, width, height } = el.getBoundingClientRect()
    return el.contains(el.ownerDocument.elementFromPoint(left + width / 2, top + height / 2))
  }

  context('below the breakpoint', () => {
    beforeEach(() => cy.viewport(390, 844))

    it('labels each cell with its column and fits the box', () => {
      cy.visit(preview)
      cy.get('tbody tr').first().find('td').should(($cells) => {
        expect([...$cells].map(label)).to.deep.equal(
          ['none', '"Name"', '"Genre"', '"Studio"', '"Screening"', 'none']
        )
        expect([...$cells].map(display)).to.deep.equal(Array(6).fill('block'))
        // daisyUI rules every cell of a column; inside a record only the last one closes it.
        const ruled = [...$cells].filter((td) => parseFloat(getComputedStyle(td).borderBottomWidth) > 0)
        expect(ruled).to.deep.equal([$cells[5]])
      })
      cy.get('.table-component').should(($box) => {
        expect($box[0].scrollWidth, 'scroll width').to.be.at.most($box[0].clientWidth)
      })
    })

    // As a table, a word wider than the box widened every cell of the column, and every record.
    it('wraps a word wider than the box inside its own cell', () => {
      cy.visit(preview)
      cy.get('tbody tr').first().find('td').eq(3).then(($cell) => {
        $cell[0].textContent = 'distributionrights@studiowithaverylongname.example'
      })
      cy.get('.table-component').should(($box) => {
        expect($box[0].scrollWidth, 'scroll width').to.be.at.most($box[0].clientWidth)
      })
    })

    // From a cell that spans columns on, the position is no longer the column.
    it('leaves the group band and a row that spans columns unlabelled', () => {
      cy.visit(`${preview}?grouped=true`)
      cy.get('tr.bali-table-group-row').first().should(($band) => {
        expect(display($band[0])).to.equal('flex')
        expect([...$band[0].children].map(label)).to.deep.equal(['none', 'none'])
      })
      cy.get('tfoot tr td').should(($cells) => {
        expect([...$cells].map(label)).to.deep.equal(['none', 'none', 'none'])
      })
    })

    it('keeps the sort links and the select-all in the header row', () => {
      cy.visit(preview)
      cy.get('thead th').should(($headers) => {
        const shown = [...$headers].filter(tappable)
        expect(shown.map((th) => th.textContent.trim())).to.deep.equal(['', 'Name', 'Genre'])
      })

      // Inside Lookbook a sort link points at the app's root, so it is not followed here.
      cy.get('thead th').contains('a', 'Name').should(($link) => {
        expect(tappable($link[0]), 'tappable').to.equal(true)
        expect($link.attr('href')).to.include('q%5Bs%5D=name+asc')
      })

      cy.get('thead input[aria-label="Select all"]').check()
      cy.get('tbody input[type="checkbox"]').should(($boxes) => {
        expect($boxes.filter(':not(:checked)')).to.have.length(0)
      })
    })

    // The sheet is layered so that what hides a cell beats its `display: block`.
    it('keeps hidden what the column selector, a folded group and a host utility hide', () => {
      cy.visit(preview)
      cy.get('tbody tr').first().then(($row) => {
        const [, name, genre, studio] = $row[0].children
        name.style.display = 'none'
        genre.classList.add('hidden')
        $row[0].nextElementSibling.hidden = true
        expect(display(name), 'inline display: none').to.equal('none')
        expect(display(genre), 'hidden utility').to.equal('none')
        expect(display($row[0].nextElementSibling), 'hidden attribute').to.equal('none')
        expect(display(studio)).to.equal('block')
      })
    })
  })

  it('stays a table above the breakpoint', () => {
    cy.viewport(1280, 900)
    cy.visit(preview)
    cy.get('table').should(($table) => expect(display($table[0])).to.equal('table'))
    cy.get('tbody tr').first().find('td').should(($cells) => {
      expect([...$cells].map(display)).to.deep.equal(Array(6).fill('table-cell'))
      expect([...$cells].map(label)).to.deep.equal(Array(6).fill('none'))
    })
    cy.get('thead th').should(($headers) => {
      expect([...$headers].filter((th) => !tappable(th))).to.have.length(0)
    })
  })
})
