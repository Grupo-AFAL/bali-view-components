import { Controller } from '@hotwired/stimulus'

// `focus: true` gives the element the focus instead of scrolling to it, and again
// each time a morph keeps it in place. That is for `error_summary` (#1626): Turbo's
// MorphingPageRenderer skips `[autofocus]`, and Turbo 8.0.23 draws a 422 with it on
// any page that declares `turbo-refresh-method: morph`, since a failed submission
// renders with no visit and no visit reads as a refresh.
export class FocusOnConnectController extends Controller {
  static values = { focus: Boolean }

  connect () {
    if (!this.focusValue) {
      this.element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    this.element.focus()
    this.element.addEventListener('turbo:morph-element', this.refocus)
  }

  disconnect () {
    this.element.removeEventListener('turbo:morph-element', this.refocus)
  }

  // A morph inside the element bubbles here too; the element's own is enough.
  refocus = (event) => {
    if (event.target === this.element) this.element.focus()
  }
}
