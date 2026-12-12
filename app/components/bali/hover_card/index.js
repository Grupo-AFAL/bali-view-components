import { Controller } from '@hotwired/stimulus'
import zIndexFor from '../../../assets/javascripts/bali/utils/z-index.js'
import { topLayerHost } from '../../../assets/javascripts/bali/utils/top-layer.js'
import { optionalPeer } from '../../../assets/javascripts/bali/utils/optional-peer.js'
import { triggeredBeforeMount } from '../../../assets/javascripts/bali/utils/triggered-before-mount.js'
import { focusableIn } from '../../../assets/javascripts/bali/utils/focusable.js'

// Hardcoded instead of letting `dispatch` default to `this.identifier`, so the
// public event names stay put when a host registers this controller under a
// different identifier.
const EVENT_PREFIX = 'bali:hovercard'

const ARROW_SVG = `
<svg width="14" height="8" viewBox="0 0 14 8" fill="none">
  <path d="M14 8L7 8L0 8L7 0L14 8Z" fill="white"/>
  <path d="M7 0.759296L12.8981 7.5L7 7.5L1.10188 7.5L7 0.759296Z" stroke="#1C1817" stroke-opacity="0.2"/>
  <path d="M2.20708 7H11.7911L12.8 8H1.39999L2.20708 7Z" fill="white"/>
</svg>
`

// DaisyUI loading spinner shown while fetching content
const LOADING_SPINNER = `
<div class="hover-card-content flex items-center justify-center p-6">
  <span class="loading loading-spinner loading-md"></span>
</div>
`

/*
  Hovercard controller:
    It generates a hovercard component to show some content
    obtained via a fetch request or template.
*/
export class HovercardController extends Controller {
  static classes = ['content']
  static targets = ['template', 'trigger']
  static values = {
    url: String,
    placement: { type: String, default: 'auto' },
    // Bali::HoverCard::Component#default_fallback_placements fills it for a side placement.
    // Empty means Popper's own default, as it does there.
    fallbackPlacements: Array,
    trigger: { type: String, default: 'mouseenter focus' },
    contentPadding: { type: Boolean, default: true },
    appendTo: { type: String, default: 'body' },
    zIndex: Number,
    arrow: { type: Boolean, default: true }
  }

  async connect () {
    this.contentLoaded = false

    // Use template content, or loading spinner if fetching from URL
    const content = this.getInitialContent()

    const tippyModule = await import('tippy.js').catch(optionalPeer('tippy.js'))
    // Removed during the await, nothing would destroy it; moved, the other connect builds it.
    if (!tippyModule || this.tippy || !this.element.isConnected) return
    const { default: tippy } = tippyModule

    this.tippy = tippy(this.triggerTarget, {
      allowHTML: true,
      arrow: this.arrowValue ? ARROW_SVG : false,
      duration: 100,
      appendTo: this.appendToProp(),
      content,
      placement: this.placementValue,
      popperOptions: this.popperOptions,
      trigger: this.triggerValue,
      interactive: true,
      // tippy's box defaults to `role="tooltip"` around content that holds links, and writes
      // `aria-expanded` on the reference, which is the slot's `<div>`: no role, so nothing reads
      // it. The box is chrome, as in Dropdown; the state goes on the control that opens it.
      role: 'presentation',
      aria: { expanded: false },
      zIndex: this.hasZIndexValue ? this.zIndexValue : zIndexFor('tooltip'),
      onTrigger: this.onTrigger,
      onCreate: this.onCreate,
      onShow: this.onShow,
      onMount: this.onMount,
      onHide: this.onHide
    })

    // A refresh morphs `<body>`, whose server copy has no popper: the open card went, and tippy
    // still had it up. Turbo's morph neither removes nor morphs a permanent node (it has an `id`).
    this.tippy.popper.setAttribute('data-turbo-permanent', '')
    this.element.addEventListener('turbo:morph-element', this.restoreAfterMorph)
    this.triggerTarget.addEventListener('pointerdown', this.onPointerDown)
    this.triggerTarget.addEventListener('click', this.onClick)
    if (this.opensOnClick) {
      this.listenForKeyboard(this.triggerTarget, this.tippy.popper)
      this.opener?.setAttribute('aria-expanded', 'false')
    } else {
      this.triggerTarget.addEventListener('keydown', this.onKeydown)
    }

    // `show()` skips the `onTrigger` that fetches `hover_url`.
    if (triggeredBeforeMount(this.triggerTarget, this.triggerValue)) {
      this.onTrigger()
      this.tippy.show()
    }
  }

  getInitialContent () {
    if (this.hasTemplateTarget) {
      return this.templateTarget.innerHTML
    }

    // Show loading spinner when content will be fetched from URL
    if (this.hasUrlValue && this.urlValue.length > 0) {
      return LOADING_SPINNER
    }

    return ''
  }

  // A modal overlay overrides whatever the call site chose: everything outside
  // its subtree is inert, so a card portaled to <body> is painted under the
  // overlay and stops taking pointer events. See utils/top-layer.js. Popper
  // recomputes its offsets against the new offsetParent, so the move is all
  // tippy needs.
  appendToProp () {
    if (this.appendToValue === 'parent') {
      return element => topLayerHost(element) ?? element.parentNode
    }

    if (this.appendToValue === 'body') {
      return element => topLayerHost(element) ?? document.body
    }

    return element =>
      topLayerHost(element) ?? document.querySelector(this.appendToValue) ?? document.body
  }

  // Merged by name into the `flip` tippy configures, so its `padding` stays.
  get popperOptions () {
    if (this.fallbackPlacementsValue.length === 0) return {}

    return { modifiers: [{ name: 'flip', options: { fallbackPlacements: this.fallbackPlacementsValue } }] }
  }

  disconnect () {
    this.element.removeEventListener('turbo:morph-element', this.restoreAfterMorph)
    this.tippy?.reference.removeEventListener('pointerdown', this.onPointerDown)
    this.tippy?.reference.removeEventListener('click', this.onClick)
    if (this.tippy) this.stopListeningForKeyboard(this.tippy.reference, this.tippy.popper)
    document.removeEventListener('keydown', this.onKeydown)
    if (this.opensOnClick) this.opener?.removeAttribute('aria-expanded')
    this.tippy?.destroy()
    this.tippy = null
  }

  // A hover card closes on its own when the pointer or the focus leaves it; one opened by a
  // click stays up until something closes it, and tippy only does that for a `mousedown` or
  // `touchstart` outside (`hideOnClick`) — the click Enter or Space makes on a button brings
  // neither, so a second card opened from the keyboard stacked on the first (#1664).
  get opensOnClick () {
    return this.triggerValue.split(/\s+/).includes('click')
  }

  // The button or link in the trigger slot, which a card opened by click is a disclosure of.
  // A hover card is no disclosure: focusing its trigger already opens it, and Tab never reaches
  // it, so it says nothing about being expanded. Hidden ones count: a card in a closed modal
  // connects before its button is laid out.
  get opener () {
    return focusableIn(this.triggerTarget, { includeHidden: true })[0]
  }

  // The morph writes the server's attributes back, and the server renders neither `is-active`
  // nor `aria-expanded`.
  restoreAfterMorph = (event) => {
    if (event.target !== this.element) return

    this.element.classList.toggle('is-active', this.tippy.state.isVisible)
    if (this.opensOnClick) this.opener?.setAttribute('aria-expanded', String(this.tippy.state.isVisible))
  }

  listenForKeyboard (...nodes) {
    for (const node of nodes) {
      node.addEventListener('keydown', this.onKeydown)
      node.addEventListener('focusout', this.onFocusOut)
    }
  }

  stopListeningForKeyboard (...nodes) {
    for (const node of nodes) {
      node.removeEventListener('keydown', this.onKeydown)
      node.removeEventListener('focusout', this.onFocusOut)
    }
  }

  // The card hangs at the end of <body>, or of the open <dialog>, far from its trigger: Tab
  // from the trigger skipped it (#1662), and Tab past its last control went on from the end
  // of <body>. Opened from the keyboard, the card takes the focus; Tab past its last control
  // carries on after the trigger, and Shift+Tab before its first goes back to the trigger.
  //
  // A hover card closes on Escape wherever the focus is, since the pointer resting on its trigger
  // keeps it up with the focus anywhere (WCAG 1.4.13), and the focus stays where it is.
  onKeydown = event => {
    if (!this.tippy?.state.isVisible) return

    if (event.key === 'Escape') {
      event.preventDefault()
      // In a modal dialog the key is the card's, not also the dialog's:
      // `keydown.esc->modal#close` sits on an ancestor of the card. Same as Dropdown.
      if (topLayerHost(this.element)) event.stopPropagation()
      this.opensOnClick ? this.close() : this.tippy.hide()
      return
    }
    if (!this.opensOnClick || event.key !== 'Tab' || !this.tippy.popper.contains(event.target)) return

    const focusable = focusableIn(this.tippy.popper)
    // A press on the card's text leaves the focus on tippy's box (`tabindex="-1"`), and from
    // there Shift+Tab went to whatever comes before the card at the end of <body>: the box
    // counts as the card's first stop, as Topbar::Inbox counts its panel.
    if (event.shiftKey && [this.tippy.popper.firstElementChild, focusable[0]].includes(event.target)) {
      event.preventDefault()
      this.close()
    } else if (!event.shiftKey && event.target === focusable.at(-1)) {
      // No preventDefault: the browser's Tab moves on from the trigger, once focus is there.
      this.close()
    }
  }

  // `relatedTarget` is null when the window loses the focus, and the card is still there when
  // it comes back. A press on the card's text focuses tippy's box (`tabindex="-1"`), inside the
  // popper; a press outside is tippy's own `hideOnClick`.
  onFocusOut = event => {
    const to = event.relatedTarget
    if (!to || this.triggerTarget.contains(to) || this.tippy.popper.contains(to)) return

    this.tippy.hide()
  }

  // The trigger target is the slot's wrapper, which takes no focus; what it holds does.
  //
  // `unmount()` and not a fade: the box transitions `visibility`, which stays `visible` until
  // the fade ends, so a Tab from the trigger walked straight back into the closing card when it
  // sits right after the trigger (`append_to: "parent"`) and lost the focus to <body> once it
  // hid. Measured in Chromium.
  close () {
    focusableIn(this.triggerTarget)[0]?.focus()
    this.tippy.unmount()
  }

  focusCard () {
    focusableIn(this.tippy.popper)[0]?.focus()
  }

  // A tap fires pointerdown, then the compatibility `mouseenter` that opens the card,
  // then its own `click` (measured in Chromium). Holding back the click of the tap that
  // found the card closed keeps the card up; the next tap does what the trigger does.
  // Every pointerdown rewrites the mark, so a mouse or pen press clears what a drag left.
  onPointerDown = event => {
    this.tapOpensCard = event.pointerType === 'touch' && !this.tippy.state.isVisible
  }

  // A click from the keyboard or from `el.click()` has `detail` 0 and no pointerdown of
  // its own: any mark it finds was left by an earlier gesture.
  onClick = event => {
    if (this.tapOpensCard && event.detail > 0) event.preventDefault()
  }

  onCreate = instance => {
    // ALWAYS add base wrapper class for arrow/shadow styling
    instance.popper.classList.add('hover-card-tippy-wrapper')

    // THEN add any custom content classes (e.g., DaisyUI menu classes)
    if (this.hasContentClass) {
      instance.popper.classList.add(...this.contentClasses)
    }
  }

  // Enter or Space on a button clicks it with `detail` 0; a pointer's click counts its
  // presses. Hover and focus triggers never get here with a click.
  onTrigger = (_instance, event) => {
    this.openedFromKeyboard = event?.type === 'click' && event.detail === 0

    if (this.hasUrlValue && this.urlValue.length > 0 && !this.contentLoaded) {
      this.loadContent()
    }
  }

  // On the document only while the card is up: from the trigger or the card the key reaches
  // `onKeydown` first, which is what lets it stop at the card inside a modal dialog.
  onShow = () => {
    if (this.opensOnClick) {
      this.opener?.setAttribute('aria-expanded', 'true')
    } else {
      document.addEventListener('keydown', this.onKeydown)
    }
    this.element.classList.add('is-active')
    this.dispatch('show', { prefix: EVENT_PREFIX, detail: { tippy: this.tippy } })
  }

  // `onMount` and not `onShown`: the controls exist and are laid out once the card is mounted,
  // and `onShown` waits for the fade.
  onMount = () => {
    if (this.openedFromKeyboard) this.focusCard()
  }

  onHide = () => {
    if (this.opensOnClick) this.opener?.setAttribute('aria-expanded', 'false')
    document.removeEventListener('keydown', this.onKeydown)
    this.element.classList.remove('is-active')
    this.dispatch('hide', { prefix: EVENT_PREFIX, detail: { tippy: this.tippy } })
  }

  async loadContent () {
    const response = await fetch(this.urlValue)
    let html = await response.text()

    if (this.contentPaddingValue) {
      html = `<div class="hover-card-content">${html}</div>`
    }

    this.tippy?.setContent(html)
    this.contentLoaded = true

    // Opened from the keyboard, the card mounted with only the spinner in it.
    if (this.openedFromKeyboard && this.tippy?.state.isVisible && this.tippy.reference.contains(document.activeElement)) {
      this.focusCard()
    }
  }
}
