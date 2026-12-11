// The language `element` is in, read off its nearest `lang` as the browser does: its primary
// subtag, lowercased (`en-US` and `en_US` are both `en`). Empty without one.
export function languageOf (element) {
  return element.closest('[lang]')?.lang.toLowerCase().split(/[-_]/)[0] ?? ''
}

// The entry of `table` for the language `element` is in. Without one, or in a language with no
// entry, English.
export function inLanguageOf (element, table) {
  return table[languageOf(element)] || table.en
}
