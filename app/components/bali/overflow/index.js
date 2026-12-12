import { Controller } from '@hotwired/stimulus'

// Marks the component `data-overflowing` while the box hides content below it:
// the fade and the button show only then. `open` takes the maximum height away.
export class OverflowController extends Controller {
  static targets = ['box', 'content', 'button']

  openedClass = 'is-open'

  connect () {
    // A frame later: measuring shows or hides the fade, which resizes the box, and doing that
    // inside the callback raised «ResizeObserver loop completed with undelivered notifications»
    // on the window.
    this.observer = new window.ResizeObserver(() => {
      window.cancelAnimationFrame(this.frame)
      this.frame = window.requestAnimationFrame(() => this.measure())
    })
    this.observer.observe(this.boxTarget)
    this.observer.observe(this.contentTarget)
    this.measure()
    this.element.addEventListener('turbo:morph-element', this.restore)
  }

  disconnect () {
    this.observer.disconnect()
    window.cancelAnimationFrame(this.frame)
    this.element.removeEventListener('turbo:morph-element', this.restore)
  }

  open () {
    const focused = this.hasButtonTarget && document.activeElement === this.buttonTarget
    this.opened = true
    this.render()

    // The button hides with the cut, and focus would drop to <body>.
    if (focused) {
      this.boxTarget.tabIndex = -1
      this.boxTarget.focus({ preventScroll: true })
    }
  }

  // A morph writes the server's markup back: shut, and with no `data-overflowing`.
  // The box keeps its size, so the observer does not fire.
  restore = () => this.render()

  render () {
    if (this.opened) this.element.classList.add(this.openedClass)
    if (this.hasButtonTarget) this.buttonTarget.setAttribute('aria-expanded', Boolean(this.opened))
    this.measure()
  }

  // The fade is in flow under the content once shown, so it counts in the box's
  // scrollHeight: without taking it off, content cut down to just under the
  // maximum height would keep the fade and the button.
  measure () {
    const box = this.boxTarget
    const fade = parseFloat(getComputedStyle(box, '::after').height) || 0
    this.element.toggleAttribute('data-overflowing', box.scrollHeight - fade > box.clientHeight + 1)
  }
}
