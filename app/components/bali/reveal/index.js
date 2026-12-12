import { Controller } from '@hotwired/stimulus'

export class RevealController extends Controller {
  static targets = ['item', 'trigger']
  static classes = ['hidden']

  openedClass = 'is-revealed'

  connect () {
    this.class = this.hasHiddenClass ? this.hiddenClass : 'hidden'
    this.element.addEventListener('turbo:before-morph-element', this.matchContent)
    this.element.addEventListener('turbo:morph-element', this.keepChoice)
  }

  disconnect () {
    this.element.removeEventListener('turbo:before-morph-element', this.matchContent)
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

  // Without `id:` the server names the content box at random on every render, and idiomorph
  // replaces a node whose id changed instead of updating it, children and all. The new drawing
  // takes the id the page already has, trigger included; the page itself is left alone, since a
  // later listener can still cancel this morph.
  matchContent = ({ target, detail: { newElement } }) => {
    if (target !== this.element || !newElement) return

    const box = this.element.querySelector(':scope > .reveal-content')
    const drawn = newElement.querySelector(':scope > .reveal-content')
    if (!box?.id || !drawn || box.id === drawn.id) return

    newElement.querySelectorAll(`[aria-controls="${window.CSS.escape(drawn.id)}"]`)
      .forEach(trigger => trigger.setAttribute('aria-controls', box.id))
    drawn.id = box.id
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
