import { stubGoogleMaps } from '../support/google_maps'

// #1041 — LocationsMap had no E2E spec, and it is the component furthest from
// being testable head-on: the map is a keyed, paid, canvas-painting script that
// CI cannot load and a test cannot read back. What the controller does AROUND
// it is ordinary DOM work, though — read the location targets Ruby rendered,
// build one marker each, pull the info window's HTML out of a <template>, and
// highlight the card that goes with the marker just clicked.
//
// So the Google script is replaced with `cypress/fixtures/google-maps-stub.js`,
// which records what the controller builds and lets the spec fire a marker
// click. Nothing about Google's own behaviour is under test here; everything
// about Bali's use of it is.
describe('LocationsMap', () => {
  // The controller only wires cards to markers above `minWindowWidth` (768).
  const viewport = () => cy.viewport(1280, 900)

  const registry = (callback) => {
    cy.window().should((win) => {
      expect(win.__fakeMaps, 'stub loaded').to.not.eq(undefined)
      expect(win.__fakeMaps.registry.maps, 'map built').to.have.length(1)
      callback(win.__fakeMaps.registry, win)
    })
  }

  const cards = () => cy.get('[data-locations-map-target="card"]')

  describe('markers', () => {
    beforeEach(() => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default')
    })

    it('builds one marker per location target, at the coordinates Ruby wrote', () => {
      registry(({ markers }) => {
        expect(markers).to.have.length(6)
        expect(markers[0].position).to.deep.eq({
          lat: 32.52535328002182,
          lng: -117.01662677673296
        })
        // Every marker is put on the map that was just built.
        markers.forEach((marker) => expect(marker.map).to.not.eq(undefined))
      })
    })

    it('centers the map where the component said, at the zoom it said', () => {
      registry(({ maps }) => {
        expect(maps[0].center).to.deep.eq({ lat: 32.5036383, lng: -117.0308968 })
        expect(maps[0].zoom).to.eq(12)
      })
    })

    it('passes the marker styling through to the pin', () => {
      registry(({ markers }) => {
        // Location 2 is `color: 'green'`; location 5 is an icon URL, which is an
        // <img> and not a pin at all.
        expect(markers[1].content.className).to.eq('fake-pin')
        expect(markers[4].content.tagName).to.eq('IMG')
        expect(markers[4].content.src).to.include('blu-blank.png')
      })
    })

    it('opens the info view from its template and recenters on the marker', () => {
      registry((_registry, win) => {
        // Only the last location was given an info view.
        win.__fakeMaps.clickMarker(5)
      })

      registry(({ infoWindows, maps }) => {
        expect(infoWindows).to.have.length(1)
        expect(infoWindows[0].content).to.contain('This is an info view')
        expect(infoWindows[0].isOpen).to.eq(true)
        expect(maps[0].center.lat).to.eq(32.516284591574724)
      })
    })

    it('does nothing at all when a location has no info view', () => {
      registry((_registry, win) => {
        win.__fakeMaps.clickMarker(0)
      })

      registry(({ infoWindows, maps }) => {
        // The single info window on this page belongs to the last location and
        // is built up front; a click on any other marker leaves it shut and the
        // map where it was — those markers get no click listener at all.
        expect(infoWindows.every((infoWindow) => !infoWindow.isOpen)).to.eq(true)
        expect(maps[0].center).to.deep.eq({ lat: 32.5036383, lng: -117.0308968 })
      })
    })
  })

  describe('cards', () => {
    beforeEach(() => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/with_cards')
    })

    it('highlights the card of the marker that was clicked', () => {
      cards().should('have.length', 7)
      cards().should('not.have.class', 'is-selected')

      registry((_registry, win) => {
        win.__fakeMaps.clickMarker(5)
      })

      cards().eq(5).should('have.class', 'is-selected')
      cards().eq(0).should('not.have.class', 'is-selected')
    })

    it('drops the highlight when the info window is dismissed', () => {
      registry((_registry, win) => {
        win.__fakeMaps.clickMarker(5)
      })
      cards().eq(5).should('have.class', 'is-selected')

      registry((_registry, win) => {
        win.__fakeMaps.dismissInfoWindow(0)
      })

      cards().should('not.have.class', 'is-selected')
    })
  })

  // The mirror of a marker click: a card opens the marker at its coordinates, through the same
  // code path, so the map, the info window and the highlight end up as a marker click leaves them.
  describe('card opens its marker', () => {
    const LAST = { lat: 32.516284591574724, lng: -117.0129754500983 }
    const TIJUANA = { lat: 32.5036383, lng: -117.0308968 }

    const controller = (callback) =>
      cy.get('[data-controller="locations-map"]').should(($element) => {
        callback($element[0].ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier($element[0], 'locations-map'))
      })

    const visit = (path = '/bali/locations_map/with_cards') => {
      stubGoogleMaps()
      cy.visit(path)
      registry(({ markers }) => expect(markers).to.have.length(6))
    }

    beforeEach(viewport)

    it('centers on the marker, opens its info window and selects the card', () => {
      visit()
      cards().eq(5).click()

      registry(({ infoWindows, maps, markers }) => {
        expect(infoWindows[0].isOpen).to.eq(true)
        expect(infoWindows[0].marker).to.eq(markers[5])
        expect(maps[0].center).to.deep.eq(LAST)
      })
      cards().eq(5).should('have.class', 'is-selected').and('have.attr', 'aria-current', 'true')
      cards().filter('.is-selected').should('have.length', 1)
      cards().filter('[aria-current]').should('have.length', 1)
    })

    it('centers and selects when the marker has no info view', () => {
      visit()
      cards().eq(1).click()

      registry(({ infoWindows, maps }) => {
        expect(infoWindows.every((infoWindow) => !infoWindow.isOpen)).to.eq(true)
        expect(maps[0].center).to.deep.eq({ lat: 32.528469988815075, lng: -117.0197954175343 })
      })
      cards().eq(1).should('have.class', 'is-selected')
    })

    it('hands over to a marker click, and back', () => {
      visit()
      cards().eq(5).click()
      registry(({ infoWindows }) => expect(infoWindows[0].isOpen).to.eq(true))

      registry((_registry, win) => win.__fakeMaps.clickMarker(0))

      registry(({ infoWindows, maps }) => {
        expect(infoWindows[0].isOpen).to.eq(false)
        expect(maps[0].center).to.deep.eq({ lat: 32.52535328002182, lng: -117.01662677673296 })
      })
      cards().eq(0).should('have.class', 'is-selected').and('have.attr', 'aria-current', 'true')
      cards().eq(5).should('not.have.class', 'is-selected').and('not.have.attr', 'aria-current')
    })

    // The click is caught on the window, after the card has seen it, and stopped there: the link
    // following its href is the browser's business, and a Turbo visit would build another map.
    it('leaves a link inside the card to its own click', () => {
      visit()
      const clicks = []
      cy.window().then((win) => {
        win.addEventListener('click', (event) => {
          clicks.push({ link: event.target.closest('a')?.getAttribute('href'), prevented: event.defaultPrevented })
          event.preventDefault()
        })
      })

      cards().eq(0).find('a').click()

      cy.wrap(clicks).should('deep.eq', [{ link: '#card-details', prevented: false }])
      cards().should('not.have.class', 'is-selected')
      registry(({ maps }) => expect(maps[0].center).to.deep.eq(TIJUANA))
    })

    it('opens from the keyboard, and Space does not scroll the page', () => {
      visit()
      cards().eq(5).should('have.attr', 'tabindex', '0').focus().type('{enter}')

      registry(({ infoWindows }) => expect(infoWindows[0].isOpen).to.eq(true))
      cards().eq(5).should('have.class', 'is-selected')

      cards().eq(1).then(([card]) => {
        const space = new card.ownerDocument.defaultView.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
        expect(card.dispatchEvent(space), 'Space reached the page').to.eq(false)
      })
      cards().eq(1).should('have.class', 'is-selected')
      cards().eq(5).should('not.have.class', 'is-selected')
    })

    it('ignores Enter on a link inside the card', () => {
      visit()
      cards().eq(0).find('a').then(([link]) => {
        link.dispatchEvent(new link.ownerDocument.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })

      cards().should('not.have.class', 'is-selected')
    })

    it('leaves a card without coordinates alone', () => {
      visit()
      cards().last().should('not.have.attr', 'tabindex')
      cards().last().should('not.have.attr', 'data-action')
      cards().last().click()

      cards().should('not.have.class', 'is-selected')
      registry(({ maps }) => expect(maps[0].center).to.deep.eq(TIJUANA))
    })

    // Below `minWindowWidth` the map is under the cards: a card still opens its marker and brings
    // the map into view, while a marker click still leaves the list where it is.
    it('still opens the marker on a phone, and scrolls to the map', () => {
      cy.viewport(375, 700)
      visit()
      cards().eq(5).click()

      registry(({ infoWindows }) => expect(infoWindows[0].isOpen).to.eq(true))
      cards().eq(5).should('have.class', 'is-selected')
      cy.get('.location-map').should(([map]) => {
        const { top, bottom } = map.getBoundingClientRect()
        expect(top, 'map top').to.be.lessThan(700)
        expect(bottom, 'map bottom').to.be.greaterThan(0)
      })

      registry((_registry, win) => win.__fakeMaps.clickMarker(0))
      cards().should('not.have.class', 'is-selected')
    })

    it('zooms a clustered marker out of its cluster before opening it', () => {
      visit('/bali/locations_map/with_cards?clustered=true')

      // The stub's clusterer never draws, so the marker is taken off the map by hand, as the
      // real one does with a clustered marker.
      registry(({ markers }) => { markers[5].map = null })
      cards().eq(5).click()

      registry(({ infoWindows, maps }) => {
        expect(maps[0].zoom, 'past maxZoom').to.eq(17)
        expect(maps[0].center).to.deep.eq(LAST)
        expect(infoWindows[0].isOpen, 'waits for the redraw').to.eq(false)
      })
      cards().eq(5).should('have.class', 'is-selected')

      controller((locationsMap) => {
        locationsMap.element.ownerDocument.defaultView.__fakeMaps.endClustering(locationsMap.markerCluster, [5])
      })

      registry(({ infoWindows, markers }) => {
        expect(infoWindows[0].isOpen).to.eq(true)
        expect(infoWindows[0].marker).to.eq(markers[5])
      })
    })

    it('opens a clustered marker only once, for the last card clicked', () => {
      visit('/bali/locations_map/with_cards?clustered=true')
      registry(({ markers }) => { markers[5].map = null })
      cards().eq(5).click()
      cards().eq(1).click()

      controller((locationsMap) => {
        locationsMap.element.ownerDocument.defaultView.__fakeMaps.endClustering(locationsMap.markerCluster, [5])
      })

      registry(({ infoWindows, maps }) => {
        expect(infoWindows[0].isOpen).to.eq(false)
        expect(maps[0].center).to.deep.eq({ lat: 32.528469988815075, lng: -117.0197954175343 })
      })
    })
  })

  describe('fit to locations', () => {
    it('leaves the map alone when the fit is not asked for', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default')

      registry(({ maps }) => {
        expect(maps[0].fittedBounds).to.eq(undefined)
      })
    })

    it('fits the viewport to every location', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/fitted')

      registry(({ maps }) => {
        expect(maps[0].fittedBounds.points).to.have.length(5)
        expect(maps[0].fittedBounds.points[0]).to.deep.eq({
          lat: 32.52535328002182,
          lng: -117.01662677673296
        })
        // The stub fits spread-out bounds at zoom 10 — under the ceiling (12),
        // so the clamp must leave it alone.
        expect(maps[0].zoom).to.eq(10)
      })
    })

    it('never zooms in past `zoom:` — the single-location case', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/fitted?single=true')

      registry(({ maps }) => {
        expect(maps[0].fittedBounds.points).to.have.length(1)
        // The stub zooms a degenerate bounds to street level (21), as the real
        // API would; the controller clamps back to the ceiling it was given.
        expect(maps[0].zoom).to.eq(12)
      })
    })
  })

  describe('language', () => {
    // The dummy's layout writes the request's locale on the <html>, which is what the map reads.
    it('loads the map in the language of the <html>', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default?locale=es')

      cy.wait('@mapsApi').its('request.url').should((url) => {
        expect(new URL(url).searchParams.get('language')).to.eq('es')
      })
    })
  })

  // #1388 — Below `md` the component stacks in a column, where an unprefixed `flex-1` sets the
  // map's flex-basis to 0% on the height axis: it beat `h-[450px]` and the map was 0px tall.
  describe('size', () => {
    const mapFills = (width) => {
      cy.viewport(width, 800)
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default')

      cy.get('.locations-map-component').should(([component]) => {
        const map = component.querySelector('.location-map').getBoundingClientRect()

        expect(map.height, 'height').to.eq(450)
        expect(map.width, 'width').to.eq(component.getBoundingClientRect().width)
      })
    }

    it('keeps the map 450px tall on a phone', () => mapFills(375))

    it('stretches the map across the row on a desktop', () => mapFills(1280))

    // #1537 — Written on the template, `h-[450px]` beat a host's `h-56`: same layer, emitted later.
    it('takes the height map_class: gives it', () => {
      cy.viewport(1280, 800)
      stubGoogleMaps()
      cy.visit('/bali/locations_map/small?map_class=h-56')

      cy.get('.location-map').should(([map]) => {
        expect(map.getBoundingClientRect().height).to.eq(224)
      })
    })
  })

  // #1537 — The page moves the markers after connect through `data-locations-map-locations-value`.
  describe('locations value', () => {
    const controller = (callback) =>
      cy.get('[data-controller="locations-map"]').should(($element) => {
        callback($element[0].ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier($element[0], 'locations-map'))
      })

    const writeLocations = (locations) =>
      cy.get('[data-controller="locations-map"]').then(([element]) => {
        element.dataset.locationsMapLocationsValue = JSON.stringify(locations)
      })

    const onTheMap = (markers) => markers.filter((marker) => marker.map)

    beforeEach(() => {
      viewport()
      stubGoogleMaps()
    })

    it('moves the marker to the point typed in the inputs', () => {
      cy.visit('/bali/locations_map/following_inputs')
      registry(({ markers }) => expect(markers).to.have.length(1))

      cy.get('input[name="point[latitude]"]').clear().type('32.531')
      cy.get('input[name="point[longitude]"]').clear().type('-117.0288')

      registry(({ markers, maps }) => {
        expect(onTheMap(markers)).to.have.length(1)
        expect(onTheMap(markers)[0].position).to.deep.eq({ lat: 32.531, lng: -117.0288 })
        // The preview fits to its locations, so the map frames the point it moved to.
        expect(maps[0].fittedBounds.points).to.deep.eq([{ lat: 32.531, lng: -117.0288 }])
      })
    })

    it('builds its markers from a value already on the element', () => {
      cy.visit('/bali/empty_state/default')
      cy.request('/bali/locations_map/default').then(({ body }) => {
        const component = new DOMParser().parseFromString(body, 'text/html')
          .querySelector('[data-controller="locations-map"]')
        component.dataset.locationsMapLocationsValue = JSON.stringify([{ lat: 32.52, lng: -117.02 }])

        cy.get('body').then(([page]) => page.insertAdjacentHTML('beforeend', component.outerHTML))
      })

      registry(({ markers }) => {
        expect(markers).to.have.length(1)
        expect(markers[0].position).to.deep.eq({ lat: 32.52, lng: -117.02 })
      })
    })

    it('leaves out a location whose coordinate is not a number', () => {
      cy.visit('/bali/locations_map/default')
      registry(({ markers }) => expect(markers).to.have.length(6))

      writeLocations([{ lat: '32.52', lng: '' }, { lat: '32.53', lng: '-117.03' }])

      registry(({ markers }) => {
        expect(onTheMap(markers)).to.have.length(1)
        expect(onTheMap(markers)[0].position).to.deep.eq({ lat: 32.53, lng: -117.03 })
      })
    })

    it('closes the info window of a marker it takes away', () => {
      cy.visit('/bali/locations_map/default')
      registry((_registry, win) => win.__fakeMaps.clickMarker(5))
      registry(({ infoWindows }) => expect(infoWindows[0].isOpen).to.eq(true))

      writeLocations([{ lat: 32.52, lng: -117.02 }])

      registry(({ infoWindows }) => expect(infoWindows[0].isOpen).to.eq(false))
    })

    it('hands the new markers to a clusterer of their own', () => {
      cy.visit('/bali/locations_map/default?clustered=true')

      let previous
      controller((locationsMap) => {
        expect(locationsMap.markerCluster, 'clusterer').to.not.eq(undefined)
        previous = locationsMap.markerCluster
      })

      writeLocations([{ lat: 32.52, lng: -117.02 }, { lat: 32.53, lng: -117.03 }])

      controller((locationsMap) => {
        expect(previous.getMap(), 'previous clusterer').to.eq(null)
        expect(locationsMap.markerCluster.markers).to.have.length(2)
      })
    })
  })

  describe('clustering', () => {
    it('hands every marker to the clusterer when it is asked for', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default?clustered=true')

      cy.get('[data-controller="locations-map"]').should(($element) => {
        const controller = $element[0].ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier($element[0], 'locations-map')

        expect(controller.markerCluster, 'clusterer').to.not.eq(undefined)
        expect(controller.markerCluster.markers).to.have.length(6)
      })
    })

    it('builds no clusterer by default', () => {
      viewport()
      stubGoogleMaps()
      cy.visit('/bali/locations_map/default')

      registry(({ markers }) => {
        expect(markers).to.have.length(6)
      })
      cy.get('[data-controller="locations-map"]').should(($element) => {
        const controller = $element[0].ownerDocument.defaultView.Stimulus
          .getControllerForElementAndIdentifier($element[0], 'locations-map')

        expect(controller.markerCluster).to.eq(undefined)
      })
    })
  })
})
