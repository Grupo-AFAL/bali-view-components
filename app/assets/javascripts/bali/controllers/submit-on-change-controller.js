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

const csrfParam = () => document.querySelector('meta[name="csrf-param"]')?.content ?? 'authenticity_token'

export class SubmitOnChangeController extends Controller {
  static targets = ['submitter']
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

    this.placeSubmitter()
    this.element.addEventListener('turbo:morph-element', this.afterMorph)
    document.addEventListener('turbo:before-cache', this.resetBeforeCache)
  }

  disconnect () {
    document.removeEventListener('turbo:before-cache', this.resetBeforeCache)
    this.element.removeEventListener('turbo:morph-element', this.afterMorph)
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

  submitNow () {
    if (!this.hasActionValue && !this.hasMethodValue) return this.element.requestSubmit()

    this.placeSubmitter()

    // The CSRF token stays out of a GET's URL, where it lands in server and proxy logs. The
    // browser and Turbo both read the fields inside `requestSubmit`, so it is back right after.
    const token = this.submitsWithGet && this.element.querySelector(`[name="${csrfParam()}"]`)
    if (token) token.disabled = true
    this.element.requestSubmit(this.submitterTarget)
    if (token) token.disabled = false
  }

  // The submitter is also the form's default button: in a form with no button of its own, Enter
  // in a field clicks it, hidden as it is, and goes to `action`/`method` like a change does. So
  // it lives in the form, and is put back where it went missing: a morph refresh takes it out,
  // since the server never renders it — the next change threw NotFoundError and sent nothing.
  // The one in a snapshot Back restores is a target already, so it is not added twice.
  placeSubmitter () {
    if (!this.hasActionValue && !this.hasMethodValue) return
    if (this.hasSubmitterTarget) return

    this.element.append(this.createSubmitterNode())
  }

  // Bubbles from every node the morph touched; the form's own comes after its children.
  afterMorph = ({ target }) => {
    if (target === this.element) this.placeSubmitter()
  }

  // Turbo's snapshot keeps each control's CURRENT value (`PageSnapshot#clone`), and on a GET form
  // that is the value just chosen to leave the page: Back showed it over the previous URL's
  // results (#1602).
  //
  // Not on a form that saves as it changes: its value is persisted, and what it was rendered
  // with is the stale one. And only for a visit that replaces the page — `_closeBeforeCache`'s
  // guard in `modal/index.js`: a frame navigation promoted to a visit and a history entry with
  // no visit behind it fire this too and leave the form on screen.
  resetBeforeCache = () => {
    if (!this.submitsWithGet || !this.rendersWithPage) return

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
    input.className = 'hidden'
    input.setAttribute(`data-${this.identifier}-target`, 'submitter')
    // requestSubmit(submitter) validates unless the submitter opts out
    input.formNoValidate = true
    input.setAttribute('formaction', this.formAction)
    // A browser reads any `formmethod` but get and post as GET, fields and CSRF token in the URL;
    // the verb travels in `_method` below, as on a Rails form.
    input.setAttribute('formmethod', this.submitsWithGet ? 'get' : 'post')

    // Rails takes the verb from `_method`, and the form of a saved record carries one (`patch`)
    // that `formmethod` does not replace: `method: post` reached the server as a PATCH (#1686).
    // The submitter's entry goes after every field, and the last `_method` is the one Rack reads.
    // Not on a GET, which Rack never overrides and where it would only add to the URL. A form
    // written `method="delete"` by hand has no `_method` of its own, so it gets this one.
    if (!this.submitsWithGet && (this.hasMethodValue || this.formMethod.toLowerCase() !== 'post')) {
      input.name = '_method'
      input.value = this.formMethod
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

  // `reset()` puts back the defaults of the render the form came with, and those are the URL's
  // only if the form is rendered with the page. One that fills a turbo-frame keeps its first
  // render under every result after it — reset, Back showed Drama over Comedy's results — and a
  // permanent control is never rendered again, so resetting one emptied the search whose results
  // the page was showing.
  get rendersWithPage () {
    const frame = this.element.getAttribute('data-turbo-frame') || this.element.closest('turbo-frame')?.id

    return (!frame || frame === '_top') &&
      !this.element.closest('[data-turbo-permanent]') &&
      !this.element.querySelector('[data-turbo-permanent]')
  }
}
