import { test } from 'node:test'
import assert from 'node:assert/strict'
import { selectionOpensPanel } from '../../../app/components/bali/bpmn_editor/model/selection.js'

const picked = (kind) => ({ nodes: [], edges: [], lanes: [], [kind]: ['x'] })
const nothing = { nodes: [], edges: [], lanes: [] }

test('while editing or writing notes, anything selected opens the panel', () => {
  for (const mode of [{ editable: true }, { notesOnly: true }]) {
    for (const kind of ['nodes', 'edges', 'lanes']) assert.equal(selectionOpensPanel(picked(kind), mode), true, `${kind} ${JSON.stringify(mode)}`)
    assert.equal(selectionOpensPanel(nothing, mode), false)
  }
})

test('a reader whose app draws the lane panel opens it for a lane, and only for a lane', () => {
  assert.equal(selectionOpensPanel(picked('lanes'), { readsLanes: true }), true)
  assert.equal(selectionOpensPanel(picked('nodes'), { readsLanes: true }), false)
  assert.equal(selectionOpensPanel(picked('edges'), { readsLanes: true }), false)
})

test('a reader without the lane panel opens nothing: the selection only marks', () => {
  for (const kind of ['nodes', 'edges', 'lanes']) assert.equal(selectionOpensPanel(picked(kind), {}), false)
})
