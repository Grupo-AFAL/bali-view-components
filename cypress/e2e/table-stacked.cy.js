// `Table(stack_below: :sm)` (#1645): under 640px each row is a block and each cell carries its
// column's header in `::before`, read from a custom property the table carries per position.
describe('Table stacked on a phone', () => {
  const preview = '/bali/table/stacked'
  const label = (el) => getComputedStyle(el, '::before').content
  const display = (el) => getComputedStyle(el).display
  const rule = (el, side) => getComputedStyle(el)[`border${side}Width`]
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
      })
      cy.get('.table-component').should(($box) => {
        expect($box[0].scrollWidth, 'scroll width').to.be.at.most($box[0].clientWidth)
      })
    })

    // daisyUI rules every cell of a column: stacked, that was a line under each value.
    it('rules each record once, with its last cell empty too', () => {
      cy.visit(preview)
      cy.get('tbody tr').first().then(($row) => { $row[0].lastElementChild.replaceChildren() })
      cy.get('tbody tr').should(($rows) => {
        const cells = $rows.find('td').toArray()
        expect(cells.filter((td) => rule(td, 'Bottom') !== '0px'), 'ruled cells').to.have.length(0)
        expect(display($rows[0].lastElementChild), 'empty last cell').to.equal('none')
        expect(rule($rows[0], 'Bottom'), 'first record').to.equal('1px')
        expect(rule($rows[$rows.length - 1], 'Bottom'), 'last record').to.equal('0px')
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

    // From a cell that spans columns on, the position is no longer the column. In a table of
    // one column the band spans one, which `colspan="1"` stands in for here.
    it('leaves the group band and a row that spans columns unlabelled', () => {
      cy.visit(`${preview}?grouped=true&selectable=false`)
      cy.get('tr.bali-table-group-row td').first().then(($cell) => $cell.attr('colspan', '1'))
      cy.get('tr.bali-table-group-row').first().should(($band) => {
        expect(display($band[0])).to.equal('flex')
        expect([...$band[0].children].map(label)).to.deep.equal(['none'])
      })
      cy.get('tfoot tr td').should(($cells) => {
        expect([...$cells].map(label)).to.deep.equal(['none', 'none', 'none'])
      })
    })

    it('leaves the empty state one unlabelled block', () => {
      cy.visit(`${preview}?empty=true&selectable=false`)
      cy.get('td.empty-table').then(($cell) => $cell.attr('colspan', '1'))
      cy.get('td.empty-table').should(($cell) => {
        expect(display($cell[0])).to.equal('block')
        expect(label($cell[0])).to.equal('none')
      })
    })

    // daisyUI's tfoot is `nowrap`, and rules the top of each of its cells.
    it('rules the footer once and wraps its text', () => {
      cy.visit(preview)
      cy.get('tfoot td').eq(1).then(($cell) => {
        $cell[0].textContent = 'Four in the theatre, one online and one still waiting on the distributor'
      })
      cy.get('tfoot tr').should(($row) => {
        const cells = $row.find('td').toArray()
        expect(cells.filter((td) => rule(td, 'Top') !== '0px'), 'ruled cells').to.have.length(0)
        expect(rule($row[0], 'Top'), 'footer').to.equal('1px')
      })
      cy.get('.table-component').should(($box) => {
        expect($box[0].scrollWidth, 'scroll width').to.be.at.most($box[0].clientWidth)
      })
    })

    it('keeps the sort links, the select-all and a HelpTip in the header row', () => {
      cy.visit(preview)
      cy.get('thead th').should(($headers) => {
        const shown = [...$headers].filter(tappable)
        expect(shown.map((th) => th.innerText.trim())).to.deep.equal(['', 'Name', 'Genre', 'Screening'])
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

    it('draws no header row when no header holds a control', () => {
      cy.visit(`${preview}?selectable=false`)
      cy.get('thead th').each(($th) => { $th[0].textContent = $th[0].textContent.trim() })
      cy.get('thead tr').should(($row) => {
        expect(rule($row[0], 'Bottom')).to.equal('0px')
        expect($row[0].getBoundingClientRect().height).to.equal(0)
      })
    })

    // The column selector's inline `display: none`, and a host's utility, which only wins
    // because the sheet is layered.
    it('keeps hidden what the column selector and a host utility hide', () => {
      cy.visit(preview)
      cy.get('tbody tr').first().then(($row) => {
        const [, name, genre, studio] = $row[0].children
        name.style.display = 'none'
        genre.classList.add('hidden')
        expect(display(name), 'inline display: none').to.equal('none')
        expect(display(genre), 'hidden utility').to.equal('none')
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
