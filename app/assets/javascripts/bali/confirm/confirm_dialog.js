/**
 * Bali custom confirmation dialog
 *
 * Replaces Turbo's default window.confirm with a DaisyUI-styled native <dialog>.
 * It renders as real DOM in the top layer, so automated browser tools (e.g. Claude
 * in Chrome) can operate it — unlike the native window.confirm modal.
 *
 * installConfirmDialog() wires it into Turbo (Turbo.config.forms.confirm) and remembers the
 * link clicked last, for a link with data-turbo-method (below).
 *
 * Per-trigger customization via data-attributes on the submitter, the form, or a link
 * with data-turbo-method:
 *   data-bali-confirm-title, data-bali-confirm-variant (danger|warning|info),
 *   data-bali-confirm-accept, data-bali-confirm-cancel,
 *   data-bali-confirm-details (the id of a <template> whose content goes under the message)
 */

import { inLanguageOf } from '../utils/language.js'

const VARIANT_CLASSES = {
  danger: 'btn-error',
  warning: 'btn-warning',
  info: 'btn-info'
}

const DEFAULT_ACCEPT_CLASS = 'btn-primary'

// A button the trigger gives no `data-bali-confirm-accept`/`-cancel` shows the label passed to
// installConfirmDialog({ acceptText, cancelText }), in any language, or else LABELS in the
// dialog's language. That is read when the dialog opens, since a Turbo visit can change
// `<html lang>`, and off the dialog rather than the trigger, which Modal leaves out and a caller
// may pass as a plain `{ dataset }`.
const LABELS = {
  en: { accept: 'OK', cancel: 'Cancel' },
  es: { accept: 'Aceptar', cancel: 'Cancelar' }
}
const installedLabels = {}

let dialog = null
let boxEl = null
let titleEl = null
let messageEl = null
let detailsEl = null
let acceptBtn = null
let cancelBtn = null
let activeResolve = null
let confirmed = false
let previouslyFocused = null
let installed = false

// Turbo submits a link with `data-turbo-method` or `data-turbo-stream` through a <form> it
// builds, which copies no `data-bali-confirm-*`, and asks for the confirm with no submitter
// (FormLinkClickObserver in @hotwired/turbo 8). The link clicked last stands in for the
// submitter, for its own question only.
let clickedLink = null

function rememberClickedLink (event) {
  clickedLink = event.composedPath()[0].closest?.('a[data-turbo-confirm]') || null
}

function buildDialog () {
  dialog = document.createElement('dialog')
  dialog.className = 'modal'
  dialog.dataset.baliConfirm = ''
  dialog.innerHTML = `
    <div class="modal-box" role="alertdialog" aria-describedby="bali-confirm-message bali-confirm-details">
      <h3 id="bali-confirm-title" class="text-lg font-bold"></h3>
      <p id="bali-confirm-message" class="py-4"></p>
      <div id="bali-confirm-details" hidden></div>
      <div class="modal-action">
        <button type="button" class="btn btn-ghost" id="bali-confirm-cancel-btn"></button>
        <button type="button" class="btn" id="bali-confirm-accept-btn"></button>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button tabindex="-1" aria-hidden="true">close</button>
    </form>
  `

  boxEl = dialog.querySelector('.modal-box')
  titleEl = dialog.querySelector('#bali-confirm-title')
  messageEl = dialog.querySelector('#bali-confirm-message')
  detailsEl = dialog.querySelector('#bali-confirm-details')
  cancelBtn = dialog.querySelector('#bali-confirm-cancel-btn')
  acceptBtn = dialog.querySelector('#bali-confirm-accept-btn')

  acceptBtn.addEventListener('click', () => {
    confirmed = true
    dialog.close()
  })

  cancelBtn.addEventListener('click', () => {
    confirmed = false
    dialog.close()
  })

  // The close event fires for button clicks, ESC, and backdrop submit.
  dialog.addEventListener('close', () => {
    const resolve = activeResolve
    activeResolve = null
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus()
    previouslyFocused = null
    if (resolve) resolve(confirmed)
  })

  document.body.appendChild(dialog)
  document.addEventListener('turbo:before-morph-element', keepOpenDialogThroughMorph)
}

// The page the server sends never carries the dialog, so a refresh by morph removed it while it
// was open, and a dialog removed from the page fires no `close` (#1623). Registered here and not in
// installConfirmDialog: Modal's confirm-on-close calls confirmDialog without it.
function keepOpenDialogThroughMorph (event) {
  if (event.target === dialog && dialog.open) event.preventDefault()
}

function dataValue (submitter, formElement, key) {
  if (submitter && submitter.dataset[key]) return submitter.dataset[key]
  if (formElement && formElement.dataset[key]) return formElement.dataset[key]
  return null
}

// A copy, so the page's template is there for the next time. One the page does not have leaves the
// message on its own: throwing here would take the submit down with it.
function showDetails (templateId) {
  const template = templateId && document.getElementById(templateId)

  if (template instanceof window.HTMLTemplateElement) {
    detailsEl.replaceChildren(template.content.cloneNode(true))
  } else {
    if (templateId) console.warn(`data-bali-confirm-details: no <template id="${templateId}"> on the page`)
    detailsEl.replaceChildren()
  }

  detailsEl.hidden = !detailsEl.hasChildNodes()
}

export function confirmDialog (message, formElement, submitter) {
  // A question whose dialog left the page (a visit that replaces the body) was never answered,
  // and it held every later one at `false`.
  if (activeResolve && !dialog?.isConnected) {
    activeResolve(false)
    activeResolve = null
  }
  // Only one confirm at a time — bail rather than orphan the pending promise.
  if (activeResolve) return Promise.resolve(false)
  // Rebuild if missing OR detached (Turbo Drive replaces document.body on full visits).
  if (!dialog || !dialog.isConnected) buildDialog()

  const trigger = submitter || (clickedLink?.dataset.turboConfirm === message ? clickedLink : null)
  const title = dataValue(trigger, formElement, 'baliConfirmTitle')
  const variant = dataValue(trigger, formElement, 'baliConfirmVariant')

  titleEl.textContent = title || ''
  titleEl.hidden = !title

  // Label the dialog by its title when present; otherwise by the message text.
  if (title) {
    boxEl.setAttribute('aria-labelledby', 'bali-confirm-title')
    boxEl.removeAttribute('aria-label')
  } else {
    boxEl.removeAttribute('aria-labelledby')
    boxEl.setAttribute('aria-label', message || '')
  }

  messageEl.textContent = message || ''
  showDetails(dataValue(trigger, formElement, 'baliConfirmDetails'))

  const fallback = { ...inLanguageOf(dialog, LABELS), ...installedLabels }
  acceptBtn.textContent = dataValue(trigger, formElement, 'baliConfirmAccept') || fallback.accept
  cancelBtn.textContent = dataValue(trigger, formElement, 'baliConfirmCancel') || fallback.cancel

  acceptBtn.className = 'btn'
  acceptBtn.classList.add(VARIANT_CLASSES[variant] || DEFAULT_ACCEPT_CLASS)

  confirmed = false
  previouslyFocused = document.activeElement

  return new Promise(resolve => {
    activeResolve = resolve
    dialog.showModal()
    cancelBtn.focus()
  })
}

// A visit to the page stops the page submission that is asking or in flight (`Navigator#stop`,
// @hotwired/turbo 8.0.23), and a refresh is such a visit (#1750). So from the question until that
// submission ends, a refresh of the page waits. It comes back once nothing is left to protect: not
// after an answer that failed, whose errors the morph would erase, nor while another submission to
// the page is on its way, which it would stop. A frame's submission is not the navigator's, and no
// visit stops it.
async function confirmSubmission (message, formElement, submitter) {
  const submission = window.Turbo.navigator?.formSubmission
  if (!formElement || submission?.formElement !== formElement || !isAsking(submission)) {
    return confirmDialog(message, formElement, submitter)
  }
  asked.add(submission)

  let heldRefresh = null
  const release = replay => {
    document.removeEventListener('turbo:before-visit', hold, true)
    document.removeEventListener('turbo:submit-end', settle, true)
    if (replay && heldRefresh && !onItsWay(window.Turbo.navigator.formSubmission)) {
      window.Turbo.session.refresh(heldRefresh)
    }
    heldRefresh = null
  }
  const hold = event => {
    // A request a host pauses in `turbo:before-fetch-request` and never resumes is awaited outside
    // Turbo's try/finally (`FetchRequest#perform`), so no `turbo:submit-end` comes for it.
    if (window.Turbo.navigator.formSubmission !== submission || submission.state === 'stopped') return release(false)
    // A dialog that left with the body leaves its question pending until the next confirm.
    if (event.detail.url !== document.baseURI || !dialog?.isConnected) return
    event.preventDefault()
    heldRefresh = event.detail.url
  }
  // On the document, and in capture: once the form has left the page Turbo dispatches it on <html>,
  // and a host's listener can stop it on the way up. A redirect's visit comes after it, once Turbo
  // has read the answer, so that one is never held.
  const settle = ({ detail: { formSubmission, success, fetchResponse } }) => {
    if (formSubmission === submission) release(!fetchResponse || (success && !answeredWithPage(fetchResponse)))
  }

  // In the capture phase, so the page's own listeners see the visit already cancelled.
  document.addEventListener('turbo:before-visit', hold, true)
  const accepted = await confirmDialog(message, formElement, submitter)

  // Another submission or a visit can stop it while it asks, and then it sends nothing.
  if (accepted && window.Turbo.navigator.formSubmission === submission) {
    document.addEventListener('turbo:submit-end', settle, true)
  } else {
    release(true)
  }

  return accepted
}

// The navigator keeps its last submission after it ends, so the one it holds may be an old one of
// the same form while a frame's submission asks. The one asking now has not started and has not
// asked before: a submission asks once (`FormSubmission#start`), and one it declined stays
// `initialized`. Taken for the page's, a frame's question would hold every refresh of the page,
// waiting on an end that came long ago.
const asked = new WeakSet()

function isAsking (submission) {
  return submission.state === 'initialized' && !asked.has(submission)
}

function onItsWay (submission) {
  return ['requesting', 'waiting', 'receiving'].includes(submission?.state)
}

// Turbo renders such an answer (a redirect) as a visit to it, which brings the page from the server.
// A refresh after that visit fetches the page again and morphs away its flash.
function answeredWithPage (fetchResponse) {
  return fetchResponse.isHTML && !fetchResponse.contentType.startsWith('text/vnd.turbo-stream.html')
}

export function installConfirmDialog (options = {}) {
  if (options.acceptText) installedLabels.accept = options.acceptText
  if (options.cancelText) installedLabels.cancel = options.cancelText

  if (typeof window === 'undefined' || window.BALI_DISABLE_CONFIRM_DIALOG) return
  if (installed) return
  installed = true
  document.addEventListener('click', rememberClickedLink, true)

  const apply = () => {
    if (window.Turbo && window.Turbo.config && window.Turbo.config.forms) {
      window.Turbo.config.forms.confirm = confirmSubmission
      return true
    }
    return false
  }

  if (!apply()) {
    const onLoad = () => {
      document.removeEventListener('turbo:load', onLoad)
      apply()
    }
    document.addEventListener('turbo:load', onLoad)
  }
}
