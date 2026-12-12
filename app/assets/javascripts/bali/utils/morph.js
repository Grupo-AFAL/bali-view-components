// Turbo dispatches both events on every element a morph touches, and they bubble: the controller's
// element hears its whole subtree, its own `turbo:morph-element` last. These handlers hear only
// the element's own. Returns the teardown, for `disconnect`.
export function onMorph ({ element }, { before, after }) {
  const listeners = [['turbo:before-morph-element', before], ['turbo:morph-element', after]]
    .filter(([, handler]) => handler)
    .map(([type, handler]) => [type, (event) => { if (event.target === element) handler(event) }])

  listeners.forEach(([type, listener]) => element.addEventListener(type, listener))
  return () => listeners.forEach(([type, listener]) => element.removeEventListener(type, listener))
}
