import { containsPredicate } from '../support/ransack'

// Regression cover for #799: rendered without `search:`, the panel's Apply button did
// nothing at all — no request, no navigation, no message.
//
// `buildUrl()` read the quick-search form through `this.searchFormTarget`, a target that is
// only painted when the host configured a search, and `_submit()` builds the URL BEFORE
// calling `requestSubmit()`. So the "Missing target element" that Stimulus throws — and
// swallows — took the whole submission with it.
//
// The two halves of this file are the two configurations, and they visit different previews
// because that split is exactly how the bug survived: every Filters preview is wired
// WITHOUT a search, while the DataTable, where the panel is usually met, always brings one.
describe('FiltersController', () => {
  // The variant of `cont` this ransack gets from Bali: it names the field a text condition
  // submits and the quick search's box.
  let cont
  beforeEach(() => containsPredicate().then((predicate) => { cont = predicate }))

  const applyButton = '[data-filters-target="form"] button[type="submit"]'
  const attribute = '[data-condition-target="attribute"]'
  const value = '[data-condition-target="value"]'
  const openPanel = () => cy.get('[data-filters-target="dropdown"] > button').click()

  // The value widget for a select attribute is a SlimSelect, which hides the real <select>
  // and renders its own trigger and option list next to it.
  const pickValue = (label) => {
    cy.get('[data-condition-target="valueContainer"] .ss-main').click()
    cy.get('.ss-content .ss-option').contains(label).click()
  }

  // The form is read at the moment it is submitted, with the navigation cancelled: a
  // preview URL does not answer a filtered GET, and this is the only place where what
  // actually travels can be observed. Cancelling also freezes the URL that `_submit()`
  // pushed just before, which is the other half of what is asserted here.
  const captureSubmission = () => {
    cy.window().then((win) => {
      win.__submitted = null
      const form = win.document.querySelector('[data-filters-target="form"]')
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        win.__submitted = Array.from(new win.FormData(form))
      })
    })
  }

  // Only the filter state is asserted on: the listing's own params (`view`, `locale`, ...)
  // travel as hidden fields too and are not what this file is about.
  const filterParams = () =>
    cy.window().its('__submitted').then((entries) => entries.filter(([key]) => key.startsWith('q[')))

  context('without a quick search', () => {
    it('applies from the popover panel', () => {
      cy.visit('/bali/filters/default')
      openPanel()
      cy.get(attribute).select('name')
      cy.get(value).type('Alien')
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [
        ['q[g][0][m]', 'and'],
        [`q[g][0][name_${cont}]`, 'Alien']
      ])
    })

    // The seed of a fresh group is AND: a second condition narrows the listing. It was
    // OR, so «brand = WCP» (5 rows) plus «district = I» came back with 23 — the opposite
    // of what "add a filter" means (#1121). The toggle on the row is how a user asks for
    // the union, and a group that arrives with `m=or` keeps it (asserted server-side).
    it('narrows with a second condition rather than widening', () => {
      cy.visit('/bali/filters/default')
      openPanel()
      cy.get(attribute).select('name')
      cy.get(value).type('Alien')
      cy.get('[data-action="filter-group#addCondition"]').click()
      cy.get(attribute).eq(1).select('email')
      cy.get(value).eq(1).type('ripley')
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [
        ['q[g][0][m]', 'and'],
        [`q[g][0][name_${cont}]`, 'Alien'],
        [`q[g][0][email_${cont}]`, 'ripley']
      ])
      cy.get('[data-filter-group-target="combinatorToggle"] [data-combinator="and"]')
        .should('have.attr', 'aria-pressed', 'true')
    })

    // The inline panel never had a quick search by design, so `popover: false` is the
    // configuration where a host meets this first.
    it('applies from the inline panel', () => {
      cy.visit('/bali/filters/default?popover=false')
      cy.get(attribute).select('name')
      cy.get(value).type('Alien')
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [
        ['q[g][0][m]', 'and'],
        [`q[g][0][name_${cont}]`, 'Alien']
      ])
    })
  })

  context('with a quick search', () => {
    beforeEach(() => {
      cy.visit('/bali/data_table/complete')
      openPanel()
      cy.get(attribute).select('genre')
    })

    it('still applies', () => {
      pickValue('Drama')
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [
        ['q[g][0][m]', 'and'],
        ['q[g][0][genre_eq]', 'Drama']
      ])
    })

    // The user-facing half of #824 — the widget showed the new value while the <select> that
    // FormData serializes stayed empty, so Apply dropped the condition as unfilled and the
    // old rows came back. It is here for the behaviour, NOT as a guard: it passes against the
    // unfixed controller too, because reaching the panel this way never opens the race (the
    // dynamic import is already cached by then, so the `await` resolves in the same microtask).
    // The case below is the one that fails without the fix.
    it('carries a value the user changes his mind about', () => {
      pickValue('Drama')
      pickValue('Comedy')
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [
        ['q[g][0][m]', 'and'],
        ['q[g][0][genre_eq]', 'Comedy']
      ])
    })

    // The same defect from the widget's side, and the case that actually reproduces it: the
    // race needs the controller to disconnect while `connect()` is still awaiting its dynamic
    // import. Re-parenting the value container twice in a row is what the DataTable's toolbar
    // does on every overflow recalculation — the second move lands inside the window the
    // first one opened.
    it('keeps a single SlimSelect instance when the DOM moves under it', () => {
      cy.get('[data-condition-target="valueContainer"]').then(($container) => {
        const node = $container[0]
        const parent = node.parentNode
        const anchor = node.nextSibling

        parent.removeChild(node)
        parent.insertBefore(node, anchor)
        parent.removeChild(node)
        parent.insertBefore(node, anchor)
      })

      cy.get('[data-condition-target="valueContainer"] .ss-main').should('have.length', 1)
      cy.get('body > .ss-content').should('have.length', 1)
    })

    // #798 in the configuration this issue changed: a condition with no value stays out of
    // the request instead of travelling as a blank predicate the server drops in silence.
    it('still leaves a condition with no value out of the request', () => {
      captureSubmission()

      cy.get(applyButton).click()

      filterParams().should('deep.equal', [['q[g][0][m]', 'and']])
      cy.get('[data-condition-target="hint"]').should('have.class', 'is-shown')
    })
  })

  context('the URL it pushes', () => {
    // The dummy app lives above the Lookbook preview path `baseUrl` points at, so the
    // origin is derived from it rather than written out: a literal `http://localhost:3001`
    // ignores CYPRESS_BASE_URL and quietly tests another checkout's server from a worktree.
    const appOrigin = new URL(Cypress.config('baseUrl')).origin

    // A listing whose own URL carries params (`?locale=es` here) paints them as hidden
    // fields too, so appending the form on top of that URL wrote each of them twice. The
    // server keeps one, but the address bar is what the user copies and shares.
    it('does not repeat a param the listing URL already carries', () => {
      cy.visit(`${appOrigin}/admin/movies?locale=es`)
      openPanel()
      cy.get(attribute).select('name')
      cy.get(value).type('Alien')
      captureSubmission()

      cy.get(applyButton).click()

      cy.location('search').should((search) => {
        const params = new URLSearchParams(search)
        expect(params.getAll('locale')).to.deep.equal(['es'])
        expect(params.get(`q[g][0][name_${cont}]`)).to.equal('Alien')
      })
    })

    // The browser refused the form, so no request went out: the address bar has nothing new
    // to describe.
    it('pushes nothing for a submit that does not go', () => {
      cy.visit('/bali/filters/default')
      openPanel()
      cy.get(attribute).select('name')
      cy.get(value).type('Alien').then(($input) => $input[0].setCustomValidity('Not this one'))
      cy.window().then((win) => { win.__historyLength = win.history.length })
      cy.location('href').then((before) => {
        cy.get(applyButton).click()

        cy.location('href').should('equal', before)
        cy.window().then((win) => expect(win.history.length).to.equal(win.__historyLength))
      })
    })

    // A listing `url:` can carry what PreservedParams::EXCLUDED_PARAMS keeps out of the hidden
    // fields, and the controller used to build on that query too: re-sent, `saved_view`
    // re-applies its payload over the user's edit, and a `clear_*` wipes what is being applied.
    context('over a listing URL with params no request may take over', () => {
      const excluded = ['saved_view', 'clear_search', 'q[name_cont]']
      const listing = '/lookbook/preview/bali/filters/default?saved_view=3&clear_filters=true&clear_search=true&q[name_cont]=x&view=grid'

      beforeEach(() => {
        cy.visit(`/bali/filters/default?url=${encodeURIComponent(listing)}`)
        openPanel()
      })

      it('applies without them', () => {
        cy.get(attribute).select('name')
        cy.get(value).type('Alien')
        captureSubmission()

        cy.get(applyButton).click()

        cy.window().its('__submitted').then((entries) => {
          const keys = entries.map(([key]) => key)
          excluded.concat('clear_filters').forEach((key) => expect(keys).not.to.include(key))
          expect(entries).to.deep.include(['view', 'grid'])
          expect(entries).to.deep.include([`q[g][0][name_${cont}]`, 'Alien'])
        })
        cy.location('search').should('not.include', 'saved_view').and('include', 'view=grid')
      })

      it('clears without them', () => {
        cy.get('[data-filters-target="clearButton"]').click()

        cy.location('search').should((search) => {
          const params = new URLSearchParams(search)
          excluded.forEach((key) => expect(params.has(key), key).to.equal(false))
          expect(params.get('clear_filters')).to.equal('true')
          expect(params.get('view')).to.equal('grid')
        })
      })
    })
  })

  // #1352 — the panel's form holds the groups and the quick search's form the search, and
  // each submitted only its own: Apply dropped the search the pushed URL kept, so the table
  // answered a query the address bar did not describe and a reload changed it.
  context('the request it makes', () => {
    const appOrigin = new URL(Cypress.config('baseUrl')).origin
    const searchInput = '[data-filters-target="searchInput"]'
    const searchButton = '[data-filters-target="searchForm"] button[type="submit"]'

    // Registered after the visit, so the page's own document request is not the one caught.
    const interceptListing = () => cy.intercept({ method: 'GET', pathname: '/admin/movies' }).as('listing')

    it('applies the panel with the search the URL keeps', () => {
      cy.visit(`${appOrigin}/admin/movies?group_by=genre&view=table`)
      cy.get(searchInput).type('the')
      openPanel()
      cy.get(attribute).select('name')
      cy.get(value).type('a')
      interceptListing()

      cy.get(applyButton).click()

      cy.wait('@listing').then(({ request }) => {
        const query = new URL(request.url).search
        const params = new URLSearchParams(query)
        expect(params.get(`q[name_or_genre_or_studio_name_${cont}]`)).to.equal('the')
        expect(params.get(`q[g][0][name_${cont}]`)).to.equal('a')
        expect(params.get('group_by')).to.equal('genre')
        cy.location('search').should('equal', query)
      })
    })

    // The search form's hidden fields hold the groups as last APPLIED, for a submit the
    // controller does not intercept; the URL holds the panel as it is on screen.
    it('searches with the groups the URL keeps', () => {
      cy.visit(`${appOrigin}/admin/movies?q[g][0][m]=and&q[g][0][name_${cont}]=a`)
      openPanel()
      cy.get(value).clear().type('e')
      cy.get(searchInput).type('the')
      interceptListing()

      cy.get(searchButton).click()

      cy.wait('@listing').then(({ request }) => {
        const query = new URL(request.url).search
        const params = new URLSearchParams(query)
        expect(params.get(`q[g][0][name_${cont}]`)).to.equal('e')
        expect(params.get(`q[name_or_genre_or_studio_name_${cont}]`)).to.equal('the')
        cy.location('search').should('equal', query)
      })
    })
  })
})

// #1013 — the same family as the drawer's, in the panel: the `.ss-content` of a
// select-type value is portaled to <body>, outside the dropdown, so
// `dropdownTarget.contains(target)` said "outside" and closed the panel on a touch
// of the slim select's search box. `closeOnClickOutside` already excused flatpickr's
// calendar by selector; the slim select had been left out of that list.
describe('FiltersController: portaled widgets inside the panel', () => {
  const panel = '[data-filters-target="dropdownContent"]'

  beforeEach(() => {
    // The value widget appears when a select-type attribute is chosen, and that is
    // where the panel mounts a slim-select (filters/condition/component.html.erb).
    cy.visit('/bali/data_table/complete')
    cy.get('[data-filters-target="dropdown"] > button').click()
    cy.get('[data-condition-target="attribute"]').select('genre')
    cy.get(panel).should('not.have.class', 'hidden')
  })

  it('keeps the panel open while searching in a slim select value', () => {
    cy.get('[data-condition-target="valueContainer"] .ss-main').click()
    cy.get('.ss-content .ss-search input').should('be.visible').click().type('a')

    cy.get(panel).should('not.have.class', 'hidden')
  })

  // The control: a real click outside still closes the panel. On the body's top-left, its
  // 1rem padding above the toolbar the panel hangs from: its bottom-right is wherever the
  // page ends, and once that falls past the viewport Cypress refuses the click.
  it('still closes on a real outside click', () => {
    cy.get('body').click('topLeft')

    cy.get(panel).should('have.class', 'hidden')
  })
})

// #1333 — the panel hangs from the trigger's left edge and is 42rem wide, so on
// /admin/movies at 1024 px it ran past the right of the screen with Apply in it. The app page
// and not a preview: only a real toolbar puts the trigger that far right.
describe('FiltersController: the panel stays on screen', () => {
  const appOrigin = new URL(Cypress.config('baseUrl')).origin
  const trigger = '[data-filters-target="dropdown"] > button'
  const panel = '[data-filters-target="dropdownContent"] > div'

  // Measured once the opening scale has finished, or the box is a frame of it.
  const openSettled = () => {
    cy.get(trigger).click()
    cy.get(panel).should(($panel) => expect($panel[0].getAnimations()).to.have.length(0))
  }

  it('slides left when it would spill past the right edge', () => {
    cy.viewport(1024, 800)
    cy.visit(`${appOrigin}/admin/movies`)
    openSettled()

    cy.get(panel).then(($panel) => {
      const viewport = $panel[0].ownerDocument.documentElement.clientWidth
      expect($panel[0].getBoundingClientRect().right).to.be.at.most(viewport - 16)
    })
  })

  it('stays under its trigger where it fits', () => {
    cy.viewport(1440, 900)
    cy.visit(`${appOrigin}/admin/movies`)
    openSettled()

    cy.get(trigger).then(($trigger) => {
      cy.get(panel).then(($panel) => {
        expect($panel[0].getBoundingClientRect().left)
          .to.be.closeTo($trigger[0].getBoundingClientRect().left, 1)
      })
    })
  })
})
