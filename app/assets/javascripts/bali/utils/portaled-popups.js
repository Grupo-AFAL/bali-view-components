// Widgets whose popup hangs off `<body>`, outside the panel that holds the field: flatpickr's
// calendar, and SlimSelect's list, which also takes the focus into its search box. A panel that
// closes on a click or on the focus leaving has to count them as its own, or it closes under
// the reader's hand: the Filters panel (#1013) and a `menu: false` Dropdown (#1609).
const PORTALED_POPUPS = '.flatpickr-calendar, .ss-content'
export const inPortaledPopup = (node) => Boolean(node?.closest?.(PORTALED_POPUPS))

// A refresh morphs `<body>`, and the server's copy has no tippy popper: an open one went with it,
// its trigger still marked open. Turbo's morph skips a permanent node, and the popper has the `id` it needs.
export const keepThroughRefresh = (popper) => popper.setAttribute('data-turbo-permanent', '')
