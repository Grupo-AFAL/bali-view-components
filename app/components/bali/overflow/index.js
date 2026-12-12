import { Controller } from '@hotwired/stimulus'

// Marks the component `data-overflowing` while the box hides content below it:
// the fade and the button show only then. `open` takes the maximum height away.
export class OverflowController extends Controller {
  static targets = ['box', 'content', 'button']

  openedClass = 'is-open'

  // A frame later: measuring shows or hides the fade, which resizes the box, and doing that
  // inside the callback raised «ResizeObserver loop completed with undelivered notifications»
  // on the window.
  initialize () {
    this.observer = new window.ResizeObserver(() => {
      window.cancelAnimationFrame(this.frame)
      this.frame = window.requestAnimationFrame(() => this.measure())
    })
  }

  connect () {
    this.measure()
    this.element.addEventListener('turbo:morph-element', this.restore)
  }

  disconnect () {
    window.cancelAnimationFrame(this.frame)
    this.element.removeEventListener('turbo:morph-element', this.restore)
  }

  // By target and not once in `connect`: with no `id:` the box's id is new on every render,
  // so a morph replaces the box and its content with new nodes.
  boxTargetConnected (box) { this.observer.observe(box) }
  boxTargetDisconnected (box) { this.observer.unobserve(box) }
  contentTargetConnected (content) { this.observer.observe(content) }
  contentTargetDisconnected (content) { this.observer.unobserve(content) }

  open () {
    const focused = this.hasButtonTarget && document.activeElement === this.buttonTarget
    this.opened = true
    this.render()

    // The button hides with the cut, and focus would drop to <body>.
    if (focused) this.boxTarget.focus({ preventScroll: true })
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
  // maximum height would keep the fade and the button. Hidden, its `height`
  // still computes to 40px.
  measure () {
    if (!this.hasBoxTarget) return

    const box = this.boxTarget
    const after = getComputedStyle(box, '::after')
    const fade = after.display === 'none' ? 0 : parseFloat(after.height) || 0
    this.element.toggleAttribute('data-overflowing', box.scrollHeight - fade > box.clientHeight + 1)
  }
}
