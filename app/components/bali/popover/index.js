import { Controller } from '@hotwired/stimulus'
import zIndexFor from '../../../assets/javascripts/bali/utils/z-index.js'
import { topLayerHost } from '../../../assets/javascripts/bali/utils/top-layer.js'
import { optionalPeer } from '../../../assets/javascripts/bali/utils/optional-peer.js'
import { focusableIn } from '../../../assets/javascripts/bali/utils/focusable.js'
import { PORTALED_POPUPS } from '../../../assets/javascripts/bali/utils/portaled-popups.js'

// Hardcoded, as in HoverCard: the event names stay put under another identifier.
const EVENT_PREFIX = 'bali:popover'

// What a press may still focus while the panel stands over a selection: a field takes the caret.
const TEXT_ENTRY = 'input, textarea, select, [contenteditable]'

const elementOf = node => node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement

/*
  One panel for every trigger whose `aria-controls` names this element, or for an anchor handed
  to `open()` from JavaScript: an element, or a text selection's `Range`.

  tippy positions it and nothing else (`trigger: 'manual'`, as Dropdown's popover mode): every
  way in and out runs through `open()` and `close()`. Its popper is appended to this element, not
  to <body>, so the panel stays inside the host's tree while open: Stimulus actions in it reach
  the host's controllers above it. While closed the panel is parked back here, hidden, so a host
  controller finds its targets in it before it ever opens.
*/
export class PopoverController extends Controller {
  static targets = ['panel']

  connect () {
    this.panel = this.panelTarget
    document.addEventListener('click', this.onDocumentClick, true)
    document.addEventListener('keydown', this.onDocumentKeydown)
    this.element.addEventListener('keydown', this.onKeydown)
    this.element.addEventListener('focusout', this.onFocusOut)
    this.element.addEventListener('mousedown', this.onMousedown)
    this.setup()
  }

  async setup () {
    const tippyModule = await import('tippy.js').catch(optionalPeer('tippy.js'))
    // Removed during the await, nothing would destroy it; moved, the other connect builds it.
    if (!tippyModule || this.tippy || !this.element.isConnected) return
    const { default: tippy } = tippyModule

    this.tippy = tippy(this.element, {
      // Headless: the popper is a bare box the panel moves into, and the panel brings its look.
      render: () => ({ popper: Object.assign(document.createElement('div'), { className: 'popover-positioner' }) }),
      appendTo: () => this.element,
      trigger: 'manual',
      hideOnClick: false,
      interactive: true,
      // With a headless render and an animation, tippy waits for a transition that never comes
      // and never unmounts the popper (tippy.esm.js, `hide`).
      animation: false,
      // The reference is this element, not the trigger: `aria-expanded` is set on the trigger here.
      aria: { content: null, expanded: false },
      offset: [0, 4],
      placement: 'bottom-start',
      zIndex: zIndexFor('dropdown'),
      onShow: this.onShow,
      onMount: this.onMount,
      onHide: this.onHide,
      onHidden: this.onHidden
    })

    if (this.pending) this.open(...this.pending)
    this.pending = null
  }

  disconnect () {
    document.removeEventListener('click', this.onDocumentClick, true)
    document.removeEventListener('keydown', this.onDocumentKeydown)
    this.element.removeEventListener('keydown', this.onKeydown)
    this.element.removeEventListener('focusout', this.onFocusOut)
    this.element.removeEventListener('mousedown', this.onMousedown)
    this.tippy?.destroy()
    this.tippy = null
    this.release(this.anchor)
    this.anchor = null
    if (this.panel.parentElement !== this.element) this.element.append(this.panel)
    this.panel.hidden = true
  }

  get isOpen () {
    return Boolean(this.tippy?.state.isVisible)
  }

  // Opens the panel next to `anchor` (an element or a Range), or moves it there when it is open.
  // `focus` moves the focus into the panel, as a trigger opened from the keyboard does. The same
  // anchor again only places it again. Chromium hands out a new Range on every `selectionchange`,
  // so a selection being dragged out says `opened` once per Range, measured six in one drag.
  open (anchor, { focus = false } = {}) {
    if (!this.tippy) {
      this.pending = [anchor, { focus }]
      return
    }

    const opening = !this.isOpen || anchor !== this.anchor
    if (anchor !== this.anchor) this.release(this.anchor)
    this.anchor = anchor
    this.focusOnMount = focus
    this.tippy.setProps({ getReferenceClientRect: this.rectOf(anchor), popperOptions: { strategy: this.strategy } })
    // Only while open, and not on `document`: Turbo dispatches for every element a refresh morphs
    // and every attribute of each, measured 188 calls on the shared_menu preview, panel closed.
    this.element.addEventListener('turbo:before-morph-element', this.keepOpenThroughMorph)
    if (anchor instanceof window.Element) {
      anchor.setAttribute('aria-expanded', 'true')
      anchor.addEventListener('keydown', this.onKeydown)
      anchor.addEventListener('turbo:before-morph-attribute', this.keepOpenThroughMorph)
    }

    if (this.isOpen) {
      if (focus) this.focusPanel()
    } else {
      this.tippy.show()
    }
    if (opening) this.dispatch('opened', { prefix: EVENT_PREFIX, detail: { anchor } })
  }

  // `reason` reaches `bali:popover:closed`; called as an action (`popover#close`), it is `close`.
  close (reason) {
    this.pending = null
    if (!this.isOpen) return

    this.reason = typeof reason === 'string' ? reason : 'close'
    this.tippy.hide()
  }

  onShow = () => {
    this.panel.hidden = false
    this.tippy.popper.append(this.panel)
  }

  onMount = () => {
    if (this.panel.querySelector('[autofocus]') || this.focusOnMount) this.focusPanel()
  }

  onHide = () => {
    this.focusWasInside = this.panel.contains(document.activeElement)
  }

  // Unmounting took the popper, and the panel in it, out of the page.
  onHidden = () => {
    const { anchor, reason } = this
    this.panel.hidden = true
    this.element.append(this.panel)
    this.release(anchor)
    if (this.focusWasInside && anchor instanceof window.Element && anchor.isConnected) anchor.focus()
    this.anchor = this.reason = this.focusWasInside = null

    this.dispatch('closed', { prefix: EVENT_PREFIX, detail: { anchor, reason: reason ?? 'close' } })
  }

  // `fixed`, so an ancestor's `overflow` does not clip the panel. Not in a modal dialog: Popper
  // takes only `transform` for what makes a box the one `fixed` is placed in, and daisyUI's
  // `.modal-box` does it with `translate` and `scale` — measured, the panel landed 244px right
  // and 256px below its trigger. There it is `absolute` against the modal box, whose overflow
  // applies, as for Dropdown's popper. Asked on every open: a popover rendered in a closed modal
  // connects before the dialog is modal.
  get strategy () {
    return topLayerHost(this.element) ? 'absolute' : 'fixed'
  }

  focusPanel () {
    const target = this.panel.querySelector('[autofocus]') ?? focusableIn(this.panel)[0] ?? this.panel
    // The popper is placed a microtask after it mounts: a scroll now would chase where it was.
    target.focus({ preventScroll: true })
  }

  // A pressed trigger opens the panel at itself, moves it there from another trigger, or closes
  // it when it is its own. Captured, so the panel is open before the trigger's own actions run.
  onDocumentClick = event => {
    const trigger = this.triggerOf(event.target)
    if (trigger) {
      event.preventDefault()
      if (this.isOpen && trigger === this.anchor) {
        this.close('trigger')
      } else {
        // Enter or Space on a button clicks it with `detail` 0.
        this.open(trigger, { focus: event.detail === 0 })
      }
      return
    }

    // Over a selection, a press elsewhere changes the selection, and the host decides from that:
    // the click that ends dragging out a selection would close the panel it just opened.
    if (!this.isOpen || !(this.anchor instanceof window.Element)) return
    if (this.owns(event.target)) return

    this.close('outside')
  }

  // Bound on this element and on the open trigger. The panel hangs where the host rendered the
  // popover, not after its trigger: from the trigger Tab went on to the next one, and from the
  // panel's last control to whatever follows the popover. Tab past its last control carries on
  // after the trigger, and Shift+Tab before its first goes back to it, as in HoverCard.
  onKeydown = event => {
    if (!this.isOpen) return

    if (event.key === 'Escape') {
      event.preventDefault()
      // In a modal dialog the key is the panel's, not also the dialog's, as in Dropdown.
      if (topLayerHost(this.element)) event.stopPropagation()
      this.close('escape')
      return
    }
    if (event.key !== 'Tab' || !(this.anchor instanceof window.Element) || !this.panel.contains(event.target)) return

    const focusable = focusableIn(this.panel)
    if (event.shiftKey && [this.panel, focusable[0]].includes(event.target)) {
      event.preventDefault()
      this.close('focusout')
    } else if (!event.shiftKey && event.target === focusable.at(-1)) {
      // No preventDefault: closing puts the focus on the trigger, and the browser's Tab goes on.
      this.close('focusout')
    }
  }

  // Over a selection nothing has the focus, or the box the words were pressed in does, and Tab
  // went from the words to the next control in the page — a transcript line's own buttons —
  // instead of into the panel.
  onDocumentKeydown = event => {
    if (event.key !== 'Tab' || event.shiftKey || !this.isOpen || this.anchor instanceof window.Element) return

    const active = document.activeElement
    const around = this.anchor.commonAncestorContainer
    if (active && active !== document.body && !(around && active.contains(around))) return

    event.preventDefault()
    this.focusPanel()
  }

  // `relatedTarget` is null when the window loses the focus or the focused control hides. Another
  // of its triggers is about to move the panel there, with the click that focused it.
  onFocusOut = event => {
    if (!this.isOpen || !this.panel.contains(event.target)) return

    const to = event.relatedTarget
    if (!to || this.owns(to) || this.triggerOf(to)) return
    if (this.anchor instanceof window.Element && this.anchor.contains(to)) return

    this.close('focusout')
  }

  // A press on the panel collapses the selection, and the host closes the panel when the
  // selection goes. A press on a `<button>` does not; one on the panel's padding did, measured.
  onMousedown = event => {
    if (this.anchor && !(this.anchor instanceof window.Element) && !event.target.closest(TEXT_ENTRY)) event.preventDefault()
  }

  // A morph writes the server's closed popover over the open one: the panel left behind in a
  // positioner tippy still shows, and `aria-expanded="false"` on the trigger it stands next to.
  // Closed, the next refresh brings both in line, as for Modal's panel.
  keepOpenThroughMorph = event => {
    if (!this.isOpen) return
    if (event.target === this.element) event.preventDefault()
    if (event.target === this.anchor && event.detail.attributeName === 'aria-expanded') event.preventDefault()
  }

  // SlimSelect's list and flatpickr's calendar hang off <body>: a press there, or the focus going
  // into SlimSelect's search box, is still the panel's.
  owns (node) {
    return this.element.contains(node) || Boolean(node?.closest?.(PORTALED_POPUPS))
  }

  triggerOf (node) {
    return node.closest?.(`[aria-controls~="${window.CSS.escape(this.element.id)}"]`)
  }

  release (anchor) {
    this.element.removeEventListener('turbo:before-morph-element', this.keepOpenThroughMorph)
    if (!(anchor instanceof window.Element)) return

    anchor.setAttribute('aria-expanded', 'false')
    anchor.removeEventListener('keydown', this.onKeydown)
    anchor.removeEventListener('turbo:before-morph-attribute', this.keepOpenThroughMorph)
  }

  // An anchor taken out of the page (a stream that drew the rows again) keeps the panel where it
  // was, instead of sending it to the corner. `contextElement` is where Popper looks for the
  // scrolling boxes to follow.
  rectOf (anchor) {
    let last = anchor.getBoundingClientRect()
    const rect = () => {
      if (anchor instanceof window.Element && !anchor.isConnected) return last
      last = anchor.getBoundingClientRect()
      return last
    }
    rect.contextElement = anchor instanceof window.Element ? anchor : anchor.commonAncestorContainer && elementOf(anchor.commonAncestorContainer)

    return rect
  }
}
