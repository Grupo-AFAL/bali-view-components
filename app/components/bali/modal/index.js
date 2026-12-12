import { Controller } from '@hotwired/stimulus'
import { confirmDialog } from '../../../assets/javascripts/bali/confirm/confirm_dialog.js'

// Hardcoded instead of letting `dispatch` default to `this.identifier`, so the
// public event names stay put when a host registers this controller under a
// different identifier. DrawerController overrides it with 'bali:drawer'.
export const MODAL_EVENT_PREFIX = 'bali:modal'

// Only the first `summary` of a `details` takes the focus.
const FOCUSABLE = [
  'button', '[href]', 'input', 'select', 'textarea', 'details > summary:first-of-type',
  '[contenteditable]:not([contenteditable="false"])', 'audio[controls]', 'video[controls]',
  'iframe:not([tabindex="-1"])', '[tabindex]:not([tabindex="-1"])'
].join(', ')

// A field that opens a popup when it takes the focus: flatpickr's, before it mounts (the
// controller sits on the input or on a box around it) and after (its altInput follows the
// original). See `_setInitialFocus`.
const OPENS_ON_FOCUS = '[data-controller~="datepicker"], .flatpickr-input + input'

// What an <input type="submit"> without `data-turbo-submits-with` reads while it sends.
const SUBMITTING_VALUE = '…'

// Size classes matching Modal::Component::SIZES
const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  full: 'max-w-full'
}

/**
 * Loads remote content into a modal window and handles form submission
 *
 * It expects the following structure:
 *
 * <section data-controller="modal">
 *   <a href="http://localhost/customers/new" data-action="modal#open">
 *    Add Customer
 *   </a>
 *   <dialog id="modal-template" class="modal" data-modal-target="template">
 *     <button data-action="modal#submit">Save</button>
 *     <button data-action="modal#close">Cancel</button>
 *   </dialog>
 * </section>
 *
 * The panel is a native `<dialog>` opened with `showModal()`. That is where the
 * top layer, the inertness of the page behind it and the browser's own focus
 * containment come from; what stays hand-written is everything the element does
 * not know about — the remote load, the skeleton, the unsaved-form prompt, and
 * the popups (flatpickr, SlimSelect) that portal themselves out of the panel and
 * have to be brought back into the top layer with it.
 *
 * Events, all dispatched on `document`:
 *   - bali:modal:open     emitted by `open()`, and listened for so a host can
 *                         open the modal without going through a trigger link.
 *                         Carries `detail.id`: when present only the overlay
 *                         whose template target has that id answers, so a page
 *                         with several modals can address one of them.
 *   - bali:modal:success  emitted after a form inside the modal (or drawer) saves
 */
export class ModalController extends Controller {
  static targets = ['template', 'background', 'wrapper', 'content', 'closeBtn']

  // confirmCloseMessage: when set, closing while the form is dirty asks for
  // confirmation first. Emitted by Drawer (default on) and Modal (opt-in).
  //
  // shared: whether this overlay answers an open event that names no overlay.
  // See `setOptionsAndOpenModal`. Subclasses inherit both.
  static values = {
    confirmCloseMessage: String,
    shared: { type: Boolean, default: true }
  }

  // Overridden by DrawerController so the two never answer each other's open event.
  get eventPrefix () {
    return MODAL_EVENT_PREFIX
  }

  // The four hooks DrawerController overrides. Everything else — opening,
  // closing, focus, the confirm-on-close guards and `submit` — is shared, so a
  // fix lands once instead of once per overlay.
  get openClass () {
    return 'modal-open'
  }

  get sizeClasses () {
    return SIZE_CLASSES
  }

  // Attribute the trigger link carries, and the matching key in the options
  // payload of the open event.
  get sizeAttribute () {
    return 'data-modal-size'
  }

  get sizeOptionKey () {
    return 'modalSize'
  }

  connect () {
    this.setupListeners(`${this.eventPrefix}:open`)
  }

  setupListeners = eventName => {
    this._dirty = false

    // Track edits so we can warn before discarding an unsaved form. Only wired
    // when confirm-on-close is configured, so the shared body/main-level
    // controller (no value) stays inert.
    if (this.hasConfirmCloseMessageValue) {
      this.element.addEventListener('input', this._markDirty)
      this.element.addEventListener('change', this._markDirty)
    }

    if (this.hasWrapperTarget) {
      this.wrapperClasses = this.normalizeClass(
        this.wrapperTarget.getAttribute('data-wrapper-class')
      )
    }

    // What a close puts back: the skeleton of a remote panel, the server's content of a local
    // one. Kept current by every morph that reaches the panel (`_takeServerContent`).
    if (this.hasContentTarget) {
      this._serverContent = this.contentTarget.innerHTML
    }

    if (this.hasTemplateTarget) {
      // Capture-phase probe for the popup guard (see _recordPopupState).
      this.element.addEventListener('keydown', this._recordPopupState, true)
    }

    if (this.hasCloseBtnTarget) {
      this.closeBtnTarget.addEventListener('click', this._closeModal)
    }

    document.addEventListener(eventName, this.setOptionsAndOpenModal)
    document.addEventListener('turbo:before-morph-element', this._keepOpenPanelThroughMorph)
    document.addEventListener('turbo:morph', this._reloadFramesOfOpenPanel)
    document.addEventListener('turbo:before-cache', this._closeBeforeCache)

    this._promoteInitiallyOpenOverlay()
  }

  // A snapshot keeps the panel's `open` attribute and nothing of what `showModal()` did:
  // restored, the panel was painted open over a page that was not inert.
  //
  // Only for a visit that replaces the page. A refresh fires this too, with the panel open,
  // and a morph refresh then leaves the panel alone (`_keepOpenPanelThroughMorph`); so do a
  // frame navigation promoted to a visit, which renders nothing, and a history entry with no
  // visit behind it (an anchor). Closing there would close the panel the reader is still using.
  //
  // `currentVisit`, `willRender` and `isPageRefresh` are undocumented Turbo internals (the peer
  // range is `>=8.0.0 <9`); the «Turbo cache» specs in `modal-controller.cy.js` are the tripwire.
  _closeBeforeCache = () => {
    if (!this._panelOpen) return

    const visit = window.Turbo?.navigator?.currentVisit
    if (!visit?.willRender || visit.isPageRefresh) return

    this._closeModal()
  }

  // A page morph must not touch a panel that is currently open.
  //
  // Idiomorph writes every attribute the new node carries and REMOVES every one the old
  // node has that the new one does not. The markup the server sends for an open panel is a
  // CLOSED panel, so a morph strips both `open` and the open class — and stripping `open`
  // from a dialog opened with `showModal()` does not take it out of the top layer. The
  // document stays inert, the UA simply stops painting the panel, and `close()` returns
  // early on a dialog with no `open` attribute: nothing is left that can free the page. It
  // does not even throw.
  //
  // Cancelling the element (rather than `turbo:before-morph-attribute`, which is finer) is
  // what is wanted here: idiomorph stops at the element AND its subtree, and a panel the
  // user has open is live state a morph should be leaving alone anyway. The attribute event
  // would not be enough on its own — the morph also overwrites `class`, which would leave
  // the panel in the top layer without the class that shows it.
  //
  // Listens on `document`, not `this.element`: the panel and the controller element are
  // often different subtrees (the shared body-level overlay), and the event bubbles.
  _keepOpenPanelThroughMorph = event => {
    if (!this.hasTemplateTarget || event.target !== this.templateTarget) return

    this._takeServerContent(event.detail.newElement)
    if (this._panelOpen) event.preventDefault()
  }

  // The content of the server's newest markup for the panel, open or closed, is what a close
  // puts back. Taken at connect only, a local panel went back on every close to the content of
  // the page's first load, losing every refresh since (#1643). Read off the new element: the
  // live panel carries what the widgets inside it mounted, and put back, a date field showed
  // two inputs, flatpickr's stale altInput beside the new one.
  _takeServerContent (newPanel) {
    const content = newPanel?.querySelector(`[data-${this.identifier}-target~="content"]`)
    if (content) this._serverContent = content.innerHTML
  }

  // Turbo reloads a `turbo-frame[src][refresh="morph"]` its refresh meets, and the refresh never
  // meets the ones in an open panel. Not one inside another such frame, which reloads with it:
  // Turbo skips it too (`closestFrameReloadableWithMorphing`).
  _reloadFramesOfOpenPanel = () => {
    if (!this._panelOpen) return

    const reloadable = 'turbo-frame[src][refresh="morph"]'
    this.templateTarget.querySelectorAll(reloadable).forEach(frame => {
      if (!frame.parentElement.closest(reloadable)) frame.reload()
    })
  }

  // The class as well as the attribute: in `_showOverlay`'s fallback, where `showModal()`
  // was unavailable, the class is the only thing holding the panel open.
  get _panelOpen () {
    if (!this.hasTemplateTarget) return false

    return this.templateTarget.open || this.templateTarget.classList.contains(this.openClass)
  }

  // A panel rendered `active:` arrives with the open class already on it and no
  // script in the loop, so nothing has put it in the top layer. Promoting it here
  // is what makes a server-opened overlay behave like a user-opened one: same
  // inertness behind it, same Escape, same handling of the popups inside it, same
  // first focus. Left to `showModal()`, that went to the panel itself, which is
  // the first element in it carrying a tabindex.
  _promoteInitiallyOpenOverlay () {
    if (!this.hasTemplateTarget) return
    if (!this.templateTarget.classList.contains(this.openClass)) return

    // An `autofocus` in the panel takes the focus on page load, before this connects, and
    // leaves no opener to remember; `<body>` hands the close to `_focusAfterClose`.
    this._rememberFocus()
    this.previouslyFocusedElement ||= document.body
    this._showOverlay()
    this.trapFocus()
  }

  disconnect () {
    this.removeListeners(`${this.eventPrefix}:open`)
  }

  removeListeners = eventName => {
    if (this.hasConfirmCloseMessageValue) {
      this.element.removeEventListener('input', this._markDirty)
      this.element.removeEventListener('change', this._markDirty)
    }

    if (this.hasTemplateTarget) {
      this.element.removeEventListener('keydown', this._recordPopupState, true)
    }

    if (this.hasCloseBtnTarget) {
      this.closeBtnTarget.removeEventListener('click', this._closeModal)
    }

    document.removeEventListener(eventName, this.setOptionsAndOpenModal)
    document.removeEventListener('turbo:before-morph-element', this._keepOpenPanelThroughMorph)
    document.removeEventListener('turbo:morph', this._reloadFramesOfOpenPanel)
    document.removeEventListener('turbo:before-cache', this._closeBeforeCache)
  }

  // The panel's listeners live only here: Stimulus connects a target before `connect()` and
  // disconnects it after `disconnect()`. On the template (overlay), not the backdrop, because
  // daisyUI 5's modal-backdrop has z-index: -1 and clicks may never reach it.
  templateTargetConnected (template) {
    template.addEventListener('mousedown', this._onOverlayMousedown)
    template.addEventListener('click', this._onOverlayClick)
    template.addEventListener('cancel', this._onDialogCancel)
  }

  // The argument, not `this.templateTarget`: Stimulus disconnects a target once the scope no
  // longer reaches it (the panel left the page, or `modal` left `data-controller`), and the
  // getter throws there. `handleTabKey` too: on a panel still open it would read the wrapper.
  templateTargetDisconnected (template) {
    template.removeEventListener('mousedown', this._onOverlayMousedown)
    template.removeEventListener('click', this._onOverlayClick)
    template.removeEventListener('cancel', this._onDialogCancel)
    template.removeEventListener('keydown', this.handleTabKey)
  }

  setOptionsAndOpenModal = event => {
    // Only process if this controller has the required targets
    // This allows multiple controllers to exist (e.g., on body and component)
    // but only the one with targets will actually open the modal
    if (!this.hasContentTarget || !this.hasTemplateTarget || !this.hasWrapperTarget) return

    // An addressed event names its overlay. Anything else is a broadcast, and a
    // broadcast is answered by every SHARED overlay on the page — which used to
    // mean every overlay, full stop, on the assumption that a page carries one.
    // The package broke that assumption itself: `Bali::FeedbackWidget` ships its
    // own drawer, so on any page with the widget an ordinary `drawer#open`
    // trigger opened two drawers. Only one of them belongs to the button that
    // then submits, so only that one is closed — and the other stays
    // `showModal()`-ed, which makes the whole document outside it inert. The
    // page looked closed and stopped answering the mouse (#854).
    const { id } = event.detail
    if (id) {
      if (id !== this.templateTarget.id) return
    } else if (!this.sharedValue) {
      return
    }

    this.setOptions(event.detail.options)
    this.openModal(event.detail.content)
  }

  openModal (content) {
    // No panel, nothing to open. The `drawer` instance AppLayout mounts on
    // `<body>` owns no targets — Stimulus scopes the panel's targets to the
    // `<dialog>`'s own controller — so every write below would throw on it (#984).
    if (!this.hasTemplateTarget || !this.hasWrapperTarget || !this.hasContentTarget) return

    // A freshly opened modal starts clean
    this._dirty = false

    this._rememberFocus()

    if (this.wrapperClasses) {
      this.wrapperTarget.classList.add(...this.wrapperClasses)
    }

    // Apply dynamic size class if specified
    const size = this[this.sizeOptionKey]
    if (size && this.sizeClasses[size]) {
      this._applySize(size)
    }

    this._showOverlay()

    // Only replace content if provided - allows showing skeleton first
    if (content !== null && content !== undefined) {
      this.contentTarget.innerHTML = content
    }

    // Runs for the skeleton too. Until it did, focus stayed on the trigger link
    // — a sibling subtree — so for the whole length of the fetch Escape never
    // reached the panel's handler and Tab walked the page behind the overlay.
    this.trapFocus()
  }

  // The element to give the focus back to on close. Only while the focus is still
  // outside the panel: `open()` calls `openModal` twice — once for the skeleton, once
  // for the loaded content — and now that the skeleton pulls the focus in, the second
  // call would otherwise overwrite the trigger with the panel itself.
  _rememberFocus () {
    if (!this.templateTarget.contains(document.activeElement)) {
      this.previouslyFocusedElement = this._focusReturnTarget(document.activeElement)
    }
  }

  // A trigger inside a tippy popper — an item of a `popover: true` menu — is gone by the
  // time the panel closes: the menu shuts as the focus moves into the panel, tippy unmounts
  // the popper, and `.focus()` on a detached item leaves the focus on <body>. The popper's
  // reference, the menu's trigger, is where the reader came from.
  _focusReturnTarget (element) {
    return element?.closest('[data-tippy-root]')?._tippy?.reference || element
  }

  // The overlay element is a real `<dialog>`, and `showModal()` is the whole
  // reason: it paints the panel in the top layer, where no z-index in the
  // document can cover it, and it makes everything outside the panel inert. The
  // open class stays on for both — it is what the stylesheets, the previews and
  // every existing call site read the state from, and it is what keeps a panel
  // rendered `active:` visible in the seconds before Stimulus connects.
  //
  // Idempotent on purpose: `open()` runs this twice per remote open, once for
  // the skeleton and once for the loaded content.
  _showOverlay () {
    if (!this.hasTemplateTarget) return

    const dialog = this.templateTarget
    dialog.classList.add(this.openClass)

    // A snapshot taken with the panel open, one `_closeBeforeCache` leaves alone, restores it
    // with `open` and none of what `showModal()` did: painted, over a page that is not inert.
    // The attribute goes so the line below can promote it; not `close()`, which queues a `close`
    // event that would reach whoever listens (ToastContainer) after the panel is open again.
    if (dialog.open && !dialog.matches(':modal')) dialog.removeAttribute('open')

    if (typeof dialog.showModal !== 'function' || dialog.open) return

    try {
      dialog.showModal()
    } catch {
      // Not connected, or already open from another controller instance. The
      // class alone still shows the panel; it just is not in the top layer.
    }
  }

  // The rescue for a panel that already lost the attribute. `_keepOpenPanelThroughMorph`
  // only covers panels a controller can see at the moment of the morph; this covers the one
  // that is already stranded — in the top layer, unpainted, with a `close()` that returns
  // early and leaves the whole document inert with no way out.
  //
  // Giving the attribute back is enough: measured on a bare `<dialog>`, `close()` with the
  // attribute restored drops `:modal` back to false and `elementFromPoint` over the page
  // returns the page again instead of `HTML`.
  _hideOverlay () {
    if (!this.hasTemplateTarget) return

    const dialog = this.templateTarget
    dialog.classList.remove(this.openClass)

    if (dialog.matches(':modal') && !dialog.open) dialog.setAttribute('open', '')

    if (dialog.open) dialog.close()
  }

  // Swaps the panel's content on an already-open overlay. Deliberately does not
  // touch `_dirty` or `previouslyFocusedElement`: the overlay never closed, so
  // the unsaved-changes state and the element to restore focus to still stand.
  // Focus is re-seated because the nodes that held it were just replaced.
  _replaceContent (content) {
    if (!this.hasContentTarget) return

    this.contentTarget.innerHTML = content
    this.trapFocus()
  }

  _applySize (size) {
    const sizeClass = this.sizeClasses[size]
    if (!sizeClass || !this.hasWrapperTarget) return

    // Remove all size classes first
    Object.values(this.sizeClasses).forEach(cls => {
      this.wrapperTarget.classList.remove(cls)
    })

    // Apply the new size class
    this.wrapperTarget.classList.add(sizeClass)
    this._currentSizeClass = sizeClass
  }

  _restoreDefaultSize () {
    if (this._currentSizeClass && this.hasWrapperTarget) {
      this.wrapperTarget.classList.remove(this._currentSizeClass)
      this._currentSizeClass = null
    }
  }

  trapFocus () {
    if (!this.hasTemplateTarget || !this.hasWrapperTarget) return

    // Idempotent: openModal runs once for the skeleton and again for the loaded
    // content, and the same listener must not stack up.
    //
    // On the dialog, not the panel: a `popover: true` dropdown's menu hangs in the
    // dialog BESIDE the panel, so its Tab never crossed the panel. By the time that
    // Tab reaches the dialog the dropdown has handed the focus back to its trigger,
    // which is what `handleTabKey` compares against (#1269).
    this.templateTarget.removeEventListener('keydown', this.handleTabKey)
    this.templateTarget.addEventListener('keydown', this.handleTabKey)
    this.wrapperTarget.after(this.focusGuard)

    this._setInitialFocus()
  }

  // A Tab out of the last control of an iframe is a keydown in the frame's document, which
  // `handleTabKey` never sees: the browser carried the focus past the panel and out of the
  // dialog, to `<body>` (#1386). The guard is the stop after the panel, and sends the focus
  // round to its first control.
  //
  // `fixed`, out of the flow: in a daisyUI `.modal`, which is a grid, it took a row of its own
  // and moved the box's centre up from 364px to 182px in an 800px window. And a Turbo snapshot
  // taken with the panel open — one `_closeBeforeCache` leaves alone, like the copy a frame
  // navigation promoted to a visit takes as it starts — carries the guard after the wrapper, so
  // the restored page's controller adopts that one rather than add a second, dead one. Not
  // `data-turbo-temporary`: Turbo strips those from the live page on every
  // `turbo:before-cache`, and a refresh morph of a page it has cached fires one with the
  // panel still open.
  get focusGuard () {
    if (!this._focusGuard) {
      const adopted = this.wrapperTarget.nextElementSibling
      this._focusGuard = adopted?.matches('[data-bali-focus-guard]') ? adopted : document.createElement('span')
      this._focusGuard.dataset.baliFocusGuard = ''
      this._focusGuard.className = 'fixed'
      this._focusGuard.tabIndex = 0
      this._focusGuard.addEventListener('focus', this._onFocusGuard)
    }

    return this._focusGuard
  }

  _onFocusGuard = () => {
    if (this._steppingBack) return

    const target = this.focusableElements[0] || this.wrapperTarget
    target.focus()
  }

  // Read on every Tab rather than kept from the open: `openModal` runs right after
  // `innerHTML =`, before the content's controllers connect, and a `popover: true`
  // dropdown connecting there moves its items out of the panel. Kept, the last of
  // them stayed the trap's edge and Tab from the trigger stopped wrapping (#1269).
  //
  // Only what Tab can land on: a closed drawer inside this panel is `inert`, and as
  // the trap's last edge its ✕ let Tab out of the overlay; a disabled Save at the end
  // of a form did the same. `checkVisibility` drops the `input[type=hidden]` of a
  // `form_with` or `button_to`.
  get focusableElements () {
    return [...this.wrapperTarget.querySelectorAll(FOCUSABLE)].filter(element =>
      !element.closest('[inert]') && !element.matches(':disabled') &&
      element.checkVisibility({ visibilityProperty: true })
    )
  }

  // The host's `autofocus` wins. It used to lose: this ran after
  // `autoFocusInput` and ended on the first focusable, which in the shared
  // `#main-modal` is always the standalone ✕ button.
  //
  // With neither — the skeleton phase — focus goes to the panel itself, which
  // is what keeps Escape and Tab inside the overlay while the fetch is in
  // flight. `wrapperTarget` carries tabindex="-1" so it can receive it.
  //
  // The panel too when the first control is a date or time field (`OPENS_ON_FOCUS`). It opened
  // its calendar where the field was at that moment, which in a drawer still sliding in is past
  // the edge of the window: x ≈ 1460 at 1280 px, and at 390 px the page grew to 698 px and
  // took the footer's buttons with it. After a 422 the calendar covered the field's error
  // (#1610). Tab from the panel reaches the field once it is in place.
  _setInitialFocus () {
    const autofocusNode = this.hasContentTarget && this.contentTarget.querySelector('[autofocus]')
    const first = this.focusableElements[0]
    const target = autofocusNode || (first?.closest(OPENS_ON_FOCUS) ? null : first) || this.wrapperTarget

    target.focus()
  }

  handleTabKey = (event) => {
    if (event.key !== 'Tab' || event.defaultPrevented) return

    const focusable = this.focusableElements
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    // Skeleton, or content with nothing focusable: there is nowhere to move to,
    // so hold focus rather than let Tab escape to the page behind the overlay.
    if (!first) {
      event.preventDefault()
      this.wrapperTarget.focus()
      return
    }

    if (event.shiftKey) {
      if (document.activeElement === first) {
        // `.focus()` on an iframe focuses the frame and nothing inside it (#1386). From the guard
        // just past it, this keydown's own default steps back into the frame, onto its last
        // control.
        if (last.localName === 'iframe') {
          this._steppingBack = true
          this.focusGuard.focus()
          this._steppingBack = false
        } else {
          event.preventDefault()
          last.focus()
        }
      }
    } else {
      if (document.activeElement === last) {
        // The same step the other way round: from the panel itself, which comes just before the
        // frame, this keydown's own default steps into the frame, onto its first control.
        if (first.localName === 'iframe') {
          this.wrapperTarget.focus()
        } else {
          event.preventDefault()
          first.focus()
        }
      }
    }
  }

  // `options || {}`: `detail.options` is documented as required, but the
  // package's own reference snippet shipped without it once (#981) — a
  // tolerant contract costs one line.
  setOptions (options) {
    const keys = Object.keys(options || {})
    keys.forEach((key, _i) => {
      this[key] = options[key]
    })
  }

  // Inside-the-panel, however the panel is composed at that moment: the
  // wrapper's subtree, or a popup portaled into the dialog NEXT to it —
  // flatpickr's calendar and SlimSelect's dropdown arrive via `enterTopLayer`,
  // which leaves them carrying `[popover]`; a tippy popper (tooltip, hover card,
  // the menu of a `popover: true` dropdown) portals itself to the top-layer host
  // and is `[data-tippy-root]`. Asking only
  // `wrapperTarget.contains(target)` counted every one of those clicks as a
  // close gesture: with a dirty form, paging the calendar's month asked "are
  // you sure you want to close?" (#1013). Day clicks never showed it only
  // because selecting closes the calendar before the click completes.
  //
  // `composedPath()` and not `contains()`: the path is snapshotted at dispatch,
  // so a target flatpickr detaches mid-gesture (the month arrows redraw the
  // header) still counts as the inside click it was.
  _pointerInsidePanel (event) {
    if (!this.hasWrapperTarget) return false

    return event.composedPath().some(node => {
      if (node === this.wrapperTarget) return true
      if (typeof node.hasAttribute !== 'function') return false

      return node.hasAttribute('popover') || node.hasAttribute('data-tippy-root')
    })
  }

  _onOverlayMousedown = (event) => {
    this._mousedownOnOverlay = this.hasWrapperTarget && !this._pointerInsidePanel(event)
  }

  _onOverlayClick = (event) => {
    // Close only if both mousedown AND click were outside the panel
    if (this._mousedownOnOverlay && this.hasWrapperTarget && !this._pointerInsidePanel(event)) {
      this._closeWithConfirmation()
    }
    this._mousedownOnOverlay = false
  }

  // SlimSelect's list holds nothing the form sends: a pick reaches here as the `change` of
  // its hidden <select>, and typing a search asked to confirm a close that lost nothing.
  // Ignoring every target with no `name` instead would also ignore flatpickr's altInput,
  // whose date reaches the named field only after the close is decided — measured on
  // `drawer/dirty_form`, ✕ then closed a drawer with a typed date without asking.
  _markDirty = ({ target }) => {
    if (target.closest('.ss-content')) return

    this._dirty = true
  }

  // A `<dialog>` answers a close request on its own, and that close knows nothing
  // about the open calendar or the unsaved form. `close()` cancels the keydown for
  // every Escape it sees, so in practice this only runs for a close request that
  // never was a keydown we saw: a platform back gesture, or Escape pressed with the
  // focus on `<body>`. Route it through the same guarded path rather than let the
  // browser discard the form.
  //
  // Not Escape pressed inside an <iframe> in the panel: measured in Chromium and
  // Firefox, same-origin and cross-origin, that keydown stays in the frame's document
  // and this one sees neither the key nor a `cancel`. An embed has to ask for the close,
  // as FeedbackWidget's does with `bali:feedback:close-request`.
  _onDialogCancel = event => {
    // Only the dialog's OWN close request. An `<input type="file">` whose OS
    // picker was dismissed fires `cancel` too, and unlike the dialog's, that
    // one BUBBLES — so backing out of a file selection asked "are you sure you
    // want to close?" (#1013). Declining to pick a file is not a request to
    // close the panel.
    if (event.target !== this.templateTarget) return

    event.preventDefault()
    this._closeWithConfirmation()
  }

  // flatpickr binds its Escape handler on the input itself, and SlimSelect on its
  // combobox and search box, so each closes its popup at the target phase — before
  // our bubble-phase `close()` could see `.flatpickr-calendar.open` or
  // `.ss-content.ss-open`. Sampling here in the capture phase (which runs before the
  // target phase) records whether a popup was open so `close()` can defer to it.
  _recordPopupState = event => {
    if (event.key === 'Escape') {
      this._escapeHadOpenPopup = Boolean(document.querySelector('.flatpickr-calendar.open, .ss-content.ss-open'))
    }
  }

  // Guards the close paths a user drives (Escape, overlay, close button) so an
  // unsaved form is not silently discarded. Never call this from `submit()`: a
  // successful submit must close without prompting.
  _closeWithConfirmation = () => {
    if (this._dirty && this.hasConfirmCloseMessageValue) {
      confirmDialog(this.confirmCloseMessageValue).then(confirmed => {
        if (confirmed) this._closeModal()
      })
    } else {
      this._closeModal()
    }
  }

  _closeModal = () => {
    // Invalidates any open still waiting on its fetch. See `_openSequence`.
    this._openSequence = (this._openSequence || 0) + 1

    // Before the focus restore below: while the dialog is open everything
    // outside it is inert, and `.focus()` on an inert element does nothing.
    this._hideOverlay()

    if (this.wrapperClasses) {
      this.wrapperTarget.classList.remove(...this.wrapperClasses)
    }

    // Restore default size
    this._restoreDefaultSize()

    if (this.hasContentTarget) {
      this.contentTarget.innerHTML = this._serverContent || ''
    }

    // Clean up focus trap. `hasTemplateTarget`, not `templateTarget`: reading the target
    // getter to test for its own absence throws instead of answering false — the same
    // mistake as `this.fooTarget?.bar`, spelled as a condition.
    if (this.hasTemplateTarget) {
      this.templateTarget.removeEventListener('keydown', this.handleTabKey)
    }
    this._focusGuard?.remove()

    // Restore focus to the element that triggered the modal
    if (this.previouslyFocusedElement) {
      this._focusAfterClose(this.previouslyFocusedElement).focus()
      this.previouslyFocusedElement = null
    }
  }

  // A panel the server opened — rendered `active:`, or by an open event no click sent —
  // had only `<body>` to remember, and a trigger can be removed while its panel is open
  // (not by the stream of a submit: that one lands the frame after the close). From
  // `<body>` the next Tab carries on from where the panel sits, the end of
  // AppLayout's `<main>`, and wraps to the top of the page; `<main>`, focusable for the
  // skip link, starts it at the content.
  _focusAfterClose (element) {
    if (element.isConnected && element !== document.body) return element

    return document.querySelector('main') || element
  }

  _buildURL = (path, redirectTo = null) => {
    const url = new URL(path, window.location.origin)
    url.searchParams.set('layout', 'false')

    if (redirectTo) {
      url.searchParams.set('redirect_to', redirectTo)
    }

    return url.toString()
  }

  _extractResponseBodyAndTitle = html => {
    const element = document.createElement('html')
    element.innerHTML = html

    return {
      body: element.querySelector('body'),
      title: element.querySelector('title')?.text
    }
  }

  _replaceBodyAndURL = (html, url) => {
    const { body, title } = this._extractResponseBodyAndTitle(html)

    // The element, not `innerHTML`: <body> carries controllers of its own (AppLayout's
    // `modal drawer`, #1268), and a children-only swap leaves the origin's attributes on it,
    // so the destination's controllers never connect and the origin's stay on.
    document.body.replaceWith(body)
    if (title) document.title = title

    if (window.Turbo) {
      window.Turbo.session.history.push(new URL(url))

      // Makes the Back Button functional.
      //
      // MEASURED, in `cypress/e2e/modal-history.cy.js`: Back returns to the
      // origin page and the JS realm survives it, so this is a Turbo restoration
      // visit rather than a browser reload. It does spend one GET of a page that
      // has not changed — the body was swapped in place, so Turbo never visited
      // the origin away and never cached a snapshot for it, and `action:
      // "restore"` falls back to the network. Closing that would mean calling
      // `Turbo.session.view.cacheSnapshot()`, which is private and not exposed on
      // `window.Turbo`. Accepted as a minor cost on an infrequent path; the spec
      // pins the count so a change that makes it worse fails loudly.
      //
      // It also fires `turbo:load`, so not synchronously: Stimulus hears the swap in the
      // MutationObserver's microtask, queued by `replaceWith` ahead of this one. Called
      // directly, the event reached the outgoing page's controllers and none of the new one's.
      queueMicrotask(() => window.Turbo.session.pageBecameInteractive())
    } else {
      history.pushState({}, '', url)
    }
  }

  /**
   * Public Methods
   */
  // Shared by Modal and Drawer: the only differences are the size attribute the
  // trigger carries and the key it travels under, both of which are hooks.
  open = async (event) => {
    event.preventDefault()
    const target = event.currentTarget

    const wrapperClasses = this.normalizeClass(
      target.getAttribute('data-wrapper-class')
    )
    const redirectTo = target.getAttribute('data-redirect-to')
    const skipRender = Boolean(target.getAttribute('data-skip-render'))
    const extraProps = JSON.parse(target.getAttribute('data-extra-props'))
    const options = {
      wrapperClasses,
      redirectTo,
      skipRender,
      extraProps,
      [this.sizeOptionKey]: target.getAttribute(this.sizeAttribute)
    }

    // Lets a trigger name the overlay it opens on a page carrying several.
    // Absent — the usual case, one shared overlay — the event stays a broadcast.
    const id = target.getAttribute(this.idAttribute) || undefined

    // Now that Escape reaches the panel during the skeleton, closing became
    // possible while the fetch is still in flight — and the arriving content
    // would pop the overlay straight back open. Every close bumps this, so an
    // open whose stamp is stale drops its response on the floor. A close
    // followed by a fresh open bumps it twice, which invalidates this one too:
    // the newer open owns the panel.
    const sequence = this._openSequence = (this._openSequence || 0) + 1

    // Show the overlay immediately with skeleton (content already in template)
    this._dispatchOpen({
      id,
      content: null, // Don't replace content - show existing skeleton
      options
    })

    // Fetch actual content
    const response = await fetch(this._buildURL(target.href))
    const body = await response.text()

    if (sequence !== this._openSequence) return

    if (response.redirected) {
      this._replaceBodyAndURL(body, response.url)
      return
    }

    // Replace skeleton with actual content
    this._dispatchOpen({ id, content: body, options })
  }

  /**
   * Opens an overlay that is already rendered on the page, by name — no fetch.
   * The trigger names it (`data-modal-id` / `data-drawer-id` — see `idAttribute`)
   * and the open event carries `content: null`, which `openModal` reads as "keep
   * the content the server rendered". Inherited unchanged by DrawerController.
   *
   * The id is mandatory. An open event without one is a broadcast, and a
   * broadcast is answered by every shared overlay on the page — the one nobody
   * closes afterwards stays in the top layer and leaves the document inert
   * (#854). The Ruby side raises before emitting a local trigger with no id;
   * this guard covers the hand-written one.
   */
  openLocal = event => {
    event.preventDefault()
    const target = event.currentTarget
    const id = target.getAttribute(this.idAttribute)

    if (!id) {
      console.warn(`${this.identifier}#openLocal ignored: the trigger has no ${this.idAttribute}`)
      return
    }

    const options = { [this.sizeOptionKey]: target.getAttribute(this.sizeAttribute) }
    this._dispatchOpen({ id, content: null, options })
  }

  get idAttribute () {
    return 'data-modal-id'
  }

  // Targets `document` rather than the controller element: the trigger and the
  // overlay are usually different subtrees (often a body-level controller), so a
  // bubbling event from the link never reaches the one holding the targets.
  _dispatchOpen = detail => {
    this.dispatch('open', { prefix: this.eventPrefix, target: document, detail })
  }

  close = event => {
    // Same orphan story as `submit` (#984): with no panel there is nothing to
    // close, and the preventDefault below would swallow a Cancel link's
    // navigation. Leave the event alone.
    if (!this.hasTemplateTarget) return

    // Ignore synthetic keydown events from browser autocomplete selections.
    // When a user selects a browser autocomplete suggestion, some browsers fire
    // a keydown event with key: undefined, which Stimulus may not filter out.
    if (event && event.type === 'keydown' && event.key !== 'Escape') return

    // Let an open flatpickr calendar (or similar popup) consume the Escape
    // first. The popup state is sampled in the capture phase (_recordPopupState)
    // because flatpickr closes its calendar at the target phase, before this
    // bubble-phase handler runs. So the first Escape closes the calendar and
    // only the next one closes the modal/drawer.
    if (event && event.type === 'keydown' && this._escapeHadOpenPopup) {
      this._escapeHadOpenPopup = false

      // The panel is a `<dialog>`, and its own Escape knows nothing about this
      // guard: leaving the keydown alone would let the browser close the whole
      // overlay in the same keystroke that flatpickr used to close its calendar,
      // which is exactly the "first Escape belongs to the calendar" rule gone.
      event.preventDefault()
      return
    }

    if (event) event.preventDefault()
    this._closeWithConfirmation()
  }

  /**
   * submit
   *
   * This action is called when a form within a modal is submitted. There
   * are 3 scenarios we need to handle:
   *
   * 1. When Form is submitted successfully, the server redirects to a new page.
   * 2. When Form has an error, the server returns the form with the errors.
   * 3. When the nearest data-turbo is "true" and the server responds with
   *    text/vnd.turbo-stream.html, the streams are applied to the page and
   *    the modal/drawer closes (on success), enabling partial page updates.
   *
   * On a successful redirect scenario we get a full HTML page and we then proceed
   * to extract the <body> tag from the page and replace the existing body tag.
   *
   * On a error scenario we just replace the modal contents with the response, since we
   * are already only getting the contents inside the modal.
   */
  submit = event => {
    // BEFORE preventDefault, so the browser and Turbo keep the submit. The
    // instance with no panel is the `drawer` one AppLayout mounts on `<body>`: a
    // `submit_group(..., drawer: true)` hardcoded on a full-page form lands its
    // click here, and fetching into a panel that does not exist ate the 422
    // response and left the button dead with its spinner on (#984). Returning
    // degrades it to a working page form.
    if (!this.hasContentTarget || !this.hasTemplateTarget) return

    event.preventDefault()

    // `currentTarget` is the element carrying the action; `target` is whatever was under the
    // pointer, the label <span> or the icon inside the button. A host that calls `submit`
    // itself once the dispatch is over gets `currentTarget` back as null (enjoykitchen, from
    // its payment form's Conekta callback), so the fallback climbs to the button the same way.
    const button = event.currentTarget ?? event.target.closest('button, input[type="submit"]')

    // `button.form` first: a submitter from another form makes FormData throw, and a
    // `form="…"` attribute is how a button outside the form names the one it submits.
    const form = button.form ?? button.closest('form')

    // `reportValidity()` on the FORM, not `checkValidity()` plus a hand-rolled loop.
    //
    // The `event.preventDefault()` above has already cancelled the browser's own
    // interactive validation, so nothing will be reported unless this asks for it — and
    // what used to ask walked `input` only. A `<textarea>` or a `<select>` left empty was
    // validated (`checkValidity()` fires `invalid` on every control) and then reported to
    // nobody: the submit was blocked with no request, no message, no bubble and no focus
    // anywhere. The loop was also wrong in the small: reporting control by control leaves
    // the LAST bubble on screen, not the first invalid field's, which is the one the user
    // is looking for.
    //
    // The form-level call does all of it — validates every control the browser validates,
    // focuses the first invalid one, scrolls to it and shows its message.
    //
    // (The orphan page-level instance used to reach this line too; since #984 it
    // returns before preventDefault, so its validation is the browser's own.)
    //
    // `reportValidity()` reads neither `novalidate` nor `formnovalidate`, which only the
    // interactive validation cancelled above honours; asked anyway, it held back a form that
    // wants the server's errors (#1603).
    const skipValidation = form.noValidate || button.formNoValidate
    if (!skipValidation && !form.reportValidity()) return

    // Built before `_startSubmitting` disables the button: a disabled control never reaches
    // the entry list, the submitter included (measured in Chromium 148 and Firefox 150). A
    // `type="button"`, which is what `Bali::Button` renders by default, is no submitter,
    // and FormData throws if handed one.
    const submitter = button.type === 'submit' ? button : null
    const body = new FormData(form, submitter)
    this._startSubmitting(button)

    // The attribute, not `formAction`, which hands back the page's URL when the button has none.
    const formURL = submitter?.getAttribute('formaction') || form.getAttribute('action')
    // `get` is the one value that changes what goes out: `f.button(formmethod: :delete)` renders
    // `formmethod="post"` plus `_method`, and that POST is what this always sent.
    const sendsWithGet = submitter?.getAttribute('formmethod')?.toLowerCase() === 'get'
    // Turbo's reading of a submitter with Drive off (`elementIsNavigatable`): the nearest
    // `data-turbo` decides, and only the string "true" opts in — `dataset` hands back
    // strings, and `"false"` is truthy. Turbo also asks the form, which would turn off the
    // button-only opt-in identity and ga-apps write on a form without the attribute.
    const enableTurbo = button.closest('[data-turbo]')?.dataset.turbo === 'true'

    // A GET's fields replace the action's own query, as in the browser and in Turbo.
    const url = new URL(this._buildURL(sendsWithGet ? formURL?.split('?')[0] : formURL, this.redirectTo))
    const options = {
      method: sendsWithGet ? 'GET' : 'POST',
      mode: 'same-origin',
      redirect: 'follow',
      credentials: 'include'
    }

    if (sendsWithGet) {
      // Without the form's CSRF token, which in a URL lands in server and proxy logs.
      const csrfParam = document.querySelector('meta[name="csrf-param"]')?.content ?? 'authenticity_token'
      for (const [name, value] of body) {
        if (name !== csrfParam && typeof value === 'string') url.searchParams.append(name, value)
      }
    } else {
      options.body = body
    }

    // Not for a GET, as in Turbo, which asks for streams on one only with `data-turbo-stream`:
    // a stream answer closes the panel the way a save does.
    if (enableTurbo && !sendsWithGet) {
      options.headers = {
        Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml'
      }
    } else {
      options.headers = {
        Accept: 'text/html, application/xhtml+xml'
      }
    }

    // The page's token, as Turbo sends it. The form's own `authenticity_token` is minted for its
    // action and method (`per_form_csrf_tokens`), so a submitter carrying `_method` gets a 422.
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content
    if (csrfToken) options.headers['X-CSRF-Token'] = csrfToken

    let redirected = false
    let redirectURL = null
    let responseOk = null
    let turboStreamResponse = false
    const redirectData = this.extraProps || {}

    fetch(url, options)
      .then(response => {
        redirected = response.redirected
        redirectURL = response.url

        const url = new URL(response.url)
        url.searchParams.forEach((value, key) => {
          redirectData[key] = value
        })

        responseOk = response.ok
        turboStreamResponse = (response.headers.get('Content-Type') || '')
          .includes('text/vnd.turbo-stream.html')
        return response.text()
      })
      .then(responseText => {
        // Always `bali:modal:success`, drawers included: the drawer inherits this
        // method, and one name for "the form inside the overlay saved" is what a
        // host wants to listen for.
        //
        // A GET saved nothing, so it does not say so.
        const dispatchSuccess = () => {
          if (sendsWithGet) return

          this.dispatch('success', { prefix: MODAL_EVENT_PREFIX, target: document, detail: redirectData })
        }

        if (redirected) {
          // A successful submit is not a discard — clear dirty so the close
          // below (and any that follows) does not prompt for confirmation.
          this._dirty = false
          dispatchSuccess()

          if (this.skipRender) {
            this._closeModal()
          } else {
            this._replaceBodyAndURL(responseText, redirectURL)
          }
        } else if (turboStreamResponse && window.Turbo) {
          if (responseOk) { dispatchSuccess() }

          // Apply the streams to the page instead of injecting the raw
          // <turbo-stream> markup as inert HTML. Close only on success: an
          // error stream may re-render the form inside the modal/drawer.
          window.Turbo.renderStreamMessage(responseText)
          if (responseOk) {
            this._dirty = false
            this._closeModal()
          }
        } else {
          if (responseOk) { dispatchSuccess() }

          // Re-render in place rather than re-open. `openModal` resets the dirty
          // flag, and this is the branch a 422 lands in: going through it left
          // the form unprotected exactly when the user had the most typed into
          // it, so the next Escape discarded the failed submit without asking.
          this._replaceContent(responseText)
        }
      })
  }

  /**
   * Put the submit button into its waiting state.
   *
   * This used to be `classList.add('loading')` on the button, which reads like a
   * modifier and is not one: in daisyUI 5 `.loading` IS the spinner. It sets
   * `aspect-ratio: 1`, a width of six selector units and `background-color:
   * currentColor` masked by the spinner SVG, so on the <button> it collapsed the
   * box — measured 66x40 to 34x40 — and painted the button itself as the spinner,
   * with the label still in the box showing through the holes in the mask. That is
   * the letter that was visible under the spinner in #839.
   *
   * So the spinner goes inside as its own element and the button keeps `.btn`. The
   * width is pinned first because the label is what was holding the button open:
   * swapping "Save" for a 20px spinner without pinning resizes the actions row at
   * exactly the moment the user is waiting on it. The height needs no pinning —
   * `.btn` sets it.
   *
   * `loading loading-spinner loading-sm` is the same trio
   * `Bali::Button::Component`'s template writes, and that is deliberate: the
   * documented `@source` globs scan the package's `.erb` and `.rb`, not its `.js`,
   * so a class that only ever appears here would be missing from a host's Tailwind
   * build.
   */
  _startSubmitting (button) {
    button.style.minWidth = `${button.getBoundingClientRect().width}px`
    button.setAttribute('disabled', '')
    button.setAttribute('aria-busy', 'true')

    // An <input type="submit"> holds no children, so a spinner put inside is never painted: it
    // shows the wait in its value, as Turbo's `data-turbo-submits-with` does. The body was built
    // from the real value before this.
    if (button instanceof window.HTMLInputElement) {
      button.value = button.dataset.turboSubmitsWith || SUBMITTING_VALUE
      return
    }

    const spinner = document.createElement('span')
    spinner.className = 'loading loading-spinner loading-sm'

    button.replaceChildren(spinner)
  }

  normalizeClass (classes) {
    if (!classes) return []

    return classes.split(' ')
  }
}
