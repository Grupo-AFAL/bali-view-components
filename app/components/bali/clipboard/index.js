import { Controller } from '@hotwired/stimulus'

export class ClipboardController extends Controller {
  static targets = ['button', 'source', 'successContent']
  static values = {
    successDuration: {
      type: Number,
      default: 2000
    },
    // Clipboard::Component's `value:`.
    value: String
  }

  connect () {
    if (!this.hasButtonTarget) return

    this.originalHTML = this.buttonTarget.innerHTML
  }

  copy (event) {
    event.preventDefault()

    navigator.clipboard.writeText(this.text).then(() => this.copied())
  }

  // The source is read through innerText, which follows its CSS: the `truncate` it wears
  // turns a line break into a space. `value` is copied as written.
  get text () {
    return this.hasValueValue ? this.valueValue : this.sourceTarget.innerText
  }

  copied () {
    if (!this.hasButtonTarget) return

    if (this.timeout) {
      clearTimeout(this.timeout)
    }

    this.buttonTarget.innerHTML = this.successContentTarget.innerHTML

    this.timeout = setTimeout(() => {
      this.buttonTarget.innerHTML = this.originalHTML
    }, this.successDurationValue)
  }
}
