import { interpolate } from '../../../assets/javascripts/bali/utils/interpolate.js'

// The name of a column's card list for `count` cards, from the forms Ruby fetched for
// `bali_view.kanban.column_label` without a count. `zero` for 0 when there is one, as Rails'
// I18n picks it; else the plural category of the count in the page's language, which for the
// `one` and `other` of Bali's locales is the one Rails picks; else `other`, for a category the
// labels lack (Spanish calls a round million `many`).
export function columnLabel (labels, { title, count, lang }) {
  const form = count === 0 && labels.zero ? 'zero' : pluralRulesFor(lang).select(count)
  const template = labels[form] ?? labels.other
  return template ? interpolate(template, { title, count }) : null
}

// A `lang` Intl cannot read (`en_US`) throws, and the page still has to be told something.
function pluralRulesFor (lang) {
  try {
    return new Intl.PluralRules(lang || 'en')
  } catch {
    return new Intl.PluralRules('en')
  }
}
