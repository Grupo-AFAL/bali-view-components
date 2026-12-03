import { Controller } from '@hotwired/stimulus'
import { optionalPeer } from '../../../assets/javascripts/bali/utils/optional-peer.js'
import { hostColorScheme, observeHostColorScheme } from '../../../assets/javascripts/bali/utils/color-scheme.js'

const TIJUANA_LAT = 32.5036383
const TIJUANA_LNG = -117.0308968

// What markerclusterer's default algorithm clusters up to when it does not say (2.x).
const DEFAULT_CLUSTER_MAX_ZOOM = 16

// Inside a card these keep their own click and keys instead of opening the card's marker.
const INTERACTIVE_ELEMENTS = 'a[href], button, input, select, textarea, label, summary, ' +
  '[role="button"], [role="link"], [role="checkbox"], [role="menuitem"], [role="tab"], ' +
  '[contenteditable=""], [contenteditable="true"], [tabindex]'

export class LocationsMapController extends Controller {
  static targets = ['map', 'location', 'card']
  // Written by component.rb#controller_values.
  static values = {
    enableClustering: Boolean,
    fitToLocations: Boolean,
    zoom: { type: Number, default: 12 },
    centerLatitude: { type: Number, default: TIJUANA_LAT },
    centerLongitude: { type: Number, default: TIJUANA_LNG },
    apiKey: { type: String, default: '' },
    minWindowWidth: { type: Number, default: 768 },
    // Written by the host, in place of the location targets: `[{ lat, lng, name, markerColor }]`.
    locations: Array
  }

  async connect () {
    this.themeObserver = observeHostColorScheme(this.rebuildMap)

    const { default: GoogleMapsLoader, googleMapsConfig } = await import('../../../assets/javascripts/bali/utils/google-maps-loader.js')
    const clusterer = await import('@googlemaps/markerclusterer')
      .catch(optionalPeer('@googlemaps/markerclusterer'))
    if (!clusterer) return
    this.MarkerClusterer = clusterer.MarkerClusterer

    const { key, language, mapId } = googleMapsConfig({ key: this.apiKeyValue })
    this.mapId = mapId

    try {
      this.googleMaps = await GoogleMapsLoader({
        key,
        language,
        // No deadline: a script that arrives late still builds.
        timeout: 0
      })

      this.googleMarkers = await this.googleMaps.importLibrary('marker')
      // Removed during the await, nothing would destroy it; moved, the other connect builds it.
      if (this.map || !this.element.isConnected) return

      this.initializeMap()
      this.placeMarkers()
    } catch (error) {
      console.error(error)
    }
  }

  disconnect () {
    this.themeObserver.disconnect()
  }

  locationsValueChanged () {
    // Before the map exists, connect builds the markers from the value.
    if (!this.map) return

    this.removeMarkers()
    this.placeMarkers()
  }

  placeMarkers = () => {
    this.loadLocations()
    this.addMarkers()

    if (this.fitToLocationsValue) this.fitMapToLocations()
  }

  // Frames every location instead of trusting center/zoom. fitBounds picks
  // whatever zoom contains the bounds — for a single location (or a very tight
  // cluster) that is street level, so zoomValue acts as the ceiling the map
  // never zooms in past.
  fitMapToLocations = () => {
    if (this.locations.length === 0) return

    const bounds = new this.googleMaps.LatLngBounds()
    this.locations.forEach(({ lat, lng }) => bounds.extend({ lat, lng }))

    const listener = this.map.addListener('bounds_changed', () => {
      listener.remove()
      if (this.map.getZoom() > this.zoomValue) this.map.setZoom(this.zoomValue)
    })

    this.map.fitBounds(bounds)
  }

  initializeMap = (
    center = { lat: this.centerLatitudeValue, lng: this.centerLongitudeValue },
    zoom = this.zoomValue
  ) => {
    const { DARK, LIGHT } = this.googleMaps.ColorScheme

    this.map = new this.googleMaps.Map(this.mapTarget, {
      center,
      zoom,
      mapId: this.mapId,
      colorScheme: hostColorScheme() === 'dark' ? DARK : LIGHT
    })
  }

  // Google reads `colorScheme` only while it builds a map, so a theme switch builds another
  // in the same element and moves onto it what the person had on this one.
  rebuildMap = () => {
    if (!this.map) return

    this.initializeMap(this.map.getCenter(), this.map.getZoom())

    if (this.markerCluster) {
      // Moved with setMap, a clusterer paints nothing on the new map: its algorithm sees the
      // zoom and markers it already clustered and reports no change (markerclusterer 2.6.2).
      this.markerCluster.setMap(null)
      this.markerCluster = new this.MarkerClusterer({ map: this.map, markers: this.markers })
    } else {
      this.markers.forEach(marker => { marker.map = this.map })
    }

    if (this.openInfoWindow?.isOpen) this.openInfoWindow.open(this.map, this.openInfoWindowAnchor)
  }

  addMarkers = () => {
    this.places = this.locations.map(location => this.generatePlace(location))
    this.markers = this.places.map(({ marker }) => marker)

    if (this.enableClusteringValue) {
      this.markerCluster = new this.MarkerClusterer({ map: this.map, markers: this.markers })
    }
  }

  removeMarkers = () => {
    this.cancelReveal()
    this.closeInfoWindow()
    this.markerCluster?.setMap(null)
    this.markerCluster = null
    this.markers.forEach(marker => { marker.map = null })
    this.places = []
  }

  // A place is a marker with what opening it takes: where it is and its info window, if the
  // location has an info view. A marker click and a card click both open it through focusPlace.
  generatePlace = location => {
    const position = { lat: location.lat, lng: location.lng }

    const marker = new this.googleMarkers.AdvancedMarkerElement({
      position,
      map: this.map,
      title: location.name,
      content: this.markerContentElement(location)
    })

    const infoViewContent = document.getElementById(location.infoViewId)?.innerHTML
    const infowindow = infoViewContent ? new this.googleMaps.InfoWindow({ content: infoViewContent }) : null
    const place = { marker, position, infowindow }

    if (infowindow && this.hasCardTarget) infowindow.addListener('closeclick', this.unselectCards)

    // A click listener is what makes an AdvancedMarkerElement clickable (pointer cursor and all),
    // so a marker that would open nothing gets none: without cards, one with no info view stays
    // as inert as it always was. With cards it selects its card, which is worth a click.
    if (infowindow || this.hasCardTarget) {
      marker.addListener('click', (e) => {
        e.stop()
        this.focusPlace(place)
      })
    }

    return place
  }

  // Card → marker, the mirror of a marker click (wired by card/component.rb). Works at every
  // width: below `minWindowWidth` the layout stacks the map under the cards, so the map is
  // scrolled into view or the click would look like it did nothing. Marker → card stays off
  // there (see focusPlace).
  focusCard (event) {
    const card = event.currentTarget

    if (event.type === 'keydown') {
      // Enter on a link or a button inside the card belongs to that link or button.
      if (event.target !== card) return
      // Space would scroll the page as well.
      event.preventDefault()
    } else {
      // A link, button or field inside the card keeps its own click.
      const interactive = event.target.closest(INTERACTIVE_ELEMENTS)
      if (interactive && interactive !== card && card.contains(interactive)) return
      // Selecting text in the card is not asking for the map.
      if (window.getSelection()?.toString()) return
    }

    const place = this.placeAt(parseFloat(card.dataset.latitude), parseFloat(card.dataset.longitude))
    if (!place) return

    this.focusPlace(place, { fromCard: true })

    if (!this.wideEnoughForCards()) {
      this.mapTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }

  // The same match selectCards makes: a card goes with the marker at its exact coordinates.
  placeAt = (lat, lng) => this.places?.find(({ position }) => position.lat === lat && position.lng === lng)

  focusPlace = ({ marker, position, infowindow }, { fromCard = false } = {}) => {
    this.cancelReveal()
    this.closeInfoWindow()

    if (this.hasCardTarget) {
      this.unselectCards()
      // A marker click scrolls the list to its card only beside the map: below `minWindowWidth`
      // the cards are above it, and scrolling to one would carry the person away from the
      // marker they just tapped. A card click selects the card that was clicked, which is in view.
      if (fromCard || this.wideEnoughForCards()) this.selectCards(position.lat, position.lng, { scroll: !fromCard })
    }

    this.map.setCenter(position)
    this.revealMarker(marker, () => this.openInfoWindowAt(infowindow, marker, position))
  }

  // Measured on every click, not once when the markers are built: a window resized after the
  // page loaded gets the behaviour of the width it has now.
  wideEnoughForCards = () => this.hasCardTarget && window.innerWidth > this.minWindowWidthValue

  // markerclusterer takes a clustered marker off the map (`marker.map` is null), and an info window
  // anchored to it would have nowhere to open. Its default algorithm (SuperClusterAlgorithm,
  // markerclusterer 2.6.2) clusters up to `maxZoom` and draws every marker past it, so the map
  // zooms in to there — never out — and the window opens once the clusterer has redrawn.
  revealMarker = (marker, open) => {
    if (!this.markerCluster || marker.map) return open()

    const maxZoom = this.markerCluster.algorithm?.maxZoom ?? DEFAULT_CLUSTER_MAX_ZOOM
    // Already past it, the marker is hidden for another reason (a redraw still pending, a twin on
    // the same spot) that no zoom brings back, so the window opens on its point (openInfoWindowAt).
    if (this.map.getZoom() > maxZoom) return open()

    // Added before setZoom, which is what makes the clusterer redraw on the next `idle`.
    this.pendingReveal = this.markerCluster.addListener('clusteringend', () => {
      this.cancelReveal()
      open()
    })
    this.map.setZoom(maxZoom + 1)
  }

  // A second click before the clusterer redraws must not open the first place's window too.
  cancelReveal = () => {
    this.pendingReveal?.remove()
    this.pendingReveal = null
  }

  openInfoWindowAt = (infowindow, marker, position) => {
    if (!infowindow) return

    if (marker.map) {
      infowindow.open(this.map, marker)
    } else {
      // Still hidden after the redraw (two markers on the same spot, say): the window opens on
      // the point itself rather than not at all.
      infowindow.setPosition(position)
      infowindow.open(this.map)
    }

    this.openInfoWindow = infowindow
    this.openInfoWindowAnchor = marker.map ? marker : undefined
  }

  closeInfoWindow = () => {
    this.openInfoWindow?.close()
    this.openInfoWindow = null
    this.openInfoWindowAnchor = null
  }

  markerContentElement = location => {
    if (location.marker.url) {
      const img = document.createElement('img')
      img.src = location.marker.url
      return img
    }

    const pinElement = new this.googleMarkers.PinElement({
      background: location.marker.color,
      borderColor: location.marker.borderColor || location.marker.color,
      glyph: location.marker.label,
      glyphColor: location.marker.glyphColor || location.marker.color
    })

    return pinElement.element
  }

  // A value item carries the names of a location target's dataset, which
  // location/component.rb#data_attributes writes. One without a number for either coordinate —
  // still being typed, or left out in Ruby — is skipped: Google throws on a NaN position, and the
  // markers after it were never built.
  loadLocations = () => {
    const locations = this.hasLocationsValue
      ? this.locationsValue
      : this.locationTargets.map(target => target.dataset)

    this.locations = locations.map(data => {
      return {
        infoViewId: data.infoViewId,
        name: data.name,
        lat: parseFloat(data.lat),
        lng: parseFloat(data.lng),
        marker: {
          url: data.markerUrl,
          label: data.markerLabel,
          color: data.markerColor,
          borderColor: data.markerBorderColor,
          glyphColor: data.markerGlyphColor
        }
      }
    }).filter(({ lat, lng }) => Number.isFinite(lat) && Number.isFinite(lng))
  }

  // `aria-current="true"` and not `aria-pressed`: aria-pressed only means something on a button,
  // and a card is no button (card/component.rb). aria-current marks the item of a set that
  // matches the current context — here, the location the map is showing.
  unselectCards = () => {
    this.cardTargets.forEach(card => {
      card.classList.remove('is-selected')
      card.removeAttribute('aria-current')
    })
  }

  selectCards = (lat, lng, { scroll = true } = {}) => {
    let scrolledIntoView = !scroll

    for (const card of this.cardTargets) {
      if (parseFloat(card.dataset.latitude) !== lat || parseFloat(card.dataset.longitude) !== lng) continue

      card.classList.add('is-selected')
      card.setAttribute('aria-current', 'true')
      if (!scrolledIntoView) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' })
        scrolledIntoView = true
      }
    }
  }
}
