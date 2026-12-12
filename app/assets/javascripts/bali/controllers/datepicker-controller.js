import { Controller } from '@hotwired/stimulus'
import { topLayerHost, enterTopLayer, leaveTopLayer } from '../utils/top-layer.js'
import { optionalPeer } from '../utils/optional-peer.js'
import { commonJs } from '../utils/common-js.js'

/**
 * Datepicker Controller
 * Uses the flatpickr library to render a Date Picker
 * https://flatpickr.js.org/
 *
 * How to use:
 *
 * <input type="text" data-controller="datepicker">
 *
 * Default language: Spanish
 */
export class DatepickerController extends Controller {
  static targets = ['appendTo']
  static values = {
    enableTime: { type: Boolean, default: false },
    noCalendar: { type: Boolean, default: false },
    enableSeconds: { type: Boolean, default: false },
    disableWeekends: { type: Boolean, default: false },
    time24hr: { type: Boolean, default: false },
    // Every Bali call site emits this from I18n.locale. The default only applies
    // to a host wiring the controller by hand, and for a library that default has
    // to be the neutral one — it used to be 'es', so an English app that forgot
    // the attribute got a Spanish calendar.
    locale: { type: String, default: 'en' },
    defaultDate: String,
    defaultDates: Array,
    disabledDates: Array,
    minDate: String,
    maxDate: String,
    minTime: String,
    maxTime: String,
    altInputClass: String,
    period: String,
    mode: { type: String, default: 'single' },
    altInput: { type: Boolean, default: true },
    allowInput: { type: Boolean, default: true },
    altFormat: String,
    static: { type: Boolean, default: false }
  }

  async connect () {
    const flatpickrModule = await import('flatpickr').catch(optionalPeer('flatpickr'))
    if (!flatpickrModule) return
    const locale = await this.setLocale(this.localeValue)

    // disconnect() can land during these awaits with nothing to destroy, and an instance mounted
    // on a detached field ends up in Turbo's snapshot, dead beside the next one (#1415).
    if (!this.element.isConnected) return
    const { default: flatpickr } = flatpickrModule

    const input =
      this.element.nodeName === 'INPUT'
        ? this.element
        : this.element.querySelector('input')

    const options = {
      altInput: this.altInputValue,
      altFormat: this.altFormat(),
      dateFormat: this.dateFormat(),
      enableTime: this.enableTimeValue,
      noCalendar: this.noCalendarValue,
      enableSeconds: this.enableSecondsValue,
      time_24hr: this.time24hrValue,
      locale,
      defaultDate: this.defaultDates(),
      minDate: this.minDateValue,
      maxDate: this.maxDateValue,
      minTime: this.minTimeValue,
      maxTime: this.maxTimeValue,
      // this is necessary because `altInputClass` option does not inherit the original classes
      altInputClass: `input ${this.altInputClassValue}`,
      mode: this.modeValue,
      disable: this.disableWeekendsValue ? [this.isWeekend, ...this.disabledDatesValue] : this.disabledDatesValue,
      allowInput: this.allowInputValue,
      allowInvalidPreload: this.preloadsOneDate(flatpickr.parseDate, this.defaultDates() || input.value),
      static: this.staticValue,
      onOpen: [this.joinTopLayer],
      onClose: [this.quitTopLayer]
    }
    if (this.hasAppendToTarget) options.appendTo = this.appendToTarget

    // Read before flatpickr turns the field into `type=hidden` behind its altInput, which drops
    // the focus. The focus can come before flatpickr listens: `autofocus`, or, in a build with
    // code splitting, a click while flatpickr is still a chunk away.
    const focusedBeforeMount = input === document.activeElement

    this.flatpickr = flatpickr(input, options)
    this.renderedValue = input.value
    this.keepRenderedDate()
    // On a phone the field is flatpickr's native `mobileInput`, whose own `min`/`max` made the
    // saved date invalid and blocked the form. The saved date becomes the bound instead, so the
    // native picker still offers nothing beyond it.
    const native = this.flatpickr.mobileInput
    if (native?.validity.rangeUnderflow) native.min = native.value
    if (native?.validity.rangeOverflow) native.max = native.value
    // Kept: by `disconnect` the field may have left its form.
    this.form = input.form
    this.form?.addEventListener('reset', this.restoreRenderedDate)
    this.forwardAccessibleName(input)
    // flatpickr's own keydown handler skips Escape while allowInput is on and
    // focus is in the input (allowKeydown gate), leaving the calendar stuck open.
    this.flatpickr._input?.addEventListener('keydown', this.closeOnEscape)

    if (focusedBeforeMount) {
      this.flatpickr._input.focus()
      this.flatpickr.open()
    }
  }

  // With `altInput` on — the default — flatpickr builds a brand new input, copies
  // only the placeholder, disabled, required and tabIndex across, and turns the
  // original into `type="hidden"`. On a phone user agent, in `single` mode with no
  // `disable` list, it hides the altInput too and puts a native `mobileInput`
  // (date, datetime-local or time) in front of the user, carrying the placeholder,
  // disabled and required and nothing aria. Everything that named the original
  // therefore stops applying to the field the user actually types into: the
  // `<label for>` now points at a hidden element, and so do `aria-describedby`
  // and `aria-invalid`. Carry them over by hand.
  forwardAccessibleName (input) {
    const field = this.flatpickr?.mobileInput || this.flatpickr?.altInput
    if (!field || !input) return

    // Rails derives the id off the method name, so a filter bound to a Ransack
    // param carries brackets: `q[released_at_gteq]`. Those need escaping before
    // they go anywhere near a selector.
    const selector = input.id && `label[for="${window.CSS.escape(input.id)}"]`
    const label = selector && document.querySelector(selector)

    if (label?.id) {
      field.setAttribute('aria-labelledby', label.id)
    } else if (input.getAttribute('aria-label')) {
      field.setAttribute('aria-label', input.getAttribute('aria-label'))
    } else if (input.getAttribute('aria-labelledby')) {
      field.setAttribute('aria-labelledby', input.getAttribute('aria-labelledby'))
    }

    for (const attribute of ['aria-describedby', 'aria-invalid']) {
      const value = input.getAttribute(attribute)
      if (value) field.setAttribute(attribute, value)
    }
  }

  closeOnEscape = event => {
    if (event.key === 'Escape' && this.flatpickr?.isOpen) this.flatpickr.close()
  }

  // flatpickr portals the calendar to <body>, which a modal overlay both covers
  // and renders inert — see utils/top-layer.js for the hit-test that measured it.
  // Runs after flatpickr has positioned the calendar, and the coordinates it
  // wrote survive the move because they are document-relative and the top layer
  // resolves against the initial containing block.
  //
  // Left alone when `static` puts the calendar in flow next to the input, and
  // when the call site named its own container with an `appendTo` target: both
  // are a decision about where the calendar lives that this should not override.
  joinTopLayer = () => {
    const calendar = this.flatpickr?.calendarContainer
    if (!calendar || this.staticValue || this.hasAppendToTarget) return

    const host = topLayerHost(this.element)
    if (host) enterTopLayer(calendar, host)
  }

  quitTopLayer = () => {
    leaveTopLayer(this.flatpickr?.calendarContainer)
  }

  // One entry per locale this gem ships translations for. The branch this
  // replaces had no table: it returned Spanish for EVERY code that was not
  // 'en', so a host on `fr` rendered a Spanish calendar and nothing said so.
  // Unknown codes now get flatpickr's built-in English.
  //
  // Static specifiers on purpose. `import(`…/${code}.js`)` would cover all 67
  // flatpickr locales in one line, but esbuild cannot bundle a computed
  // specifier, and importing `l10n/index.js` to index it pulls the whole 100 kB
  // table into every host's bundle to serve locales this gem has no strings for.
  // A host that needs another one calls flatpickr.localize() itself; Ruby still
  // splits its ranges on " to " (Bali::Types::DateRangeValue::SEPARATORS).
  //
  // Bali::Types::DateRangeValue::SEPARATORS splits a range on the `rangeSeparator`
  // of the locale picked here, by the same language prefix: a locale added here
  // is added there.
  static LOCALES = {
    es: () =>
      import('flatpickr/dist/l10n/es.js')
        .catch(optionalPeer('flatpickr'))
        .then(m => commonJs(m, 'Spanish')?.Spanish)
  }

  async setLocale (countryCode) {
    const code = String(countryCode || 'en').toLowerCase().split(/[-_]/)[0]
    const load = DatepickerController.LOCALES[code]

    return load ? await load() : 'default'
  }

  clear () {
    this.flatpickr.clear()
  }

  disconnect () {
    clearTimeout(this.restoreTimer)
    this.form?.removeEventListener('reset', this.restoreRenderedDate)
    this.flatpickr?._input?.removeEventListener('keydown', this.closeOnEscape)
    this.flatpickr?.destroy()
  }

  // `reset()` leaves a hidden input alone, and behind its altInput flatpickr's field is one: a GET
  // filter that submit-on-change resets as Turbo caches it came back from Back with the date just
  // picked. The field is put back at once, since Turbo clones it a tick later and mounts the next
  // flatpickr from it; what flatpickr shows follows once the form has reset, unless the page has
  // gone by then. A date a host writes right after its own `reset()` is replaced a tick later.
  restoreRenderedDate = () => {
    this.flatpickr.input.value = this.renderedValue
    this.restoreTimer = setTimeout(() => {
      this.flatpickr.setDate(this.renderedValue, false)
      // A value flatpickr cannot read stays in the field as rendered, as it does when mounting.
      this.flatpickr.input.value = this.renderedValue
    })
  }

  // flatpickr drops a preloaded date outside `minDate`/`maxDate` or on a `disable` day, so a
  // saved date before today's `min_date` showed an empty field over a hidden one that still
  // submitted it. `allowInvalidPreload` keeps it, but also keeps a value it cannot parse, and
  // then throws while mounting: only a single date that parses gets it.
  preloadsOneDate (parse, value) {
    if (this.modeValue !== 'single' || typeof value !== 'string' || !value) return false

    return parse(value, this.dateFormat()) instanceof Date
  }

  // flatpickr runs `setDate` itself on the field's text whenever it loses focus or takes Enter,
  // and with `allowInvalidPreload` off that empties a saved date it kept while mounting. Left on,
  // it would let any typed date past `minDate`/`maxDate`. So each `setDate` gets it only for the
  // date the field was rendered with. Copied: flatpickr sets the hours of its own Date in place.
  keepRenderedDate () {
    const instance = this.flatpickr
    const selected = this.modeValue === 'single' && instance.selectedDates[0]
    instance.config.allowInvalidPreload = false
    if (!selected) return

    const rendered = new Date(selected)
    const setDate = instance.setDate
    instance.setDate = (date, triggerChange, format = instance.config.dateFormat) => {
      instance.config.allowInvalidPreload =
        date instanceof Date ? date.getTime() === rendered.getTime() : date === instance.formatDate(rendered, format)
      try {
        return setDate(date, triggerChange, format)
      } finally {
        instance.config.allowInvalidPreload = false
      }
    }
  }

  defaultDates () {
    if (this.modeValue === 'range' && this.hasDefaultDatesValue) {
      return this.defaultDatesValue
    } else {
      return this.defaultDateValue
    }
  }

  altFormat () {
    if (this.hasAltFormatValue) return this.altFormatValue

    let format = ''

    if (this.noCalendarValue || this.enableTimeValue) {
      if (this.enableSecondsValue) {
        format = this.time24hrValue ? 'H:i:S' : 'h:i:S K'
      } else {
        format = this.time24hrValue ? 'H:i' : 'h:i K'
      }
    }

    if (!this.noCalendarValue) {
      format = `d/m/Y ${format}`.trim()
    }

    return format
  }

  dateFormat () {
    // Bali::FilterForm::WholeDayCasting reads a Filters value in either format as the whole day
    // (BARE_DATE) or minute (BARE_MINUTE) it names, counting on the panel's picker to write
    // seconds as 00.
    let format = 'Y-m-d'

    if (this.noCalendarValue || this.enableTimeValue) {
      format = `${format} H:i:S`
    }

    return format
  }

  nextDate () {
    this.stepDate(1)
  }

  previousDate () {
    this.stepDate(-1)
  }

  // `setDate` gets its `triggerChange`, which flatpickr defaults to false: without it the input
  // gets no `change`, and a `submit-on-change` form never hears the arrows (#1380).
  //
  // `setDate` drops a disabled date and empties the field, which the `change` turns into a
  // `date=` submit. So a step onto one (a weekend under `disable_weekends`, a `disabled_dates`
  // entry) carries on to the next enabled date, a day at a time in the arrow's direction. Past
  // `min_date`/`max_date` none is left that way: the search gives up a year out and the arrow
  // does nothing. The step is taken on a copy so a refused one leaves the selection where it
  // was: `selectedDates[0]` is flatpickr's own Date.
  //
  // A step moves one date, so a range is left as it is. The FormBuilder raises on `manual:` with
  // `mode: "range"` (SharedDateUtils#date_field); this covers arrows wired by hand.
  stepDate (by) {
    const selected = this.flatpickr.selectedDates[0]
    if (!selected || this.flatpickr.config.mode === 'range') return

    const date = new Date(selected)

    switch (this.periodValue) {
      case 'day':
        date.setDate(date.getDate() + by)
        break
      case 'month':
        addMonths(date, by)
        break
      case 'year':
        addMonths(date, 12 * by)
        break
      default:
        return
    }

    for (let skipped = 0; !this.flatpickr.isEnabled(date); skipped++) {
      if (skipped === DatepickerController.SKIPPABLE_DAYS) return

      date.setDate(date.getDate() + by)
    }

    this.flatpickr.setDate(date, true)
  }

  static SKIPPABLE_DAYS = 366

  isWeekend = date => {
    return date.getDay() === 0 || date.getDay() === 6
  }
}

// `setMonth` keeps the day and lets it overflow — January 31 plus a month is March 3 — so the day
// is clamped to the last one of the target month. A year from February 29 needs the same.
function addMonths (date, months) {
  const day = date.getDate()

  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
}
