import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesEveryWord } from '../../app/assets/javascripts/bali/utils/word-search.js'

const option = text => ({ text, html: `<strong>${text}</strong>` })
const juan = option('Juan Carlos Pérez López')
const maria = option('María López')
const credit = option('Gerente de Crédito y Cobranza')
const purchasing = option('Analista de Compras')

describe('matchesEveryWord', () => {
  test('finds an accented option from a term typed without its accent, in any case', () => {
    for (const term of ['perez', 'PEREZ', 'Perez']) {
      assert.equal(matchesEveryWord(juan, term), true, term)
    }
    assert.equal(matchesEveryWord(maria, 'maria'), true)
    assert.equal(matchesEveryWord(credit, 'credito'), true)
  })

  test('still finds it from a term typed with its accent', () => {
    for (const term of ['Pérez', 'PÉREZ', 'pérez']) {
      assert.equal(matchesEveryWord(juan, term), true, term)
    }
  })

  test('finds an unaccented option from an accented term', () => {
    assert.equal(matchesEveryWord(purchasing, 'cómpras'), true)
  })

  test('finds each word anywhere in the text, in any order', () => {
    assert.equal(matchesEveryWord(juan, 'juan perez'), true)
    assert.equal(matchesEveryWord(juan, 'perez juan'), true)
    assert.equal(matchesEveryWord(juan, 'lopez  carlos'), true)
    assert.equal(matchesEveryWord(juan, 'perez, juan'), true)
  })

  test('rejects an option that lacks any one of the words', () => {
    assert.equal(matchesEveryWord(juan, 'juan garcia'), false)
    assert.equal(matchesEveryWord(maria, 'maria perez'), false)
    assert.equal(matchesEveryWord(credit, 'almacen'), false)
  })

  test('still matches a piece of a word, as SlimSelect did', () => {
    assert.equal(matchesEveryWord(credit, 'dito y cob'), true)
    assert.equal(matchesEveryWord(juan, 'jua per'), true)
  })

  test('keeps every option for an empty term', () => {
    assert.equal(matchesEveryWord(juan, ''), true)
  })

  test('folds ñ and ü like any other mark', () => {
    assert.equal(matchesEveryWord(option('Compañía Pingüino'), 'compania pinguino'), true)
  })

  test('reads the text, never the markup', () => {
    assert.equal(matchesEveryWord(juan, 'strong'), false)
  })

  test('reads an option again when its text changes', () => {
    const renamed = option('Juan Pérez')
    assert.equal(matchesEveryWord(renamed, 'juan'), true)
    renamed.text = 'María López'
    assert.equal(matchesEveryWord(renamed, 'juan'), false)
  })
})
