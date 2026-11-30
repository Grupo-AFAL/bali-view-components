// SlimSelect's own `searchFilter` (3.x and 4.x) only lowercases both sides, so a term typed
// without its accent found nothing. Lowercased BEFORE the marks are stripped: a capital I with
// a dot above lowercases to an i plus a combining dot.
const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

// Matches on the option's `text`, never its `html`, as SlimSelect's does.
export const accentInsensitiveSearch = (option, search) => fold(option.text).includes(fold(search))
