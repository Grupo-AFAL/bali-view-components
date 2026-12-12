// Only the first `summary` of a `details` takes the focus.
const FOCUSABLE = [
  'a[href]', 'area[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea',
  'details > summary:first-of-type', '[contenteditable]:not([contenteditable="false"])',
  'audio[controls]', 'video[controls]', '[tabindex]'
].join(', ')

// The controls under `root` the browser puts in the tab order on its own, in document order.
// A negative `tabindex` takes any of them out — SlimSelect's own `<select tabindex="-1">` is laid
// out behind its box — read off the attribute, because Chromium reports `tabIndex` -1 for a
// `contenteditable` it does focus. `:disabled` covers a `<fieldset disabled>` around a control.
// `offsetParent` is null for one that is not rendered — and also for a `position: fixed` one.
// `includeHidden` skips that test, for a control named while its container is still closed.
export const focusableIn = (root, { includeHidden = false } = {}) =>
  [...root.querySelectorAll(FOCUSABLE)].filter((node) =>
    !node.matches('[tabindex^="-"], :disabled') && (includeHidden || node.offsetParent !== null)
  )
