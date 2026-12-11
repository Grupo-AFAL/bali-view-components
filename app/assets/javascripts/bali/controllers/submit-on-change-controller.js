import { Controller } from '@hotwired/stimulus'
import debounce from 'lodash.debounce'

/**
 * SubmitOnChange Controller
 * Automatically submits the form when the form element changes value
 *
 * How to use:
 *
 * <form action="/"
 *       data-controller="submit-on-change"
 *       data-submit-on-change-action-value="/users"
 *       data-submit-on-change-method-value="get">
 *  <select data-action="submit-on-change#submit">
 *    <option value="1">One</option>
 *    <option value="2">Two</option>
 *  </select>
 *  <input type="search" data-action="submit-on-change#debouncedSubmit">
 * </form>
 *
 */

/** Debounce applied to `debouncedSubmit` when the form declares no `delay` of its own. */
const DEFAULT_DELAY = 300

export class SubmitOnChangeController extends Controller {
  static values = {
    delay: Number,
    action: String,
    method: String,
    skipInitial: { type: Boolean, default: true }
  }

  connect () {
    // Skip change events fired in the frame the form connects in: SlimSelect 3.x emitted one
    // on the native <select> when it rewrote it from `data` — the slim-select controller no
    // longer hands it any (#1495) — which submitted a form nobody had touched.
    // `skip-initial-value="false"` opts back into the old behavior for a host that does submit
    // as the form connects.
    this.ready = !this.skipInitialValue
    if (!this.ready) this.becomeReadyAfterFirstFrame()

    this.submitAfterDelay = debounce(() => this.submitNow(), this.delay)

    document.addEventListener('turbo:before-cache', this.resetBeforeCache)
  }

  disconnect () {
    document.removeEventListener('turbo:before-cache', this.resetBeforeCache)
    window.cancelAnimationFrame(this.readyFrame)
    clearTimeout(this.readyTimer)
    this.submitAfterDelay.cancel()
  }

  becomeReadyAfterFirstFrame () {
    const markReady = () => { this.ready = true }

    this.readyFrame = window.requestAnimationFrame(markReady)

    // A hidden document never paints, so that frame never arrives and the form would stay
    // inert for good — measured: no rAF callback in 2s in a background tab. There is also
    // nothing to guard against while hidden, because SlimSelect's initialization is
    // frame-driven too and has not run either. So a hidden document gets a timer instead,
    // and a visible one keeps waiting for the frame.
    if (document.hidden) this.readyTimer = setTimeout(markReady, 0)
  }

  /** Immediate, unless the form sets `delay` — which has always debounced this action. */
  submit () {
    if (!this.ready) return

    if (this.hasDelayValue && this.delayValue > 0) {
      this.submitAfterDelay()
    } else {
      this.submitNow()
    }
  }

  /**
   * Always debounced, so one controller serves both kinds of control on the same form:
   * selects submit through `submit`, text inputs through this one.
   */
  debouncedSubmit () {
    if (!this.ready) return

    this.submitAfterDelay()
  }

  // The submitter lives for this one call: Turbo and the browser both read it while
  // `requestSubmit` dispatches. One left in the form was taken out by a morph refresh — the next
  // change threw NotFoundError and sent nothing — and kept by Turbo's snapshot, so every Back
  // added another.
  submitNow () {
    if (!this.hasActionValue && !this.hasMethodValue) return this.element.requestSubmit()

    const submitter = this.createSubmitterNode()
    this.element.append(submitter)
    this.element.requestSubmit(submitter)
    submitter.remove()
  }

  // Turbo's snapshot keeps each control's CURRENT value (`PageSnapshot#clone`), and on a GET form
  // that is the value just chosen to leave the page: Back showed it over the previous URL's
  // results (#1602).
  //
  // Not on a form that saves as it changes: its value is persisted, and what it was rendered
  // with is the stale one. And only for a visit that replaces the page — `_closeBeforeCache`'s
  // guard in `modal/index.js`: a frame navigation promoted to a visit and a history entry with
  // no visit behind it fire this too and leave the form on screen. That promoted visit cloned
  // its snapshot as the form was submitted, out of this controller's reach.
  resetBeforeCache = () => {
    if (!this.submitsWithGet) return

    const visit = window.Turbo?.navigator?.currentVisit
    if (!visit?.willRender || visit.isPageRefresh) return

    this.element.reset()
  }

  get delay () {
    return this.hasDelayValue && this.delayValue > 0 ? this.delayValue : DEFAULT_DELAY
  }

  createSubmitterNode () {
    const input = document.createElement('input')
    input.type = 'submit'
    // requestSubmit(submitter) validates unless the submitter opts out
    input.formNoValidate = true
    input.setAttribute('formaction', this.formAction)
    input.setAttribute('formmethod', this.formMethod)

    // Rails takes the verb from `_method`, and the form of a saved record carries one (`patch`)
    // that `formmethod` does not replace: `method: post` reached the server as a PATCH (#1686).
    // The submitter's entry goes after every field, and the last `_method` is the one Rack reads.
    // Not on a GET, which Rack never overrides and where it would only add to the URL.
    if (this.hasMethodValue && !this.submitsWithGet) {
      input.name = '_method'
      input.value = this.methodValue
    }

    return input
  }

  get formAction () {
    return this.hasActionValue
      ? this.actionValue
      : this.element.getAttribute('action')
  }

  get formMethod () {
    return this.hasMethodValue
      ? this.methodValue
      : this.element.getAttribute('method')
  }

  // What Turbo sends, which reads the attribute and falls back to GET.
  get submitsWithGet () {
    return (this.formMethod || 'get').toLowerCase() === 'get'
  }
}
