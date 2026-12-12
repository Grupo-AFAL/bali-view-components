import { ModalController } from '../modal/index.js'

// Hardcoded instead of letting `dispatch` default to `this.identifier`, so the
// public event name stays put when a host registers this controller under a
// different identifier.
const EVENT_PREFIX = 'bali:drawer'

// Size classes matching Drawer::Component::SIZES
const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-full'
}

const DEFAULT_SIZE = 'md'

// Read by `toast_container/index.css`: a top toast stack that joins this dialog
// starts below the header instead of over its close button (#1673).
const HEADER_HEIGHT = '--bali-drawer-header-height'

// Everything the drawer does beyond naming its own open class, size map and
// data attributes, and keeping its closed panel inert, is inherited: opening,
// closing, the focus trap, the confirm-on-close guards (flatpickr included) and
// `submit`. The two overlays used to carry near-identical copies of all of it,
// which is why the same bug had to be fixed twice.
export class DrawerController extends ModalController {
  // Splits `bali:drawer:open` off `bali:modal:open` so a page carrying both
  // overlays does not open them at once. `bali:modal:success` is deliberately
  // NOT split — see the note on `submit` in ModalController.
  get eventPrefix () {
    return EVENT_PREFIX
  }

  get openClass () {
    return 'drawer-open'
  }

  get sizeClasses () {
    return SIZE_CLASSES
  }

  get sizeAttribute () {
    return 'data-drawer-size'
  }

  get sizeOptionKey () {
    return 'drawerSize'
  }

  get idAttribute () {
    return 'data-drawer-id'
  }

  connect () {
    this.setupListeners(`${this.eventPrefix}:open`)

    // Store the default size class from the panel
    this._defaultSizeClass = SIZE_CLASSES[DEFAULT_SIZE]
  }

  disconnect () {
    super.disconnect()
    this._headerObserver?.disconnect()
  }

  // From each open and not once at connect: a morph of the closed drawer strips the
  // inline property and leaves the header's size alone, so an observer set up earlier
  // never writes it back. Observed, not measured: a title that wraps when the window
  // narrows makes the header taller while the drawer is open.
  _observeHeader () {
    this._headerObserver?.disconnect()
    if (!this.hasTemplateTarget || !this.hasWrapperTarget) return

    const header = this.wrapperTarget.querySelector(':scope > .drawer-header')
    if (!header) return

    const dialog = this.templateTarget
    this._headerObserver = new window.ResizeObserver(() => {
      dialog.style.setProperty(HEADER_HEIGHT, `${header.offsetHeight}px`)
    })
    this._headerObserver.observe(header)
  }

  // The modal is `display: none` once closed; the drawer stays rendered so it can slide,
  // and `inert` (from the server too, see component.rb) is what keeps it out of reach.
  // Lifted before `showModal()` and `trapFocus`: an inert control cannot take the focus.
  _showOverlay () {
    if (this.hasTemplateTarget) this.templateTarget.inert = false
    super._showOverlay()
    this._observeHeader()
  }

  _hideOverlay () {
    super._hideOverlay()
    if (this.hasTemplateTarget) this.templateTarget.inert = true
  }

  // Unlike the modal, whose panel has no width of its own, the drawer panel
  // renders with a default size class that has to come back when a sized open
  // is closed.
  _restoreDefaultSize () {
    if (this._currentSizeClass && this.hasWrapperTarget) {
      this.wrapperTarget.classList.remove(this._currentSizeClass)
      this.wrapperTarget.classList.add(this._defaultSizeClass)
      this._currentSizeClass = null
    }
  }
}
