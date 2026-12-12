import { Controller } from '@hotwired/stimulus'
import zIndexFor from '../../../assets/javascripts/bali/utils/z-index.js'
import { topLayerHost } from '../../../assets/javascripts/bali/utils/top-layer.js'
import { optionalPeer } from '../../../assets/javascripts/bali/utils/optional-peer.js'
import { PORTALED_POPUPS } from '../../../assets/javascripts/bali/utils/portaled-popups.js'
import { focusableIn } from '../../../assets/javascripts/bali/utils/focusable.js'

// tippy's own `preventOverflow` padding, so both modes stop the same distance from the edge.
const VIEWPORT_PADDING = 5

// The open state of the CSS mode lives in these two classes on the wrapper — see `close()`.
const MARKS = ['dropdown-open', 'dropdown-close']

// How a press ends when it ends in no `click`: a touch that scrolls, a right and a middle click.
const PRESS_ENDS = ['click', 'pointercancel', 'contextmenu', 'auxclick']

// A group of radios is one tab stop: the browser enters it at its checked radio and leaves it
// from any of them, so a control at either end of the panel stands for its whole group.
const sameStop = (node, control) => node === control || (
  node.type === 'radio' && control?.type === 'radio' && node.name !== '' &&
  node.name === control.name && node.form === control.form
)

export class DropdownController extends Controller {
  static targets = ['trigger', 'menu']
  static values = {
    closeOnClick: { type: Boolean, default: true },
    // Portal the menu out of any ancestor whose `overflow` would clip it. The menu is
    // MOVED into the popper, not copied: the element the server rendered is the element
    // the reader operates, so ids, Stimulus targets, `data-turbo-confirm` and every
    // listener already on it survive the trip. `this.menu` is captured at connect, before
    // the move, because a Stimulus target lookup is scoped to the controller element and
    // stops finding it the moment tippy moves the menu into its popper.
    popover: { type: Boolean, default: false },
    placement: { type: String, default: 'bottom-start' }
  }

  connect () {
    this.menu = this.hasMenuTarget ? this.menuTarget : null
    this.menu?.addEventListener('click', this.closeOnItem)

    if (this.closeOnClickValue) {
      document.addEventListener('click', this.handleOutsideClick)
    } else {
      document.addEventListener('focusout', this.handlePopupFocusOut)
      document.addEventListener('pointerdown', this.rememberPress, true)
      for (const end of PRESS_ENDS) document.addEventListener(end, this.forgetPress, true)
    }
    this.listenOn(this.element)
    this.element.addEventListener('turbo:before-morph-element', this.rememberMarks)
    this.element.addEventListener('turbo:morph-element', this.restoreAfterMorph)
    if (this.popoverValue) {
      this.openOnMount = false
      // Ahead of setupPopover's `await`: tippy.js can be a chunk away, and a click in the
      // meantime is the one the reader expects to open the menu.
      this.element.addEventListener('click', this.handleTriggerClick, true)
      this.setupPopover()
    } else if (this.opensOnClick) {
      this.close()
      this.element.addEventListener('mousedown', this.holdTriggerFocus)
      this.element.addEventListener('click', this.handleTriggerClick, true)
    }
  }

  disconnect () {
    if (this.closeOnClickValue) {
      document.removeEventListener('click', this.handleOutsideClick)
    } else {
      document.removeEventListener('focusout', this.handlePopupFocusOut)
      document.removeEventListener('pointerdown', this.rememberPress, true)
      for (const end of PRESS_ENDS) document.removeEventListener(end, this.forgetPress, true)
    }
    this.stopListeningOn(this.element)
    if (this.menu) this.stopListeningOn(this.menu)
    this.menu?.removeEventListener('click', this.closeOnItem)
    this.element.removeEventListener('turbo:before-morph-element', this.rememberMarks)
    this.element.removeEventListener('turbo:morph-element', this.restoreAfterMorph)
    this.element.removeEventListener('mousedown', this.holdTriggerFocus)
    this.element.removeEventListener('click', this.handleTriggerClick, true)
    document.removeEventListener('turbo:before-render', this.keepOpenPanelOutOfMorph)

    // destroy() leaves the menu inside the popper it is about to throw away, so put it
    // back where the server rendered it. Without this, a Turbo Frame re-render that
    // disconnects and reconnects the controller comes back with no panel at all.
    if (this.tippy) {
      const menu = this.servedPanel ?? this.menu
      this.servedPanel = null
      this.tippy.destroy()
      if (menu && !this.element.contains(menu)) {
        menu.classList.add('dropdown-content')
        this.element.appendChild(menu)
      }
      this.tippy = null
    }
  }

  async setupPopover () {
    if (!this.menu || !this.hasTriggerTarget) return

    const tippyModule = await import('tippy.js').catch(optionalPeer('tippy.js'))
    // Removed during the await, nothing would destroy it; moved, the other connect builds it.
    if (!tippyModule || this.tippy || !this.element.isConnected) return
    const { default: tippy } = tippyModule

    // The menu leaves `this.element` from here on, so the handlers bound on the wrapper
    // never see its events. Bound on the menu as well, they do.
    this.listenOn(this.menu)

    // `.dropdown-content` is what kept the panel closed until this line — see
    // Component#content_classes. Inside the popper it would position the panel against
    // the wrong box and hide it outright, since daisyUI's open rules are all descendants
    // of `.dropdown`, which the panel has just stopped being.
    this.menu.classList.remove('dropdown-content')

    // `manual` and `hideOnClick: false` on purpose: tippy is a positioner here, not the
    // thing that decides when the menu is open. Its own `click` trigger has toggle rules of
    // its own that disagree with the controller's — measured, a second click on the trigger
    // left the popper up — and every path in and out of the open state (Enter, Space, the
    // arrows, Escape, a click outside) already runs through `open()` / `close()`, which is
    // also what keeps the two modes behaving alike.
    this.tippy = tippy(this.triggerTarget, {
      content: this.menu,
      // Everything outside a modal `<dialog>` is inert (utils/top-layer.js). A function, so
      // it is asked on every show: a dropdown in a panel rendered closed connects before its
      // dialog is modal.
      appendTo: (reference) => topLayerHost(reference) ?? document.body,
      trigger: 'manual',
      hideOnClick: false,
      interactive: true,
      arrow: false,
      offset: [0, 4],
      placement: this.placementValue,
      zIndex: zIndexFor('dropdown'),
      // tippy's box defaults to `role="tooltip"`, and a menu inside a tooltip is not a
      // thing: read back from Chromium's accessibility tree, the panel came out as
      // `tooltip > menu "Dropdown menu"`. The box is chrome; the roles belong to the list
      // the server rendered. It needs no other aria told to it — tippy leaves
      // `aria-expanded` alone because the trigger already carries one, and skips
      // `aria-describedby` because an interactive popper is not a description.
      role: 'presentation',
      // The popper box stays unstyled: the panel carries its own background, radius,
      // shadow and padding in both modes, so there is one look to maintain, not two.
      onShow: this.onPopoverShow,
      onHide: this.onPopoverHide
    })

    // A refresh morphs `<body>`, and the server's page has no popper in it: the open menu went
    // with it, leaving `dropdown-open` and `aria-expanded="true"` over nothing. Turbo's morph
    // neither removes nor morphs a permanent node, and the popper carries the `id` Turbo also
    // asks of one. A closed popper is not in the page to remove.
    this.tippy.popper.setAttribute('data-turbo-permanent', '')
    document.addEventListener('turbo:before-render', this.keepOpenPanelOutOfMorph)
    this.element.addEventListener('mousedown', this.holdTriggerFocus)
    if (this.openOnMount) this.open()
  }

  // `data-turbo-permanent` is not enough when the open panel has controls with an `id`: a refresh
  // matches ids across all of `<body>`, pulled them into the server's copy of the panel, and
  // dropped the popper they left through Idiomorph's pantry, which asks no node whether it is
  // permanent (Turbo 8.0.23). With that copy out of the page to come, the ids match nothing.
  keepOpenPanelOutOfMorph = ({ detail }) => {
    if (detail.renderMethod !== 'morph' || !this.tippy?.state.isVisible) return

    for (const { id } of [this.menu, ...this.menu.querySelectorAll('[id]')]) {
      if (id) detail.newBody.querySelector(`#${window.CSS.escape(id)}`)?.closest('[data-dropdown-target="menu"]')?.remove()
    }
  }

  // daisyUI's CSS dropdown opens from `:focus-within`, so Tab alone unfolded the menu and the
  // Enter meant to open it closed it (#1231). A click dropdown rests in daisyUI's own
  // `dropdown-close`, which outranks `:focus-within`, and only `open()` takes it out. The
  // hover one keeps focus as its keyboard way in; popover mode never opened on focus.
  //
  // Hover is read off `dropdown-hover` (Component#dropdown_classes) and not off a value: it
  // is the class daisyUI's hover rules read, so the controller and the CSS cannot disagree.
  get opensOnClick () {
    return !this.popoverValue && !this.element.classList.contains('dropdown-hover')
  }

  // Bound on the wrapper rather than on the trigger, because a press and a release do not
  // always land on the same element: the wrapper is the only other thing under the pointer
  // and it is an ancestor, so a click that starts on the trigger and ends a pixel outside
  // it still arrives. Measured in Cypress, where focusing on `mousedown` scrolls the page
  // enough that `mouseup` and `click` retarget from the trigger to the wrapper and a
  // trigger-bound listener never fires at all. In the CSS mode the menu is inside the
  // wrapper, so its clicks — a nested dropdown's included — are let through.
  //
  // Bound in the capture phase so the menu is open before any action on the trigger runs:
  // with `:focus-within` it already was, from the `mousedown`, and the rich text editor's
  // link panel focuses its input from a click action on its trigger.
  //
  // Clicking an open trigger lands here too, on the wrapper: daisyUI gives that trigger
  // `pointer-events: none`.
  handleTriggerClick = (event) => {
    if (this.menu?.contains(event.target)) return
    if (this.popoverValue && !this.tippy) {
      this.openOnMount = !this.openOnMount
      return
    }

    event.preventDefault()
    this.toggle()
  }

  // The wrapper takes no focus, so that press on an open trigger blurred it: `handleFocusOut`
  // closed the menu and the click that followed opened it again.
  holdTriggerFocus = (event) => {
    if (event.target === this.element) event.preventDefault()
  }

  listenOn (node) {
    node.addEventListener('keydown', this.handleKeydown)
    node.addEventListener('focusin', this.handleFocusIn)
    node.addEventListener('focusout', this.handleFocusOut)
  }

  stopListeningOn (node) {
    node.removeEventListener('keydown', this.handleKeydown)
    node.removeEventListener('focusin', this.handleFocusIn)
    node.removeEventListener('focusout', this.handleFocusOut)
  }

  onPopoverShow = () => {
    this.adoptServedPanel()
    this.element.classList.add('dropdown-open')
    this.syncExpanded()
  }

  onPopoverHide = () => {
    this.element.classList.remove('dropdown-open')
    this.syncExpanded()
  }

  /**
   * In the hover dropdown focus is still an open signal — daisyUI unfolds it from
   * `:focus-within` — so `aria-expanded` is synced to it, or the screen reader announces
   * "collapsed" with the menu in plain sight (WCAG 4.1.2). A click dropdown only opens
   * through `open()`, and in popover mode `onPopoverShow`/`onPopoverHide` are in charge.
   */
  handleFocusIn = (event) => {
    if (this.popoverValue) return

    // Focus arriving from outside is the reader coming back, and a hover menu loses its
    // explicit-close mark, or an outside click would leave it shut for the rest of the page's
    // life. Focus arriving from INSIDE is Escape handing the trigger its focus back, and that
    // changes nothing.
    if (!this.opensOnClick && !this.owns(event.relatedTarget)) {
      this.element.classList.remove('dropdown-close')
    }
    this.syncExpanded()
  }

  // A morph writes the server's attributes back without reconnecting the controller: the
  // wrapper's `class` without either mark, the trigger's `aria-expanded="false"`, the panel's
  // `style` without its nudge. A menu closed with Escape, whose trigger keeps the focus,
  // showed again through `:focus-within` with `aria-expanded="false"` (#1663); an open one
  // went back to where daisyUI hangs it, past the edge (#1697). The marks are read before the
  // wrapper is morphed, because after it they are gone.
  rememberMarks = (event) => {
    if (event.target !== this.element) return

    this.marks = MARKS.filter((mark) => this.element.classList.contains(mark))
  }

  // A morph that replaces the focused item leaves the focus on `<body>`, where Escape no longer
  // reaches this menu: that is the focus leaving, and it closes like it.
  restoreAfterMorph = (event) => {
    if (event.target !== this.element) return
    if (this.tippy) {
      this.restorePopoverAfterMorph()
      return
    }
    if (!this.marks) return

    MARKS.forEach((mark) => this.element.classList.toggle(mark, this.marks.includes(mark)))
    this.marks = null
    if (this.element.classList.contains('dropdown-open') && !this.owns(document.activeElement)) {
      this.letGo()
      return
    }
    this.syncExpanded()
    if (this.isOpen) this.keepInViewport()
  }

  // In popover mode the morph puts the server's panel back in the wrapper, where tippy took the
  // first from: shown by `:focus-within` beside the popper, with `aria-expanded="false"`, and
  // with a closed menu the copy came up on the next focus of the trigger. The server's panel
  // waits out of the page for the next show, the last one served winning: an open menu keeps its
  // own, and the focus in it, until then. On show and not on hidden, because a show can cancel
  // the fade-out, and hidden never comes.
  restorePopoverAfterMorph () {
    this.marks = null
    if (this.hasMenuTarget) {
      this.servedPanel = this.menuTarget
      this.servedPanel.remove()
    }
    this.element.classList.toggle('dropdown-open', this.tippy.state.isVisible)
    this.syncExpanded()
  }

  adoptServedPanel () {
    const panel = this.servedPanel
    if (!panel) return

    this.servedPanel = null
    this.stopListeningOn(this.menu)
    this.menu.removeEventListener('click', this.closeOnItem)
    panel.classList.remove('dropdown-content')
    this.menu = panel
    this.listenOn(panel)
    panel.addEventListener('click', this.closeOnItem)
    this.tippy.setContent(panel)
  }

  handleFocusOut = (event) => {
    // Focus can jump BETWEEN children (from the trigger to an item): that is not closing.
    if (event.relatedTarget && this.owns(event.relatedTarget)) return

    this.letGo()
  }

  // A portaled popup counts as this dropdown's own (`owns`), but it hangs outside the wrapper and
  // the menu, where `handleFocusOut` does not listen: with the focus in SlimSelect's search box
  // and `close_on_click: false`, a click outside left the panel open, out of Escape's reach.
  //
  // A press on one of SlimSelect's options, which take no focus, sends the focus to <body> just
  // as a press outside does (measured: `relatedTarget` null for both); where it landed tells
  // them apart. With neither, the window lost the focus (Alt+Tab) and the panel stays.
  //
  // The press is forgotten on the click that ends it, not on a timer: a touch moves the focus
  // only when the finger lifts, 400 ms after `pointerdown` for a 400 ms tap, and before `click`.
  // A touch that scrolls ends in `pointercancel` and no click (PRESS_ENDS); a mouse drag still
  // clicks.
  handlePopupFocusOut = (event) => {
    if (!event.target.closest?.(PORTALED_POPUPS)) return
    const landed = event.relatedTarget ?? this.pressed
    if (landed && !this.owns(landed) && this.isOpen) this.letGo()
  }

  rememberPress = (event) => {
    this.pressed = event.target
  }

  forgetPress = () => {
    this.pressed = null
  }

  letGo () {
    if (this.tippy || this.opensOnClick) {
      this.close()
      return
    }

    // Focus has genuinely left a hover dropdown (or a popover one whose tippy never loaded,
    // which is the CSS dropdown). Drop both marks: `dropdown-close` so that coming back with
    // Tab opens it again, and the `dropdown-open` that Enter or an arrow may have set.
    this.element.classList.remove('dropdown-close', 'dropdown-open')
    this.syncExpanded()
  }

  // `aria-expanded` mirrors daisyUI's own open condition rather than being told what to
  // say, because in the CSS mode daisyUI is the one opening the menu and it does it from
  // four different selectors. Anything that sets the attribute by hand goes stale the first
  // time the menu opens down a path that did not run the setter — which is the WCAG 4.1.2
  // bug this component has already been fixed for twice.
  get isOpen () {
    // `dropdown-open` and not `tippy.state.isVisible`: tippy runs `onShow` BEFORE it flips
    // that flag, so reading it from inside the callback reports the state the menu is
    // leaving. Measured: the popper on screen with `aria-expanded="false"` beside it.
    //
    // A click dropdown is open when `dropdown-open` says so, and only then: a Turbo morph
    // that rewrites `class` takes `dropdown-close` away too, and reading its absence as
    // "open" made the first click after it close a menu nobody could see.
    if (this.tippy || this.opensOnClick) return this.element.classList.contains('dropdown-open')

    const el = this.element
    if (el.classList.contains('dropdown-close')) return false
    if (el.classList.contains('dropdown-open')) return true
    if (el.classList.contains('dropdown-hover') && el.matches(':hover')) return true

    return el.matches(':focus-within')
  }

  syncExpanded () {
    if (!this.hasTriggerTarget) return

    this.triggerTarget.setAttribute('aria-expanded', String(this.isOpen))
  }

  // Everything this dropdown is made of, whichever mode it is in. In popover mode the menu
  // hangs off `<body>`, or off the dialog around the dropdown, rather than off the wrapper,
  // so `this.element.contains` on its own answers "not mine" about this dropdown's own panel.
  // A portaled popup counts too: opening a SlimSelect in a `menu: false` panel closed the
  // panel under its own list, and picking a date closed it as an outside click (#1609).
  owns (node) {
    if (!node) return false

    return this.element.contains(node) || Boolean(this.menu && this.menu.contains(node)) ||
      Boolean(node.closest?.(PORTALED_POPUPS))
  }

  // Only a dropdown that is actually open gets closed: in a hover dropdown `close()` leaves
  // `dropdown-close` behind, which outranks `:hover`, so closing one nobody had opened would
  // stop the pointer from opening it.
  handleOutsideClick = (event) => {
    if (this.owns(event.target)) return
    if (!this.isOpen) return

    this.close()
  }

  // An item that neither leaves the page nor takes the focus — a download with
  // `data-turbo="false"`, a Turbo Stream, a Stimulus action — left the menu open over the page
  // (#1597). `menuitem` exactly: a `menuitemcheckbox` (ColumnSelector, the theme switch) is
  // ticked with the menu open. The focus goes back to the trigger, as after Escape, unless the
  // item already sent it somewhere (a field, an editor). An item of a nested dropdown closes
  // this one too, as a submenu's item closes the whole menu.
  //
  // Not the hover dropdown: `close()` leaves it `dropdown-close`, which outranks `:hover`, and
  // only the focus leaving or coming back takes that mark off — after a click that never moved
  // the focus in, the pointer could not open the menu again.
  closeOnItem = (event) => {
    if (!(this.tippy || this.opensOnClick)) return

    const item = event.target.closest?.('[role="menuitem"]')
    if (!item || item.getAttribute('aria-disabled') === 'true') return

    const focusInMenu = this.menu.contains(document.activeElement)
    this.close()
    if (focusInMenu && this.hasTriggerTarget) this.triggerTarget.focus()
  }

  handleKeydown = (event) => {
    // keydown BUBBLES and a dropdown can contain others (the ⋯ of the DataTable toolbar):
    // without this guard the same key was processed by both controllers, so a single arrow
    // skipped two items and an Escape inside the inner dropdown closed the whole container.
    if (this.fromNestedDropdown(event.target)) return

    const isOpen = this.isOpen

    switch (event.key) {
      case 'Escape':
        if (isOpen) {
          event.preventDefault()
          // In a modal dialog this key is the menu's, not also the dialog's:
          // `keydown.esc->modal#close` (and `drawer#close`) cannot read `defaultPrevented`
          // instead, because SlimSelect cancels every Escape, open or not. Outside one,
          // ancestors still see it.
          if (topLayerHost(this.element)) event.stopPropagation()
          this.close()
          // `?.` cannot guard a Stimulus target: the getter throws rather than returning
          // undefined. This file already asks `hasTriggerTarget` at setupPopover and
          // syncExpanded — Escape has to ask too, or a dropdown rendered without a trigger
          // slot throws on Escape instead of just closing.
          if (this.hasTriggerTarget) this.triggerTarget.focus()
        }
        break
      case 'ArrowDown':
        // Inside a field the arrows belong to the field: they move the caret or selection.
        if (this.fromFormControl(event.target)) break
        event.preventDefault()
        // Unconditionally, even when the menu is already on screen: a hover menu that
        // `:hover` or `:focus-within` opened has no `dropdown-open` on the wrapper, and that
        // class is how the rest of the package tells an explicitly-opened dropdown from one
        // merely shown — `toolbar_overflow_controller` closes exactly those before folding a
        // control into the ⋯.
        this.open()
        this.focusNextItem()
        break
      case 'ArrowUp':
        if (this.fromFormControl(event.target)) break
        event.preventDefault()
        this.open()
        this.focusPreviousItem()
        break
      case 'Enter':
      case ' ':
        // Opens and steps in, like ArrowDown — the menu button of the WAI-ARIA APG. A toggle
        // here closed whatever `:focus-within` had opened under the very key meant to open it.
        if (this.triggerFocused) {
          event.preventDefault()
          this.open()
          this.focusNextItem()
        }
        break
      case 'Tab':
        // The popper hangs at the end of `<body>`, or of the open `<dialog>`, far from its
        // trigger: Tab from its last item left the document and Shift+Tab from its first
        // landed on whatever comes before it there. From the trigger, the browser's own Tab
        // carries on in the trigger's place.
        if (!this.tippy) break
        if (this.menu.getAttribute('role') !== 'menu') {
          this.tabThroughPanel(event)
        } else if (this.menu.contains(event.target)) {
          this.tabOut()
        }
        break
    }
  }

  // A panel of controls (`menu: false`) is no menu, where Tab leaves: Tab walks it as if it sat
  // right after its trigger, which is where the CSS mode has it. Closing on any Tab, a form in
  // the panel could not be filled from the keyboard, and Tab from the trigger went past it.
  tabThroughPanel (event) {
    const controls = focusableIn(this.menu)
    const [first, last] = [controls[0], controls.at(-1)]

    if (event.target === this.triggerTarget) {
      if (event.shiftKey || !this.isOpen || controls.length === 0) return
      event.preventDefault()
      ;(controls.find((control) => control.checked && sameStop(control, first)) ?? first).focus()
    } else if (event.shiftKey && (event.target === this.menu || sameStop(event.target, first))) {
      event.preventDefault()
      this.triggerTarget.focus()
    } else if (!event.shiftKey && sameStop(event.target, last)) {
      this.tabOut()
    }
  }

  // `unmount()` and not the fade: the box stays `visibility: visible` until the fade ends, and
  // the browser's Tab from the trigger walked into the closing panel wherever it is the next
  // stop — a panel ends `<body>` — and on to `<body>` when it hid. Measured in Chromium.
  tabOut () {
    this.tippy.unmount()
    this.triggerTarget.focus()
  }

  get triggerFocused () {
    return this.hasTriggerTarget && document.activeElement === this.triggerTarget
  }

  // Was the event born in a dropdown NESTED inside this one? Then it belongs to the inner
  // one. Hand-written markup with no `.dropdown` around it still works: `closest` returns
  // null.
  fromNestedDropdown (target) {
    const nearest = target?.closest?.('.dropdown')

    return Boolean(nearest) && nearest !== this.element && this.owns(nearest)
  }

  // A field that IS a menuitem is walked like any other item, by the same `[role^="menuitem"]`
  // as `getMenuItems`: the DataTable column selector's checkboxes
  // (`column_selector/component.html.erb`).
  fromFormControl (target) {
    return Boolean(target?.closest?.('input:not([role^="menuitem"]), textarea, select'))
  }

  toggle () {
    if (this.isOpen) {
      this.close()
    } else {
      this.open()
    }
  }

  open () {
    if (this.tippy) {
      this.tippy.show()
      return
    }

    this.element.classList.remove('dropdown-close')
    this.element.classList.add('dropdown-open')
    this.keepInViewport()
    this.syncExpanded()
  }

  // daisyUI anchors the panel to one edge of the trigger and never looks at the screen: the
  // page ⋯, `align: :end`, wraps to the left of a 390px phone and opened at x = −104 (#1231).
  // Popover mode has Popper for that; this is the same nudge. Read from the centre and the
  // layout width because the opening `scale` (.95 around the top centre) is still running.
  //
  // Only for menus that open above or below: one opening sideways (`dropdown-left`/`-right`,
  // the classes daisyUI positions it by) would be pushed over its own trigger.
  keepInViewport () {
    if (!this.menu) return

    this.menu.style.transform = ''
    if (!this.menu.offsetWidth) return
    if (this.element.matches('.dropdown-left, .dropdown-right')) return

    const { left, right } = this.menu.getBoundingClientRect()
    const centre = (left + right) / 2
    const half = this.menu.offsetWidth / 2
    const visible = this.visibleBounds()
    const spillLeft = visible.left + VIEWPORT_PADDING - (centre - half)
    const spillRight = centre + half - (visible.right - VIEWPORT_PADDING)
    const shift = spillLeft > 0 ? spillLeft : -Math.max(spillRight, 0)

    if (shift) this.menu.style.transform = `translateX(${shift}px)`
  }

  // The viewport, narrowed to the nearest ancestor that clips or scrolls. Under AppLayout that
  // is `<main>`, and its classic scrollbar is width the document still counts: measured in
  // Chrome at 390px, `main.clientWidth` 375 against a document of 390, so a panel stopped at
  // the document's edge made `<main>` scroll 10px sideways (#1697).
  visibleBounds () {
    const right = document.documentElement.clientWidth

    for (let node = this.element.parentElement; node && node !== document.body; node = node.parentElement) {
      // An inline element clips nothing whatever its `overflow` (`truncate` on a `<span>`), and
      // its `clientWidth` is 0.
      if (node.clientWidth && window.getComputedStyle(node).overflowX !== 'visible') {
        const left = node.getBoundingClientRect().left + node.clientLeft
        return { left: Math.max(0, left), right: Math.min(right, left + node.clientWidth) }
      }
    }

    return { left: 0, right }
  }

  // `dropdown-close` is daisyUI's own escape hatch and the only thing that makes Escape
  // stick: every one of its open rules is written `.dropdown:not(.dropdown-close)…`,
  // `:focus-within` included. Without it, closing and then handing focus back to the
  // trigger — which is what Escape is supposed to do — re-opened the menu on the same
  // frame, so Escape looked like it did nothing at all. Measured before the fix: after
  // Escape, `aria-expanded="true"` with the menu still on screen.
  //
  // The old `close()` blurred instead, which does close it, at the price of dropping the
  // reader's place on the page entirely.
  close () {
    if (this.tippy) {
      this.tippy.hide()
      return
    }

    this.element.classList.remove('dropdown-open')
    this.element.classList.add('dropdown-close')
    this.syncExpanded()
  }

  focusNextItem () {
    const items = this.getMenuItems()
    if (items.length === 0) return

    const currentIndex = items.indexOf(document.activeElement)
    const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0
    items[nextIndex]?.focus()
  }

  focusPreviousItem () {
    const items = this.getMenuItems()
    if (items.length === 0) return

    const currentIndex = items.indexOf(document.activeElement)
    const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1
    items[prevIndex]?.focus()
  }

  getMenuItems () {
    if (!this.menu) return []

    return Array.from(this.menu.querySelectorAll('[role^="menuitem"]'))
  }
}
