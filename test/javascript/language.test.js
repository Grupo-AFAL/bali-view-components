import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inLanguageOf, languageOf } from '../../app/assets/javascripts/bali/utils/language.js'

// Only `closest('[lang]')` is read: the element itself, or the nearest ancestor with a `lang`.
const inLang = (lang) => ({ closest: () => (lang === undefined ? null : { lang }) })

test('languageOf reads the primary subtag of the nearest lang, lowercased', () => {
  assert.equal(languageOf(inLang('es')), 'es')
  assert.equal(languageOf(inLang('es-MX')), 'es')
  assert.equal(languageOf(inLang('es_MX')), 'es')
  assert.equal(languageOf(inLang('EN-us')), 'en')
})

test('languageOf is empty without a lang, or with an empty one', () => {
  assert.equal(languageOf(inLang(undefined)), '')
  assert.equal(languageOf(inLang('')), '')
})

test('inLanguageOf picks the entry of that language, else the English one', () => {
  const table = { en: 'Hello', es: 'Hola' }

  assert.equal(inLanguageOf(inLang('es_MX'), table), 'Hola')
  assert.equal(inLanguageOf(inLang('fr'), table), 'Hello')
  assert.equal(inLanguageOf(inLang(undefined), table), 'Hello')
})
