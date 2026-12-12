const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

// The controls under `root` the browser puts in the tab order on its own, in document order.
// `offsetParent` is null for one that is not rendered — and also for a `position: fixed` one.
export const focusableIn = (root) =>
  [...root.querySelectorAll(FOCUSABLE)].filter((node) => node.offsetParent !== null)
