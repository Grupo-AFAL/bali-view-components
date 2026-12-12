import { Controller } from '@hotwired/stimulus'

// The host side of Bali::Popover's previews: which trigger opened the shared panel, and what
// the panel's own buttons do with it.
export default class extends Controller {
  static targets = ['log', 'line', 'result']

  log ({ type, detail: { anchor, reason } }) {
    const item = document.createElement('li')
    item.textContent = [type, anchor.textContent.trim(), reason].filter(Boolean).join(' · ')
    this.logTarget.prepend(item)
  }

  point ({ detail: { anchor } }) {
    this.line = anchor.dataset.line
    this.lineTarget.textContent = this.line
  }

  assign ({ params: { person } }) {
    this.resultTarget.textContent = `${this.line} → ${person}`
  }
}
