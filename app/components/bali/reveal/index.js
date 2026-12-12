import { Controller } from '@hotwired/stimulus'

export class RevealController extends Controller {
  static targets = ['item', 'trigger']
  static classes = ['hidden']

  openedClass = 'is-revealed'

  connect () {
    this.class = this.hasHiddenClass ? this.hiddenClass : 'hidden'
    this.element.addEventListener('turbo:morph-element', this.keepChoice)
  }

  disconnect () {
    this.element.removeEventListener('turbo:morph-element', this.keepChoice)
  }

  toggle () {
    this.opened ? this.hide() : this.show()
  }

  show () {
    this.choice = true
    this.render()
  }

  hide () {
    const focused = document.activeElement
    this.choice = false
    this.render()

    // A Cancel inside the content hides itself, and focus would drop to <body>.
    if (this.hasTriggerTarget && this.element.contains(focused) && focused.checkVisibility?.() === false) {
      this.triggerTarget.focus()
    }
  }

  // A morph writes the server's `class`, `hidden` and `aria-expanded` back onto these same
  // elements without reconnecting the controller, and the server draws the reveal as it was
  // first asked for, not as the reader left it. One nobody has touched follows the server.
  keepChoice = () => {
    if (this.choice !== undefined) this.render()
  }

  render () {
    this.element.classList.toggle(this.openedClass, this.choice)
    this.itemTargets.forEach(item => item.classList.toggle(this.class, !this.choice))
    this.syncTrigger()
  }

  get opened () {
    return this.element.classList.contains(this.openedClass)
  }

  syncTrigger () {
    if (this.hasTriggerTarget) {
      this.triggerTarget.setAttribute('aria-expanded', this.opened)
    }
  }
}
