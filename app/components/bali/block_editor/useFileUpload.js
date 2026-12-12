import { useCallback } from 'react'
import { MAX_UPLOAD_SIZE } from './constants'
import { interpolate } from '../../../assets/javascripts/bali/utils/interpolate.js'
import { csrfToken } from '../../../assets/javascripts/bali/utils/csrf.js'

// The toast belongs to the editor whose upload failed, so it is appended INSIDE
// that editor's container (`.block-editor-component`, already `position: relative`)
// rather than to <body>.
//
// The previous version did `document.querySelector('[data-controller="block-editor"]')`
// and appended to <body>, which was wrong twice over. The selector is an exact
// attribute match, so it found nothing the moment a host added a second controller
// to the same element (`data-controller="block-editor analytics"`) and the error
// vanished silently. And with two editors on one page it resolved to whichever
// came first in the document regardless of which one failed, so two `position: fixed`
// toasts landed on the same corner, stacked, and the user could not tell which
// editor rejected their file.
function showUploadError (message, container) {
  const host = container ?? document.querySelector('[data-controller~="block-editor"]')
  if (!host) return

  const toast = document.createElement('div')
  toast.className = 'alert alert-error shadow-lg absolute bottom-4 right-4 max-w-md animate-fade-in block-editor-upload-toast'
  toast.setAttribute('role', 'alert')
  toast.textContent = message
  host.appendChild(toast)
  setTimeout(() => toast.remove(), 5000)
}

// English is what a host gets when it wires this controller up by hand instead
// of rendering the component; through the component, Rails always supplies these.
const FALLBACKS = {
  upload_not_configured: 'File uploads are not configured',
  upload_too_large: 'File is too large (%{size} MB). Maximum allowed is %{max} MB.',
  upload_failed: 'Upload failed (%{status})',
  upload_failed_without_status: 'Upload failed'
}

const usableUrl = (url) => typeof url === 'string' && (url.startsWith('/') || /^https?:\/\//i.test(url))

export function useFileUpload (uploadUrl, container = null, translations = {}) {
  return useCallback(async (file) => {
    const t = (key, values = {}) => interpolate(translations[key] ?? FALLBACKS[key], values)
    const fail = (message) => {
      showUploadError(message, container)
      return new Error(message)
    }

    if (!uploadUrl) throw fail(t('upload_not_configured'))

    if (file.size > MAX_UPLOAD_SIZE) {
      throw fail(t('upload_too_large', {
        size: (file.size / (1024 * 1024)).toFixed(1),
        max: Math.round(MAX_UPLOAD_SIZE / (1024 * 1024))
      }))
    }

    const formData = new FormData()
    formData.append('file', file)

    // `csrf_meta_tags` renders nothing where forgery protection is off, as in Rails' default
    // test.rb. Throwing there sent no request and showed no error: the block sat on
    // "Loading..." for good (#1599). A server that does want the token answers 422, which
    // reaches the toast below.
    const token = csrfToken()

    let response
    try {
      response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData,
        headers: token ? { 'X-CSRF-Token': token } : {}
      })
    } catch {
      throw fail(t('upload_failed_without_status'))
    }

    if (!response.ok) {
      let message = t('upload_failed', { status: response.status })
      try {
        const err = await response.json()
        if (err.error) message = err.error
      } catch { /* response wasn't JSON, use default */ }
      throw fail(message)
    }

    // A 2xx is no upload without a URL to show: a login page answered in place of the endpoint,
    // or a body with no `url`, said nothing either.
    const data = await response.json().catch(() => null)
    if (usableUrl(data?.url)) return data.url

    throw fail(t('upload_failed_without_status'))
  }, [uploadUrl, container, translations])
}
