// Says `message` through the live region `region`. Writing the same string twice is not a change,
// and a live region only announces changes: a card dropped back where it came from, or arrowed
// twice the same way, would go silent. Clearing first makes every sentence a change.
export function announce (region, message) {
  if (!region || !message) return

  region.textContent = ''
  window.requestAnimationFrame(() => {
    region.textContent = message
  })
}
