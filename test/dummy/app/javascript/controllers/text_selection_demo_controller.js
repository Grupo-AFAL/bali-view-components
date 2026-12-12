import { Controller } from '@hotwired/stimulus'

// The host side of Bali::Popover's text-selection preview: which selections get the action is
// the host's to decide; where the action goes is the popover's.
export default class extends Controller {
  static targets = ['line', 'result']
  static outlets = ['popover']

  check () {
    const selection = document.getSelection()
    const range = selection.rangeCount === 1 && !selection.isCollapsed ? selection.getRangeAt(0) : null
    const inLine = range && this.lineTargets.some(line => line.contains(range.commonAncestorContainer))

    if (inLine && range.toString().trim()) {
      this.text = range.toString().trim()
      this.popoverOutlet.open(range)
    } else {
      this.popoverOutlet.close()
    }
  }

  spell () {
    this.resultTarget.textContent = `Spelled as: «${this.text}»`
  }

  clear () {
    this.resultTarget.textContent = ''
  }
}
