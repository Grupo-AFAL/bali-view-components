import { Controller } from '@hotwired/stimulus'
import { hostColorScheme } from '../../../assets/javascripts/bali/utils/color-scheme.js'

// The Opina embed reads its credential from a message, not from its URL.
const TOKEN_MESSAGE_TYPE = 'bali:feedback:token'

// Read by Opina's `Embed::BaseController`, which paints the embed dark or light from it.
// The embed cannot find this out for itself: the host's `bali_theme` cookie is written
// for the host alone, and Opina's own says what the person picked in Opina.
const COLOR_SCHEME_PARAM = 'color_scheme'

// What the embed cannot find out for itself. It is cross-origin to the page being
// reported on, so `document.referrer` gives it that page's origin and nothing else:
// the path, the query and the title have to be handed over deliberately.
const CONTEXT_MESSAGE_TYPE = 'bali:feedback:context'

// The embed asking to be told that again. Sending it on the frame's `load` reaches a
// new document and nothing else, and the embed does not always get one: a Turbo-driven
// embed swaps its body over fetch, so the screen that wants a screenshot can arrive
// without a `load` ever firing. Whatever puts the form on screen asks for the context
// itself, and the answer stops depending on how the embed got there.
const CONTEXT_REQUEST_TYPE = 'bali:feedback:context-request'

// The embed asks for a picture of the host page; the reply carries the image, or the
// reason there is none.
const CAPTURE_REQUEST_TYPE = 'bali:feedback:capture-request'
const CAPTURE_RESULT_TYPE = 'bali:feedback:capture'

// The embed asking for the panel to close. Escape pressed inside the frame stays in the
// frame's document: this page sees neither the key nor the `<dialog>`'s `cancel`.
const CLOSE_REQUEST_TYPE = 'bali:feedback:close-request'

// A host's script opens the panel with this on `document`: `detail: { report }` opens it on
// that report, and no `report` on the list, as the button does.
const OPEN_EVENT = 'bali:feedback:open'

// A report id becomes one path segment after the embed's list URL, so nothing that could
// leave that segment gets through: the URL parser resolves a `..`, and its `%2e%2e`
// spelling, out of `feedback_posts` to anywhere on the embed's origin.
const REPORT_ID = /^[\w-]+$/

// Frames of the capture stream to let go by after the panel is hidden, before the
// picture is taken. See `freshFrames`.
const FRAMES_AFTER_HIDING = 3
const FRAME_TIMEOUT = 500

/**
 * Feedback button: floating, or in place in a Topbar.
 *
 * The panel itself is a `Bali::Drawer`, so opening, closing, Escape, the focus
 * containment and the `<dialog>` in the top layer are the drawer's job and this
 * controller does not repeat any of it: it opens the drawer by name, loads the
 * embed, hands over the token and the page context, polls the unread badge, takes
 * the screenshot the embed asks for, and passes on the close it asks for.
 */
export class FeedbackWidgetController extends Controller {
  static targets = ['trigger', 'badge', 'unread', 'iframe']
  static values = {
    drawerId: String,
    embedUrl: String,
    embedOrigin: String,
    token: String,
    badgeUrl: String,
    readUrl: String,
    unreadLabel: String,
    // Without the attribute (a gem older than this file) there is no cap, rather than "0+".
    maxCount: { type: Number, default: Infinity },
    interval: { type: Number, default: 300000 },
    reportParam: String
  }

  connect () {
    this.checkBadge()
    this.startPolling()
    window.addEventListener('message', this.handleMessage)
    document.addEventListener(OPEN_EVENT, this.openFromEvent)
    document.addEventListener('turbo:load', this.openReportFromAddress)
  }

  disconnect () {
    this.badgeRequest?.abort()
    this.stopPolling()
    window.removeEventListener('message', this.handleMessage)
    document.removeEventListener(OPEN_EVENT, this.openFromEvent)
    document.removeEventListener('turbo:load', this.openReportFromAddress)
  }

  // The button never closes the panel: while the drawer is open the rest of the
  // page is inert, so it is not clickable. The drawer's own ✕, its overlay, Escape
  // and the embed's close request are the ways out.
  open () {
    this.openAt(this.embedUrl)
  }

  openFromEvent = ({ detail }) => {
    if (detail?.report == null) return this.open()

    this.openReport(detail.report)
  }

  // `?<reportParam>=<id>` in the page's address, which then leaves it, so neither a reload
  // nor a back opens the report again.
  //
  // On `turbo:load` and not in `connect`, which comes too early three ways: the drawer is
  // inside this element, so its controller connects after this one and is not listening yet;
  // a visit Turbo follows through a redirect (an inbox row's `open_item`) connects at the URL
  // it asked for and only then puts the one it landed on in the address; and a second visit
  // to an address connects first on Turbo's cached preview, which the response then replaces,
  // panel and all. A full page load fires it at readyState `complete`, after this connects,
  // as long as the bundle loads as a module or `defer`: a blocking script lets Turbo fire it
  // at `interactive`, before Stimulus has connected anything.
  //
  // Not from a widget already out of the page: a drawer or modal whose response is a whole
  // page swaps the body and fires `turbo:load` before Stimulus has disconnected this one or
  // connected its replacement. Left alone, the parameter is there for a reload.
  openReportFromAddress = () => {
    if (!this.reportParamValue || !this.element.isConnected) return

    const address = new URL(window.location.href)
    const report = address.searchParams.get(this.reportParamValue)
    if (report === null) return

    address.searchParams.delete(this.reportParamValue)
    replaceAddress(address)
    this.openReport(report)
  }

  openReport (report) {
    if (!REPORT_ID.test(String(report))) return

    const url = new URL(this.embedUrl)
    url.pathname += `/${report}`
    this.openAt(url.toString())
  }

  openAt (url) {
    // The drawer restores its markup on close, so the frame is a fresh one on
    // every open and the embed reloads instead of showing whatever it held the
    // last time it was on screen.
    //
    // NOT `{ once: true }`: the embed navigates inside the frame — a list, a report,
    // the form — and every one of those is a new document that has to be told where
    // it is all over again. The token still goes out once per opening; `handshake`
    // keeps that part to itself.
    this.pendingToken = this.hasTokenValue
    this.iframeTarget.addEventListener('load', this.handshake)
    // Synchronously, inside the trigger's click: a host may click the `trigger` target and
    // rewrite this `src` on the next line (feedback-widget-report.cy.js pins it).
    this.iframeTarget.src = url

    this.dispatch('open', {
      prefix: 'bali:drawer',
      target: document,
      detail: { id: this.drawerIdValue, content: null, options: {} }
    })

    // A count asked for before this moment is what was unread before the panel opened,
    // and answering after it would paint that back over the zero below.
    this.badgeRequest?.abort()
    this.showUnread(0)
    this.lastChecked = new Date().toISOString()
    this.markRead()
  }

  // Runs on every load of the frame. The embed is listening by then: it registers
  // for these inline, before its own document's `load` fires.
  //
  // The token goes out on the first load only — the embed trades it for a cookie and
  // the navigations after that are already authenticated. The context does not: it
  // describes the page being reported on to a document that has just replaced the one
  // that knew it.
  handshake = () => {
    if (this.pendingToken) {
      this.pendingToken = false
      this.sendToken()
    }

    this.sendContext()
  }

  sendToken = () => {
    if (!this.hasTokenValue) return

    this.postToEmbed({ type: TOKEN_MESSAGE_TYPE, token: this.tokenValue })
  }

  // Names the page being reported on, and says whether asking for a screenshot of
  // it is worth the embed's while — an embed talking to a host that cannot take one
  // should not be offering the button.
  //
  // The viewport is the host's, and has to be: the frame's own `innerWidth` is the
  // width of the panel, which describes nothing about the page in the report.
  sendContext = () => {
    this.postToEmbed({
      type: CONTEXT_MESSAGE_TYPE,
      url: window.location.href,
      title: document.title,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      capture: this.captureSupported
    })
  }

  // -- Messages from the embed ---------------------------------------------------

  // Only this widget's own frame, and only from the origin the token was addressed
  // to. `event.origin` alone is not enough: any other frame on the page served from
  // that origin would then be able to make the host ask the user to share a screen.
  //
  // The context request is answered under the same two checks, for a smaller reason:
  // the reply names the page the user is on, which is not something to hand to any
  // document that asks.
  handleMessage = (event) => {
    if (!this.embedOriginValue || event.origin !== this.embedOriginValue) return
    if (!this.hasIframeTarget || event.source !== this.iframeTarget.contentWindow) return

    if (event.data?.type === CONTEXT_REQUEST_TYPE) this.sendContext()
    if (event.data?.type === CAPTURE_REQUEST_TYPE) this.capture()
    if (event.data?.type === CLOSE_REQUEST_TYPE) this.close()
  }

  // The drawer's own close request, the one Escape on the page makes: it arrives as the
  // `cancel` the drawer already answers, through the same guards.
  close () {
    document.getElementById(this.drawerIdValue)?.requestClose()
  }

  // -- Screen capture -----------------------------------------------------------

  async capture () {
    if (this.capturing) return
    this.capturing = true

    try {
      this.postToEmbed({ type: CAPTURE_RESULT_TYPE, image: await this.grabHostPage() })
    } catch (error) {
      this.postToEmbed({ type: CAPTURE_RESULT_TYPE, error: captureFailure(error) })
    } finally {
      this.capturing = false
    }
  }

  async grabHostPage () {
    if (!this.captureSupported) throw new Error('unsupported')

    // The transient activation this needs comes from the click inside the frame:
    // an activation is granted to the frame's ancestors as well, whatever their
    // origin. `preferCurrentTab` is Chrome's, and narrows the picker to this tab;
    // elsewhere it is an unknown dictionary member, ignored, and the person picks
    // the tab themselves.
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: false,
      video: true,
      preferCurrentTab: true
    })

    try {
      return await this.frameFrom(stream)
    } finally {
      // Right away, so the browser's "sharing this tab" bar is gone by the time
      // the panel comes back.
      stream.getTracks().forEach((track) => track.stop())
    }
  }

  async frameFrom (stream) {
    const video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    video.playsInline = true
    await video.play()

    this.element.dataset.capturing = 'true'

    try {
      await this.freshFrames(video)

      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d').drawImage(video, 0, 0)

      return await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('failed'))), 'image/png')
      })
    } finally {
      delete this.element.dataset.capturing
      video.pause()
      video.srcObject = null
    }
  }

  // Hiding the panel is not the same as it being gone from the picture. The stream
  // is a live copy of the tab and runs a frame or two behind the DOM, so the frames
  // in flight at this moment still have the panel in them; the picture has to come
  // from one composited afterwards. `requestVideoFrameCallback` is the only way to
  // know that such a frame has arrived — where it is missing, a short wait is the
  // honest approximation. The timeout is there because a tab in the background
  // stops producing frames altogether, and a promise that never settles would leave
  // the panel invisible.
  freshFrames (video) {
    if (!video.requestVideoFrameCallback) {
      return new Promise((resolve) => setTimeout(resolve, 250))
    }

    return new Promise((resolve) => {
      let remaining = FRAMES_AFTER_HIDING
      const timer = setTimeout(resolve, FRAME_TIMEOUT)

      const next = () => {
        if (--remaining > 0) return video.requestVideoFrameCallback(next)

        clearTimeout(timer)
        resolve()
      }

      video.requestVideoFrameCallback(next)
    })
  }

  get captureSupported () {
    return typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  }

  // -- Private ----------------------------------------------------------------

  // Read on every opening, so a theme switched without a reload is followed. Nothing on
  // the page can change it while the panel is open: the page behind it is inert.
  get embedUrl () {
    const url = new URL(this.embedUrlValue)
    url.searchParams.set(COLOR_SCHEME_PARAM, hostColorScheme())
    return url.toString()
  }

  // Addressed to the embed's exact origin, never to `*`: a wildcard would hand
  // the token to whatever document happened to be in the frame.
  postToEmbed (message) {
    if (!this.embedOriginValue) return

    this.iframeTarget.contentWindow?.postMessage(message, this.embedOriginValue)
  }

  startPolling () {
    if (this.intervalValue > 0) {
      this.pollTimer = setInterval(() => this.checkBadge(), this.intervalValue)
    }
  }

  stopPolling () {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  // The token says who is asking, and an Opina that keeps read state per user counts
  // from that user's last `markRead`. `since` is for an Opina that does not: it ignores
  // the header and counts from there, which only lasts as long as this page does.
  async checkBadge () {
    this.badgeRequest?.abort()
    this.badgeRequest = new AbortController()

    try {
      const since = this.lastChecked || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      const response = await fetch(`${this.badgeUrlValue}?since=${since}`, {
        headers: this.authorization,
        signal: this.badgeRequest.signal
      })
      // The token has expired (it lasts `token_expires_in`) or is no longer valid, and it is the
      // same one for as long as this controller lives: asking again only gets another 401, and
      // asking without it would count again what this user has already read.
      if (response.status === 401) {
        this.stopPolling()
        return this.showUnread(0)
      }
      if (!response.ok) return

      const data = await response.json()
      this.showUnread(data.unread_count)
    } catch (e) {
      // Silently fail - badge is non-critical
    }
  }

  // An Opina without read state answers 404, and an expired token 401; either way the
  // badge has already been cleared for this page, which is all `since` could ever do.
  markRead () {
    fetch(this.readUrlValue, { method: 'POST', headers: this.authorization }).catch(() => {})
  }

  // Never in the query string, for the reason `embed_url` gives in the component.
  get authorization () {
    return { Authorization: `Bearer ${this.tokenValue}` }
  }

  // `unreadLabel` is `bali_view.feedback_widget.unread`, passed with its `%{count}` intact.
  // `maxCount` is `Bali::Topbar::IconAction`'s, and the badge caps the way its `badge_text`
  // does; the description keeps the real number.
  showUnread (count) {
    const unread = count > 0
    if (unread) this.badgeTarget.textContent = count > this.maxCountValue ? `${this.maxCountValue}+` : count
    this.badgeTarget.classList.toggle('hidden', !unread)
    this.unreadTarget.textContent = unread ? this.unreadLabelValue.replace('%{count}', count) : ''
  }
}

// Through Turbo when it is there: a bare `replaceState` leaves `Turbo.session.history.location`
// on the old address, which the next visit sends as its `Referer` (a `redirect_back` comes back
// to it, parameter and all) and against which Turbo tells a same-page form redirect, a `replace`,
// from an `advance`. The current restoration id keeps the entry's scroll position.
function replaceAddress (url) {
  const history = window.Turbo?.session?.history
  if (history) history.replace(url, history.restorationIdentifier)
  else window.history.replaceState(window.history.state, '', url)
}

// Told apart so the embed can say something true about why there is no picture:
// a refused permission prompt is not a browser that cannot take one.
function captureFailure (error) {
  if (error?.name === 'NotAllowedError') return 'denied'
  if (error?.message === 'unsupported' || error?.name === 'NotSupportedError') return 'unsupported'

  return 'failed'
}
