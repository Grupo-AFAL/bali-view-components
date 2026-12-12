// Through Turbo when it is there: a bare `replaceState` leaves `Turbo.session.history.location`
// on the old address, which the next visit sends as its `Referer` (a `redirect_back` comes back
// to it, parameter and all) and against which Turbo tells a same-page form redirect, a `replace`,
// from an `advance`. The current restoration id keeps the entry's scroll position.
export function replaceAddress (url) {
  const history = window.Turbo?.session?.history
  if (history) history.replace(url, history.restorationIdentifier)
  else window.history.replaceState(window.history.state, '', url)
}
