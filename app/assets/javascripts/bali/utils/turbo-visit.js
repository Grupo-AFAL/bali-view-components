// Whether the visit in flight replaces the page, as `turbo:before-cache` does not say: a refresh,
// a frame navigation promoted to a visit (it renders nothing) and a history entry with no visit
// behind it (an anchor) fire that too. `currentVisit`, `willRender` and `isPageRefresh` are
// undocumented Turbo internals (the peer range is `>=8.0.0 <9`); the «Turbo cache» specs in
// `modal-controller.cy.js` are the tripwire.
export function visitReplacesPage () {
  const visit = window.Turbo?.navigator?.currentVisit
  return Boolean(visit?.willRender) && !visit.isPageRefresh
}
