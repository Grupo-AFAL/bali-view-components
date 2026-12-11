// SlimSelect's own `searchFilter` (3.x and 4.x) only lowercases both sides and looks for the term
// in one piece: a surname typed without its accent found nothing, and neither did a first name
// and a surname with a middle name between them in the option.
const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

// Every word of the term, anywhere in the option's `text` and in any order; never in its `html`,
// as SlimSelect's. A comma parts words too, for a term typed surname first, comma and all.
export const matchesEveryWord = (option, search) => {
  const text = fold(option.text)

  return fold(search).split(/[\s,]+/u).every(word => text.includes(word))
}
