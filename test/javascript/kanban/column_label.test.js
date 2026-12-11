import { test } from 'node:test'
import assert from 'node:assert/strict'
import { columnLabel } from '../../../app/components/bali/kanban/column_label.js'

// What Ruby hands the board for `bali_view.kanban.column_label`, fetched without a count.
const EN = { zero: '%{title}, 0 cards', one: '%{title}, 1 card', other: '%{title}, %{count} cards' }
const ES = { zero: '%{title}, 0 tarjetas', one: '%{title}, 1 tarjeta', other: '%{title}, %{count} tarjetas' }

test('columnLabel picks zero, one and other the way Rails does for the same key', () => {
  assert.equal(columnLabel(EN, { title: 'Done', count: 0, lang: 'en' }), 'Done, 0 cards')
  assert.equal(columnLabel(EN, { title: 'Done', count: 1, lang: 'en' }), 'Done, 1 card')
  assert.equal(columnLabel(EN, { title: 'Done', count: 25, lang: 'en' }), 'Done, 25 cards')
  assert.equal(columnLabel(ES, { title: 'Hecho', count: 1, lang: 'es-MX' }), 'Hecho, 1 tarjeta')
  assert.equal(columnLabel(ES, { title: 'Hecho', count: 2, lang: 'es-MX' }), 'Hecho, 2 tarjetas')
})

// CLDR calls a round million `many` in Spanish, a form Bali's locales do not carry.
test('columnLabel falls back to other for a plural category the labels lack', () => {
  assert.equal(columnLabel(ES, { title: 'Hecho', count: 1000000, lang: 'es' }), 'Hecho, 1000000 tarjetas')
})

// French counts 0 as `one`: without a `zero` form, 0 takes the form CLDR gives it, as in Rails.
test('columnLabel takes zero only from a zero form', () => {
  const FR = { one: '%{title}, %{count} carte', other: '%{title}, %{count} cartes' }

  assert.equal(columnLabel(FR, { title: 'Fait', count: 0, lang: 'fr' }), 'Fait, 0 carte')
  assert.equal(columnLabel(FR, { title: 'Fait', count: 3, lang: 'fr' }), 'Fait, 3 cartes')
})

test('columnLabel reads English plurals off a lang Intl cannot read, or none', () => {
  assert.equal(columnLabel(EN, { title: 'Done', count: 1, lang: 'en_US' }), 'Done, 1 card')
  assert.equal(columnLabel(EN, { title: 'Done', count: 1, lang: '' }), 'Done, 1 card')
  assert.equal(columnLabel(EN, { title: 'Done', count: 1 }), 'Done, 1 card')
})

test('columnLabel gives nothing without the labels', () => {
  assert.equal(columnLabel({}, { title: 'Done', count: 2, lang: 'en' }), null)
})
