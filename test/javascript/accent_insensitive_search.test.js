import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { accentInsensitiveSearch } from '../../app/assets/javascripts/bali/utils/accent-insensitive-search.js'

const option = text => ({ text, html: `<strong>${text}</strong>` })
const credit = option('Gerente de Crédito y Cobranza')
const warehouse = option('Jefe de Almacén')
const purchasing = option('Analista de Compras')

describe('accentInsensitiveSearch', () => {
  test('finds an accented option from a term typed without its accent, in any case', () => {
    for (const term of ['credito', 'CREDITO', 'Credito']) {
      assert.equal(accentInsensitiveSearch(credit, term), true, term)
    }
    assert.equal(accentInsensitiveSearch(warehouse, 'almacen'), true)
  })

  test('still finds it from a term typed with its accent', () => {
    for (const term of ['Crédito', 'CRÉDITO', 'crédito']) {
      assert.equal(accentInsensitiveSearch(credit, term), true, term)
    }
    assert.equal(accentInsensitiveSearch(warehouse, 'ALMACÉN'), true)
  })

  test('finds an unaccented option from an accented term', () => {
    assert.equal(accentInsensitiveSearch(purchasing, 'cómpras'), true)
    assert.equal(accentInsensitiveSearch(purchasing, 'compras'), true)
  })

  test('matches a substring anywhere in the text', () => {
    assert.equal(accentInsensitiveSearch(credit, 'dito y cob'), true)
    assert.equal(accentInsensitiveSearch(credit, ''), true)
  })

  test('rejects an option that does not contain the term', () => {
    assert.equal(accentInsensitiveSearch(credit, 'almacen'), false)
    assert.equal(accentInsensitiveSearch(warehouse, 'credito'), false)
  })

  test('folds ñ and ü like any other mark', () => {
    assert.equal(accentInsensitiveSearch(option('Compañía Pingüino'), 'compania pinguino'), true)
  })

  test('reads the text, never the markup', () => {
    assert.equal(accentInsensitiveSearch(credit, 'strong'), false)
  })
})
