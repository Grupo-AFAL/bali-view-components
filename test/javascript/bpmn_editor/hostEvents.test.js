import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hostEventHandlers, replayThenReady } from '../../../app/components/bali/bpmn_editor/model/hostEvents.js'
import { hostEventQueue } from '../../../app/components/bali/bpmn_editor/hostEventQueue.js'

const send = (target, name, detail) => target.dispatchEvent(new CustomEvent(`bali-bpmn:${name}`, { detail }))

// The editor around the handlers: a document the operations run against.
function editor (doc) {
  const docRef = { current: doc }
  const selected = []
  const handlers = hostEventHandlers({
    reload: () => {},
    apply: (operation) => { const result = operation(docRef.current); if (!result.error) docRef.current = result.doc; return result },
    docRef,
    onSelect: (id) => selected.push(id)
  })
  return { docRef, selected, handlers }
}

const lanes = (...list) => ({ lanes: list, nodes: [], edges: [], annotations: [] })

// An app that answers `ready` with a select: that select is the last word, not
// the one it sent before the island listened.
test('the queued events are applied before ready, so what the app sends on ready wins', async () => {
  const element = new EventTarget()
  const queue = hostEventQueue(element)
  send(element, 'select', { node_id: 'A' })
  const { selected, handlers } = editor(lanes())
  element.addEventListener('bali-bpmn:select', (event) => handlers[event.type](event))
  element.addEventListener('bali-bpmn:ready', () => send(element, 'select', { node_id: 'B' }))

  replayThenReady(queue.take(), (event) => handlers[event.type](event), () => send(element, 'ready', {}))
  await Promise.resolve()

  assert.deepEqual(selected, ['A', 'B'])
})

test('a lane assignee created in the drawer keeps the name the person gave the lane, as picking it in the search does', () => {
  const { docRef, handlers } = editor(lanes({ id: 'l1', name: 'Accounts payable' }, { id: 'l2', name: '' }))
  const created = (laneId, label) => handlers['bali-bpmn:lane-assignee-created']({ detail: { client_lane_id: laneId, assignee: { id: '9', label } } })

  created('l1', 'Finance team')
  created('l2', 'Treasury')

  assert.deepEqual(docRef.current.lanes.map((l) => [l.name, l.assignee.label]), [['Accounts payable', 'Finance team'], ['Treasury', 'Treasury']])
})

test('a reference or an assignee the host creates with a URL that is not a path or http(s) is kept without it', () => {
  const doc = { lanes: [{ id: 'l1', name: '' }], nodes: [{ id: 'n1', type: 'sub_process', lane_id: 'l1', x: 0, y: 0 }], edges: [], annotations: [] }
  const { docRef, handlers } = editor(doc)

  handlers['bali-bpmn:reference-created']({ detail: { client_node_id: 'n1', reference: { id: '1', label: 'Onboarding', url: 'mailto:a@b.c' } } })
  handlers['bali-bpmn:lane-assignee-created']({ detail: { client_lane_id: 'l1', assignee: { id: '2', label: 'Finance', url: 'java\tscript:alert(1)' } } })

  assert.deepEqual(docRef.current.nodes[0].reference, { id: '1', label: 'Onboarding', url: null })
  assert.deepEqual(docRef.current.lanes[0].assignee, { id: '2', label: 'Finance', url: null })
})

test('a path or http(s) URL from the host is kept as sent', () => {
  const doc = { lanes: [{ id: 'l1', name: '' }], nodes: [{ id: 'n1', type: 'sub_process', lane_id: 'l1', x: 0, y: 0 }], edges: [], annotations: [] }
  const { docRef, handlers } = editor(doc)

  handlers['bali-bpmn:reference-created']({ detail: { client_node_id: 'n1', reference: { id: '1', label: 'Onboarding', url: '/procedures/1' } } })
  handlers['bali-bpmn:lane-assignee-created']({ detail: { client_lane_id: 'l1', assignee: { id: '2', label: 'Finance', url: 'https://example.com/p/2' } } })

  assert.equal(docRef.current.nodes[0].reference.url, '/procedures/1')
  assert.equal(docRef.current.lanes[0].assignee.url, 'https://example.com/p/2')
})

// `bali-bpmn:lane-update`: the answer of the app's lane panel (urls.lane_panel).
const laneUpdate = (handlers, detail) => handlers['bali-bpmn:lane-update']({ detail })

test('a lane update from the app sets the name, the kind and the assignee in one step', () => {
  const applied = []
  const docRef = { current: lanes({ id: 'l1', name: 'Old', kind: 'internal' }) }
  const handlers = hostEventHandlers({
    reload: () => {},
    apply: (operation) => { applied.push(operation); const result = operation(docRef.current); docRef.current = result.doc; return result },
    docRef
  })

  laneUpdate(handlers, { client_lane_id: 'l1', name: 'Supplier', kind: 'external', assignee: { id: 'party:4', label: 'Supplier', group: 'External', url: '/parties/4' } })

  assert.equal(applied.length, 1)
  assert.deepEqual(docRef.current.lanes[0], { id: 'l1', name: 'Supplier', kind: 'external', assignee: { id: 'party:4', label: 'Supplier', group: 'External', url: '/parties/4' } })
})

test('a lane update with assignee null removes it, and a key left out keeps what the lane has', () => {
  const { docRef, handlers } = editor(lanes({ id: 'l1', name: 'Treasury', kind: 'internal', assignee: { id: '2', label: 'Finance' } }))

  laneUpdate(handlers, { client_lane_id: 'l1', assignee: null })

  assert.deepEqual(docRef.current.lanes[0], { id: 'l1', name: 'Treasury', kind: 'internal', assignee: null })
})

test('a lane update for a lane that is not there, or with a kind the editor does not draw, is dropped', () => {
  const doc = lanes({ id: 'l1', name: 'Treasury', kind: 'internal' })
  const { docRef, handlers } = editor(doc)

  laneUpdate(handlers, { client_lane_id: 'l9', name: 'Ghost', kind: 'internal', assignee: null })
  laneUpdate(handlers, { client_lane_id: 'l1', name: 'Partner', kind: 'partner', assignee: null })
  laneUpdate(handlers, { name: 'No lane' })

  assert.equal(docRef.current, doc)
})

test('a lane update keeps an assignee URL only when it is a path or http(s)', () => {
  const { docRef, handlers } = editor(lanes({ id: 'l1', name: '' }))

  laneUpdate(handlers, { client_lane_id: 'l1', name: 'Finance', kind: 'internal', assignee: { id: '2', label: 'Finance', url: 'javascript:alert(1)' } })

  assert.equal(docRef.current.lanes[0].assignee.url, null)
})

test('turning a lane external under a sequence flow that would cross to it is refused, as the checkbox is', () => {
  const doc = {
    lanes: [{ id: 'l1', name: 'Sales', kind: 'internal' }, { id: 'l2', name: 'Billing', kind: 'internal' }],
    nodes: [{ id: 'a', type: 'task', lane_id: 'l1', x: 0, y: 0 }, { id: 'b', type: 'task', lane_id: 'l2', x: 200, y: 0 }],
    edges: [{ id: 'e1', type: 'sequence_flow', source: 'a', target: 'b' }],
    annotations: []
  }
  const { docRef, handlers } = editor(doc)

  laneUpdate(handlers, { client_lane_id: 'l2', name: 'Billing', kind: 'external', assignee: null })

  assert.equal(docRef.current, doc)
})
