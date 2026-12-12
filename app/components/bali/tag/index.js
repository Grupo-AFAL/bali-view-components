import { Controller } from '@hotwired/stimulus'

const EVENT_PREFIX = 'bali:tag'
const REMOVE_BUTTON = '[data-action~="tag#remove"]'

// The ✕ of a `removable:` Tag. `bali:tag:remove` carries the value the tag stands for (the
// component writes it from `value:`, or from the label); unless a listener cancels it, the tag
// then leaves the page.
export class TagController extends Controller {
  static values = { value: String }

  remove () {
    const event = this.dispatch('remove', { prefix: EVENT_PREFIX, detail: { value: this.valueValue } })
    if (event.defaultPrevented) return

    const next = this.element.contains(document.activeElement) ? this.neighbourButton() : null
    this.element.remove()
    next?.focus()
  }

  // Taking the focused ✕ off the page drops the focus on <body>, and a keyboard user back at the
  // top of the page: it moves to the ✕ of the tag after this one, or of the one before.
  neighbourButton () {
    const buttons = [...this.element.parentElement.querySelectorAll(REMOVE_BUTTON)]
    const index = buttons.indexOf(this.element.querySelector(REMOVE_BUTTON))
    return buttons[index + 1] ?? buttons[index - 1]
  }
}
