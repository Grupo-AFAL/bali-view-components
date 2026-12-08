import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as ops from '../../../app/components/bali/bpmn_editor/model/operations.js'
import { layoutLanes, insideLane, nodeBox } from '../../../app/components/bali/bpmn_editor/model/geometry.js'
import { doc, lanes, node, flow } from './helpers.js'
import { PALETTE_ITEMS, typeChoices } from '../../../app/components/bali/bpmn_editor/model/catalog.js'
import { evaluate } from '../../../app/components/bali/bpmn_editor/model/rules/engine.js'
import { invoice } from './fixtures.js'
import { routeAll } from '../../../app/components/bali/bpmn_editor/model/routing.js'
import { newId, mintIdsWith } from '../../../app/components/bali/bpmn_editor/model/document.js'

const twoLanes = () => doc({
  lanes: lanes('A', 'B'),
  nodes: [node('s', 'start_event', 'l1', 100, 90), node('t1', 'task', 'l1', 260, 90), node('t2', 'task', 'l2', 460, 270), node('e', 'end_event', 'l2', 660, 270)],
  edges: [flow('f1', 's', 't1'), flow('f2', 't1', 't2'), flow('f3', 't2', 'e')]
})
const byId = (d, id) => d.nodes.find((n) => n.id === id)

test('createNode places the node in the lane under the point, named by family', () => {
  const { doc: d, id } = ops.createNode(twoLanes(), { type: 'task' }, { x: 460, y: 90 }, { names: { task: 'New activity' } })
  const created = byId(d, id)
  assert.equal(created.lane_id, 'l1')
  assert.equal(created.name, 'New activity')
  assert.ok(insideLane(layoutLanes(d), created))
})

test('a new gateway is named by its type, except the exclusive one, which keeps the decision name', () => {
  const names = { gateway: 'Decision', parallel_gateway: 'AND', inclusive_gateway: 'OR' }
  const nameOf = (attrs) => { const { doc: d, id } = ops.createNode(twoLanes(), attrs, { x: 460, y: 90 }, { names }); return byId(d, id).name }
  assert.equal(nameOf({ type: 'parallel_gateway' }), 'AND')
  assert.equal(nameOf({ type: 'inclusive_gateway' }), 'OR')
  assert.equal(nameOf({ type: 'exclusive_gateway' }), 'Decision')
  assert.equal(nameOf({ type: 'exclusive_gateway', marker_visible: false }), 'Decision')
  // A type the host's table has no name for falls back to the family's.
  assert.equal(nameOf({ type: 'complex_gateway' }), 'Decision')
  const split = ops.branchNode(twoLanes(), 't1', { type: 'task' }, 'down', { gateway: 'parallel_gateway', names })
  assert.equal(byId(split.doc, split.gatewayId).name, 'AND')
})

// An overlap is the local arrangement's to resolve (arrange.js), never refused.
test('createNode is blocked outside every lane, not on top of another element', () => {
  assert.equal(ops.createNode(twoLanes(), { type: 'task' }, { x: 400, y: 900 }).error, 'block_lane')
  assert.ok(ops.createNode(twoLanes(), { type: 'task' }, { x: 270, y: 95 }).doc)
  assert.equal('noOverlap' in ops.DEFAULT_POLICY, false)
})

test('a node that does not fit makes its lane grow and carries the next lanes along', () => {
  const { doc: d } = ops.createNode(twoLanes(), { type: 'task' }, { x: 460, y: 170 })
  const layout = layoutLanes(d)
  assert.ok(layout.byId.get('l1').size > 180, 'lane A grew')
  assert.equal(byId(d, 't2').y, byId(twoLanes(), 't2').y + layout.byId.get('l1').size - 180, 'lane B nodes moved with it')
  for (const n of d.nodes) assert.ok(insideLane(layout, n), `${n.id} inside its lane`)
})

test('moveNodes changes lane by the centre and blocks the header, not an overlap', () => {
  const moved = ops.moveNodes(twoLanes(), ['t1'], { x: 600, y: 180 }).doc
  assert.equal(byId(moved, 't1').lane_id, 'l2')
  assert.ok(ops.moveNodes(twoLanes(), ['t1'], { x: 200, y: 180 }).doc)
  assert.equal(ops.moveNodes(twoLanes(), ['t1'], { x: -230, y: 0 }).error, 'block_lane')
  assert.equal(ops.moveNodes(twoLanes(), ['t1'], { x: 0, y: 900 }).error, 'block_lane')
})

test('moving clears the manual waypoints of the connections it touches', () => {
  const d = twoLanes()
  d.edges[1].waypoints = [{ x: 0, y: 0 }, { x: 1, y: 1 }]
  assert.deepEqual(ops.moveNodes(d, ['t1'], { x: 20, y: 0 }).doc.edges[1].waypoints, [])
})

test('one-in, one-out: an activity takes a single sequence flow each way', () => {
  const d = twoLanes()
  assert.equal(ops.connectionError(d, 't1', 'e'), 'block_connection', 'second outgoing')
  assert.equal(ops.connectionError(d, 's', 't2'), 'block_connection', 'second incoming')
  assert.equal(ops.connectionError(d, 't1', 'e', { policy: { ...ops.DEFAULT_POLICY, oneInOneOut: false } }), null)
})

test('connections refuse self, duplicates, a start as target and an end as source', () => {
  const d = twoLanes()
  assert.equal(ops.connectionError(d, 't1', 't1'), 'block_self')
  assert.equal(ops.connectionError(d, 's', 't1'), 'block_duplicate')
  assert.equal(ops.connectionError(d, 'e', 't1'), 'block_end_source')
  d.nodes.push(node('g', 'exclusive_gateway', 'l1', 600, 90))
  assert.equal(ops.connectionError(d, 'g', 's'), 'block_start_target')
})

test('message flows join different participants; associations need an artifact', () => {
  const d = twoLanes()
  d.lanes[1].kind = 'external'
  d.nodes.push(node('a', 'text_annotation', 'l1', 600, 60))
  assert.equal(ops.connectionError(d, 't1', 's', { type: 'message_flow' }), 'block_message_flow')
  assert.equal(ops.connectionError(d, 't1', 't2', { type: 'message_flow' }), null)
  assert.equal(ops.connectionError(d, 't1', 't2', { type: 'association' }), 'block_association')
  assert.equal(ops.connectionError(d, 'a', 't1', { type: 'association' }), null)
  assert.equal(ops.connectionError(d, 'a', 't1'), 'block_artifact_flow')
})

test('an exclusive gateway labels its first branches Yes and No', () => {
  let d = twoLanes()
  d.nodes.push(node('g', 'exclusive_gateway', 'l1', 600, 90), node('x', 'end_event', 'l1', 800, 90), node('y', 'end_event', 'l2', 800, 300), node('z', 'end_event', 'l1', 900, 150))
  const labels = { yes: 'Sí', no: 'No' }
  d = ops.connect(d, 'g', 'x', { labels }).doc
  d = ops.connect(d, 'g', 'y', { labels }).doc
  d = ops.connect(d, 'g', 'z', { labels }).doc
  assert.deepEqual(d.edges.slice(-3).map((e) => e.label ?? ''), ['Sí', 'No', ''])
})

test('reconnect moves one end and resets its port', () => {
  const d = twoLanes()
  d.edges[2].ports = { source: 'bottom', target: 'top' }
  const moved = ops.reconnect(d, 'f3', { target: 't1' }, { policy: { ...ops.DEFAULT_POLICY, oneInOneOut: false } }).doc
  assert.equal(moved.edges[2].target, 't1')
  assert.deepEqual(moved.edges[2].ports, { source: 'bottom', target: 'auto' })
  assert.equal(ops.reconnect(d, 'f3', { target: 't1' }).error, 'block_connection')
})

test('a lane with elements is not deleted and the minimum of lanes holds', () => {
  const d = twoLanes()
  assert.equal(ops.deleteElements(d, { laneIds: ['l2'] }).error, 'block_lane_has_nodes')
  const three = ops.addLane(d, { name: 'C' }).doc
  const laneC = three.lanes[2].id
  assert.ok(ops.deleteElements(three, { laneIds: [laneC] }).doc)
  assert.deepEqual(ops.deleteElements(d, { nodeIds: ['t2', 'e'], laneIds: ['l2'] }), { error: 'block_min_lanes', vars: { count: 2 } })
})

test('deleting a lane closes the gap and deleting a node removes its connections', () => {
  const d = ops.addLane(twoLanes(), { name: 'C' }).doc
  const cId = d.lanes[2].id
  const withNode = ops.createNode(d, { type: 'task' }, { x: 300, y: 450 }).doc
  const removed = ops.deleteElements(withNode, { laneIds: ['l2'], nodeIds: ['t2', 'e'] }).doc
  const moved = removed.nodes.find((n) => n.lane_id === cId)
  assert.ok(insideLane(layoutLanes(removed), moved), 'nodes of the lane after it moved back')
  assert.deepEqual(removed.edges.map((e) => e.id), ['f1'])
})

test('deleting removes the notes of everything that goes, connections and lanes included', () => {
  const d = ops.addLane(twoLanes(), { name: 'C' }).doc
  const laneC = d.lanes[2].id
  const notes = ['t2', 'f2', 'f3', laneC, 't1', 'f1', 'l1', 'pool'].map((target, i) => ({ id: `a${i}`, target_id: target, number: i + 1, text: target }))
  const removed = ops.deleteElements({ ...d, annotations: notes }, { nodeIds: ['t2'], laneIds: [laneC] }).doc
  assert.deepEqual(removed.annotations.map((a) => a.target_id), ['t1', 'f1', 'l1', 'pool'])
})

test('reorderLanes carries every node with its lane', () => {
  const d = ops.reorderLanes(twoLanes(), ['l2', 'l1']).doc
  const layout = layoutLanes(d)
  assert.deepEqual(layout.entries.map((e) => e.id), ['l2', 'l1'])
  for (const n of d.nodes) assert.ok(insideLane(layout, n), `${n.id} inside its lane`)
})

test('resizeLane never shrinks a lane below its content', () => {
  const d = ops.resizeLane(twoLanes(), 'l1', 40).doc
  assert.ok(layoutLanes(d).byId.get('l1').size >= nodeBox(byId(d, 't1')).y + 64)
})

test('setOrientation keeps every node in its lane, in reading order', () => {
  const d = ops.setOrientation(twoLanes(), 'vertical').doc
  const layout = layoutLanes(d)
  assert.equal(d.orientation, 'vertical')
  for (const n of d.nodes) assert.ok(insideLane(layout, n), `${n.id} inside its lane`)
  assert.ok(nodeBox(byId(d, 's')).cy < nodeBox(byId(d, 't1')).cy)
  const back = ops.setOrientation(d, 'horizontal').doc
  for (const n of back.nodes) assert.ok(insideLane(layoutLanes(back), n), `${n.id} back inside`)
})

test('movePool only moves the pool origin', () => {
  const d = ops.movePool(twoLanes(), 40, -10).doc
  assert.deepEqual(d.pool, { x: 40, y: -10 })
  assert.deepEqual(d.nodes, twoLanes().nodes)
})

test('appendNode adds the next element connected, in the chosen direction', () => {
  const d = twoLanes()
  d.nodes.push(node('g', 'exclusive_gateway', 'l1', 450, 90, { name: 'Valid?' }))
  d.edges = d.edges.filter((e) => e.id !== 'f2').concat(flow('fg', 't1', 'g'))
  const { doc: next, id } = ops.appendNode(d, 'g', { type: 'end_event' }, 'right', { labels: { yes: 'Yes', no: 'No' } })
  const created = byId(next, id)
  assert.ok(nodeBox(created).cx > nodeBox(byId(d, 'g')).cx)
  assert.equal(created.lane_id, 'l1')
  assert.deepEqual(next.edges.at(-1), { id: next.edges.at(-1).id, source: 'g', target: id, label: 'Yes' })
})

test('appendNode moves the following nodes along when the spot ahead is taken', () => {
  const d = twoLanes()
  d.edges = d.edges.filter((e) => e.id !== 'f2')
  d.nodes.push(node('t9', 'task', 'l1', 470, 90, { name: 'Next' }))
  const before = nodeBox(byId(d, 't9')).cx
  const { doc: next } = ops.appendNode(d, 't1', { type: 'task' }, 'right')
  assert.ok(nodeBox(byId(next, 't9')).cx > before, 'the node ahead moved')
})

test('appendNode is blocked where there is no room and where the connection is not allowed', () => {
  const d = twoLanes()
  assert.equal(ops.appendNode(d, 't1', { type: 'task' }, 'right').error, 'block_connection', 't1 already has its outgoing flow')
  d.edges = d.edges.filter((e) => e.id !== 'f2')
  assert.equal(ops.appendNode(d, 's', { type: 'task' }, 'left').error, 'block_no_space', 'into the header')
  assert.equal(ops.appendNode(d, 'e', { type: 'task' }, 'right').error, 'block_end_source')
})

// Lanes fitted to their content leave no band beyond the first or last one:
// the edge lane grows instead of the edit being refused.
test('appendNode across the flow past the first or the last lane grows that lane', () => {
  const d = twoLanes()
  d.edges = d.edges.filter((e) => e.id !== 'f2' && e.id !== 'f3')
  const down = ops.appendNode(d, 't2', { type: 'task' }, 'down')
  assert.equal(down.error, undefined)
  const below = byId(down.doc, down.id)
  assert.equal(below.lane_id, 'l2')
  assert.ok(nodeBox(below).cy > nodeBox(byId(d, 't2')).cy)
  assert.ok(insideLane(layoutLanes(down.doc), below), 'inside its lane')
  const up = ops.appendNode(d, 't1', { type: 'task' }, 'up')
  assert.equal(up.error, undefined)
  const above = byId(up.doc, up.id)
  assert.equal(above.lane_id, 'l1')
  assert.ok(nodeBox(above).cy < nodeBox(byId(up.doc, 't1')).cy)
  assert.ok(up.doc.nodes.every((n) => insideLane(layoutLanes(up.doc), n)), 'everything still inside its lane')
})

test('insertOnEdge splits a flow without disconnecting anything and moves the rest along', () => {
  const d = twoLanes()
  const before = nodeBox(byId(d, 't2')).cx
  const { doc: next, id } = ops.insertOnEdge(d, 'f1', { type: 'task' }, { x: 180, y: 90 })
  const ids = next.edges.map((e) => [e.source, e.target])
  assert.ok(ids.some(([s, t]) => s === 's' && t === id))
  assert.ok(ids.some(([s, t]) => s === id && t === 't1'))
  assert.ok(nodeBox(byId(next, 't1')).cx > nodeBox(byId(d, 't1')).cx)
  assert.ok(nodeBox(byId(next, 't2')).cx > before)
  for (const n of next.nodes) assert.ok(insideLane(layoutLanes(next), n), `${n.id} inside its lane`)
})

test('alignNodes lines up across lanes on the flow axis, and only inside a lane across it', () => {
  const d = twoLanes()
  const column = ops.alignNodes(d, ['t1', 't2'], 'vertical').doc
  assert.equal(nodeBox(byId(column, 't1')).cx, nodeBox(byId(column, 't2')).cx)
  assert.equal(byId(column, 't2').lane_id, 'l2')
  assert.equal(ops.alignNodes(d, ['t1', 't2'], 'horizontal').error, 'block_align_horizontal')
  const row = ops.alignNodes(d, ['s', 't1'], 'horizontal').doc
  assert.equal(nodeBox(byId(row, 's')).cy, nodeBox(byId(row, 't1')).cy)
})

test('insertOnEdge refuses a start or end event and keeps the edge id on the first half', () => {
  assert.equal(ops.insertOnEdge(twoLanes(), 'f1', { type: 'end_event' }, { x: 180, y: 90 }).error, 'block_end_source')
  assert.equal(ops.insertOnEdge(twoLanes(), 'f1', { type: 'start_event' }, { x: 180, y: 90 }).error, 'block_start_target')
  const { doc: next, id } = ops.insertOnEdge(twoLanes(), 'f1', { type: 'task' }, { x: 180, y: 90 })
  assert.deepEqual(next.edges.find((e) => e.id === 'f1'), { id: 'f1', source: 's', target: id, ports: { source: 'auto', target: 'auto' }, waypoints: [] })
})

test('deleting a lane clears the waypoints of the nodes it moves', () => {
  const added = ops.addLane(twoLanes(), { name: 'C' })
  const d = ops.reorderLanes(added.doc, [added.id, 'l1', 'l2']).doc
  d.edges[2].waypoints = [{ x: 1, y: 1 }, { x: 2, y: 2 }]
  const removed = ops.deleteElements(d, { laneIds: [added.id] }).doc
  assert.deepEqual(removed.edges[2].waypoints, [])
  assert.deepEqual(removed.nodes.map((n) => n.y), twoLanes().nodes.map((n) => n.y), 'nodes back where they were')
})

test('aligning never pushes a node into the lane header', () => {
  const d = doc({ lanes: lanes('A', 'B'), nodes: [node('s', 'start_event', 'l1', 72, 90), node('t', 'task', 'l2', 129, 270)] })
  assert.equal(ops.alignNodes(d, ['s', 't'], 'vertical').error, 'block_lane')
})

test('a sequence flow does not cross into an external participant', () => {
  const d = twoLanes()
  d.lanes[1].kind = 'external'
  d.edges = d.edges.filter((e) => e.id !== 'f2')
  assert.equal(ops.connectionError(d, 't1', 't2'), 'block_sequence_participants')
  assert.equal(ops.connectionError(d, 't1', 't2', { type: 'message_flow' }), null)
})

// The user's case: "Record payment" already goes up to a new activity; the
// quick menu asked for one more to the right.
const recordPayment = () => doc({
  lanes: lanes('Accounts payable', 'Treasury'),
  nodes: [node('t3', 'task', 'l2', 300, 270, { name: 'Record payment' }), node('up', 'task', 'l1', 300, 90, { name: 'New activity' })],
  edges: [flow('f5', 't3', 'up')]
})

test('a second way out of an activity is a split: a gateway after it, the existing way through it, the new element as its second branch', () => {
  const d = recordPayment()
  assert.equal(ops.appendNode(d, 't3', { type: 'task' }, 'right').error, 'block_connection', 'R02 still holds')
  assert.deepEqual(ops.branchPoint(d, 't3'), { edge: d.edges[0], split: null })
  assert.equal(ops.branchNode(d, 't3', { type: 'task' }, 'right').error, 'block_needs_gateway')

  const { doc: next, id, gatewayId } = ops.branchNode(d, 't3', { type: 'task' }, 'right', { gateway: 'exclusive_gateway', labels: { yes: 'Yes', no: 'No' } })
  const gateway = byId(next, gatewayId)
  assert.equal(gateway.type, 'exclusive_gateway')
  const pairs = next.edges.map((e) => [e.source, e.target])
  assert.deepEqual(pairs.filter(([s]) => s === 't3'), [['t3', gatewayId]], 'the activity keeps one way out')
  assert.ok(pairs.some(([s, t]) => s === gatewayId && t === 'up'), 'the existing way passes through the gateway')
  assert.ok(pairs.some(([s, t]) => s === gatewayId && t === id), 'the new element is a branch')
  assert.ok(nodeBox(byId(next, id)).cx > nodeBox(gateway).cx, 'in the direction asked for')
  assert.ok(next.edges.filter((e) => e.source === gatewayId).every((e) => !e.label), 'branches of a new gateway are left to be named (R03)')
})

test('when the way out already leads to a splitting gateway, the new element is one more branch of it', () => {
  const d = recordPayment()
  const first = ops.branchNode(d, 't3', { type: 'task' }, 'right', { gateway: 'parallel_gateway' })
  const again = ops.branchNode(first.doc, 't3', { type: 'end_event' }, 'down', { gateway: 'exclusive_gateway' })
  assert.equal(again.gatewayId, first.gatewayId)
  assert.equal(again.doc.nodes.filter((n) => n.type.endsWith('_gateway')).length, 1, 'no second gateway')
  assert.equal(again.doc.edges.filter((e) => e.source === first.gatewayId).length, 3)
})

test('a connection refused for that reason can be made through a gateway', () => {
  const d = recordPayment()
  d.nodes.push(node('e', 'end_event', 'l2', 600, 270))
  assert.equal(ops.connectionError(d, 't3', 'e'), 'block_connection')
  const { doc: next, gatewayId } = ops.connectThroughGateway(d, 't3', 'e')
  assert.ok(next.edges.some((e) => e.source === gatewayId && e.target === 'e'))
  assert.ok(next.edges.some((e) => e.source === gatewayId && e.target === 'up'))
})

test('the Yes/No decision can be the gateway a split inserts', () => {
  const { doc: next, gatewayId } = ops.branchNode(recordPayment(), 't3', { type: 'task' }, 'right', { gateway: { type: 'exclusive_gateway', marker_visible: false } })
  assert.deepEqual(byId(next, gatewayId).marker_visible, false)
  assert.equal(byId(next, gatewayId).type, 'exclusive_gateway')
})

// Rework (AFAL ACT-13, COM-22): Calculate → Validate → ¿Correct? → No goes
// back to Calculate, which already has its way in.
const rework = () => doc({
  lanes: lanes('Payroll'),
  nodes: [node('s', 'start_event', 'l1', 80, 90), node('calc', 'task', 'l1', 260, 90, { name: 'Calculate' }),
    node('val', 'task', 'l1', 460, 90, { name: 'Validate' }), node('ok', 'exclusive_gateway', 'l1', 640, 90, { marker_visible: false, name: 'Correct?' }),
    node('e', 'end_event', 'l1', 800, 90)],
  edges: [flow('f1', 's', 'calc'), flow('f2', 'calc', 'val'), flow('f3', 'val', 'ok'), flow('f4', 'ok', 'e', { label: 'Yes' })]
})

test('a way back into an activity that already has its way in enters through a merging XOR placed before it', () => {
  const d = rework()
  assert.equal(ops.connectionError(d, 'ok', 'calc'), 'block_connection')
  assert.deepEqual(ops.gatewaysNeeded(d, 'ok', 'calc'), { split: false, merge: true })
  const { doc: next, gatewayId } = ops.connectThroughGateway(d, 'ok', 'calc')
  const merge = byId(next, gatewayId)
  assert.equal(merge.type, 'exclusive_gateway')
  assert.notEqual(merge.marker_visible, false, 'a plain XOR, not a Yes/No decision')
  assert.equal(merge.name, '', 'a merge is left unnamed')
  const into = (id) => next.edges.filter((e) => e.target === id).map((e) => e.source).sort()
  assert.deepEqual(into('calc'), [gatewayId], 'the activity keeps one way in')
  assert.deepEqual(into(gatewayId), ['ok', 's'])
  // A second return reuses that XOR.
  const again = ops.connectThroughGateway({ ...next, edges: next.edges.filter((e) => e.source !== 'ok' || e.target !== gatewayId) }, 'ok', 'calc')
  assert.equal(again.gatewayId, gatewayId)
})

// R2: what recording the demo video showed.
const boxesCross = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const crossesAnyNode = (doc, route, ends) => doc.nodes.filter((n) => !ends.includes(String(n.id))).some((n) => {
  const box = nodeBox(n)
  return route.points.some((p, i) => {
    if (!i) return false
    const a = route.points[i - 1]
    const seg = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(a.x - p.x) || 1, h: Math.abs(a.y - p.y) || 1 }
    return boxesCross(seg, { x: box.x + 2, y: box.y + 2, w: box.w - 4, h: box.h - 4 })
  })
})

test('«Branch with» a Yes/No decision after «Record payment»: «Yes» goes on straight, «No» beside it, both untangled', () => {
  const d = invoice()
  const labels = { yes: 'Sí', no: 'No' }
  const decision = { type: 'exclusive_gateway', marker_visible: false }
  const { doc: next, id, gatewayId } = ops.branchNode(d, 't3', { type: 'task' }, 'right', { gateway: decision, labels })
  const gateway = byId(next, gatewayId)
  const out = next.edges.filter((e) => e.source === gatewayId)
  assert.deepEqual(out.map((e) => [e.target, e.label]).sort(), [[id, 'No'], ['t4', 'Sí']].sort())
  assert.ok(Math.abs(nodeBox(byId(next, 't4')).cy - nodeBox(gateway).cy) < 1, '«Yes» stays on the gateway’s row')
  assert.ok(nodeBox(byId(next, id)).cy > nodeBox(gateway).cy, '«No» leaves beside it, below')
  for (const n of next.nodes) {
    assert.ok(next.nodes.every((m) => m === n || m.type === 'text_annotation' || n.type === 'text_annotation' || !boxesCross(nodeBox(n), nodeBox(m))), `${n.id} overlaps nothing`)
  }
  const routes = routeAll(next)
  for (const e of out) assert.equal(crossesAnyNode(next, routes.get(String(e.id)), [gatewayId, String(e.target)]), false, `${e.label} crosses no element`)
})

test('an exclusive or inclusive split still leaves its new ways unnamed', () => {
  for (const type of ['exclusive_gateway', 'inclusive_gateway']) {
    const { doc: next, gatewayId } = ops.branchNode(invoice(), 't3', { type: 'task' }, 'right', { gateway: type, labels: { yes: 'Yes', no: 'No' } })
    assert.ok(next.edges.filter((e) => e.source === gatewayId).every((e) => !e.label), type)
  }
})

test('the merge of a way back goes right before the target, in its lane, when the way in comes from the lane above', () => {
  // The video's flow: the request is sent from the lane above, straight over «Review documents».
  const d = doc({
    lanes: lanes('Requester', 'Purchasing'),
    nodes: [node('send', 'task', 'l1', 300, 90, { name: 'Send request' }), node('review', 'task', 'l2', 300, 270, { name: 'Review documents' }),
      node('fix', 'task', 'l2', 600, 400, { name: 'Ask for a correction' })],
    edges: [flow('f1', 'send', 'review'), flow('f2', 'review', 'fix')]
  })
  d.lanes[1].size = 300
  const { doc: next, gatewayId } = ops.connectThroughGateway(d, 'fix', 'review')
  const merge = nodeBox(byId(next, gatewayId))
  const review = nodeBox(byId(next, 'review'))
  assert.equal(byId(next, gatewayId).lane_id, 'l2', 'in the target’s lane')
  assert.ok(Math.abs(merge.cy - review.cy) < 1, 'on the target’s row')
  assert.ok(merge.x + merge.w < review.x, 'before the target along the flow')
  const routes = routeAll(next)
  for (const e of next.edges) assert.equal(crossesAnyNode(next, routes.get(String(e.id)), [String(e.source), String(e.target)]), false, `${e.source} → ${e.target} crosses no element`)
})

test('down into an external lane, the quick menu keeps the new element in its own lane and grows it', () => {
  const d = doc({
    lanes: [...lanes('Purchasing'), { id: 'x', name: 'Supplier', kind: 'external', order: 2, size: 160 }],
    nodes: [node('g', 'exclusive_gateway', 'l1', 300, 90, { marker_visible: false, name: 'Complete?' })]
  })
  const result = ops.appendNode(d, 'g', { type: 'task' }, 'down')
  assert.equal(result.error, undefined, 'not refused')
  const created = byId(result.doc, result.id)
  assert.equal(created.lane_id, 'l1')
  const layout = layoutLanes(result.doc)
  const own = layout.byId.get('l1')
  const box = nodeBox(created)
  assert.ok(box.y + box.h <= own.offset + own.size, 'inside the grown lane')
  assert.ok(box.cy > nodeBox(byId(result.doc, 'g')).cy, 'below its source')
})

// A comparison by id against a published version would take a deletion
// and a creation for a rename if the new element inherited the deleted id.
test('a node created after deleting the newest one does not inherit its id', () => {
  const minted = new Set()
  let d = twoLanes()
  for (let i = 0; i < 50; i++) {
    const created = ops.createNode(d, { type: 'task' }, { x: 460, y: 90 })
    assert.ok(!minted.has(created.id), `${created.id} was minted before`)
    minted.add(created.id)
    d = ops.deleteElements(created.doc, { nodeIds: [created.id] }).doc
  }
})

test('ids are minted from the random source a replay seeds, and never collide with one taken', () => {
  const draws = [0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
  mintIdsWith(() => draws.shift() ?? 0.5)
  try {
    const taken = doc({ lanes: lanes('A'), nodes: [node('n_000000', 'task', 'l1', 100, 90)] })
    assert.equal(newId(taken, 'n_'), 'n_iiiiii')
  } finally {
    mintIdsWith(null)
  }
})

test("the quick menu adds after a node in an external participant's lane, as a hand-drawn flow may", () => {
  const participants = lanes('Us', 'Partner')
  participants[1].kind = 'external'
  const d = doc({ lanes: participants, nodes: [node('p', 'task', 'l2', 200, 270), node('q', 'task', 'l2', 500, 270)] })

  assert.equal(ops.connectionError(d, 'p', 'q'), null)
  const result = ops.appendNode(d, 'p', { type: 'task' }, 'right')
  assert.equal(result.error, undefined)
  assert.equal(result.doc.nodes.find((n) => n.id === result.id).lane_id, 'l2')
})

// #1694: replacing a gateway or an event meant deleting it, and its connections with it.
const decision = () => doc({
  lanes: lanes('A', 'B'),
  nodes: [
    node('s', 'start_event', 'l1', 100, 90, { name: 'Begin' }), node('t1', 'task', 'l1', 260, 90),
    node('g', 'exclusive_gateway', 'l1', 420, 90, { name: 'Decision', documentation: 'why', fields: { owner: 'x' } }),
    node('t2', 'task', 'l1', 600, 90), node('t3', 'task', 'l2', 600, 270),
    node('w', 'intermediate_catch_event', 'l2', 800, 270, { name: 'Wait', event_definition: { kind: 'timer', expression: 'PT1H' } })
  ],
  edges: [flow('f0', 's', 't1'), flow('f1', 't1', 'g'), flow('f2', 'g', 't2', { label: 'Yes' }), flow('f3', 'g', 't3', { label: 'No' }), flow('f4', 't3', 'w')],
  annotations: [{ id: 'a1', target_id: 'g', number: 1, text: 'note' }]
})
const TYPE_NAMES = { gateway: 'Decision', parallel_gateway: 'AND', inclusive_gateway: 'OR', start: 'Begin', event: 'Wait' }

test('changeNodeType turns a gateway into another where it stands: id, connections, notes, place and fields stay', () => {
  const before = decision()
  const { doc: d } = ops.changeNodeType(before, 'g', { type: 'inclusive_gateway' }, { names: TYPE_NAMES })
  const g = byId(d, 'g')
  assert.equal(g.type, 'inclusive_gateway')
  assert.deepEqual([g.x, g.y, g.lane_id, g.documentation, g.fields], [395, 65, 'l1', 'why', { owner: 'x' }])
  assert.deepEqual(d.edges, before.edges, 'every connection as it was, labels included')
  assert.deepEqual(d.annotations, before.annotations)
  assert.equal(g.name, 'OR', 'the default name it never changed follows the type')
})

test('changeNodeType keeps a name the person wrote, and replaces every attribute of the old type', () => {
  const named = ops.updateNode(decision(), 'g', { name: 'Is it valid?', marker_visible: false }).doc
  const g = byId(ops.changeNodeType(named, 'g', { type: 'event_based_gateway', instantiate: true, event_gateway_type: 'parallel' }, { names: TYPE_NAMES }).doc, 'g')
  assert.equal(g.name, 'Is it valid?')
  assert.equal('marker_visible' in g, false)
  assert.deepEqual([g.type, g.instantiate, g.event_gateway_type], ['event_based_gateway', true, 'parallel'])
  const back = byId(ops.changeNodeType({ ...named, nodes: named.nodes.map((n) => (n.id === 'g' ? g : n)) }, 'g', { type: 'exclusive_gateway' }, { names: TYPE_NAMES }).doc, 'g')
  assert.deepEqual(['instantiate' in back, 'event_gateway_type' in back], [false, false])
})

test('a gateway that turns parallel drops the labels of its ways out, and only those', () => {
  const { doc: d } = ops.changeNodeType(decision(), 'g', { type: 'parallel_gateway' }, { names: TYPE_NAMES })
  assert.equal(byId(d, 'g').name, 'AND')
  assert.deepEqual(d.edges.map((e) => e.label || ''), ['', '', '', '', ''])
  assert.deepEqual(d.edges.map((e) => [e.id, e.source, e.target]), decision().edges.map((e) => [e.id, e.source, e.target]))
})

test('changeNodeType changes an event’s definition; a timer that stays a timer keeps its expression', () => {
  const toMessage = byId(ops.changeNodeType(decision(), 'w', { type: 'intermediate_catch_event', event_definition: { kind: 'message' } }).doc, 'w')
  assert.deepEqual(toMessage.event_definition, { kind: 'message' })
  const plain = byId(ops.changeNodeType(decision(), 's', { type: 'start_event', event_definition: { kind: 'timer' } }).doc, 's')
  assert.deepEqual(plain.event_definition, { kind: 'timer' })
  const none = byId(ops.changeNodeType({ ...decision(), nodes: decision().nodes.map((n) => (n.id === 's' ? plain : n)) }, 's', { type: 'start_event', event_definition: undefined }).doc, 's')
  assert.equal('event_definition' in none && none.event_definition !== undefined, false)
})

test('changeNodeType refuses nothing and changes nothing outside its family, or to the type it already is', () => {
  const before = decision()
  assert.equal(ops.changeNodeType(before, 'g', { type: 'task' }).doc, before, 'a gateway does not become an activity')
  assert.equal(ops.changeNodeType(before, 't1', { type: 'sub_process' }).doc, before, 'a task does not become a sub-process')
  const linked = ops.updateNode(before, 't1', { type: 'sub_process', reference: { id: '7', label: 'Linked' } }).doc
  assert.equal(ops.changeNodeType(linked, 't1', { type: 'task' }).doc, linked, 'nor a sub-process a task: it is tied to an entity of the app')
  assert.equal(ops.changeNodeType(before, 'g', { type: 'exclusive_gateway' }).doc, before, 'the same type is no edit, so no undo step')
  assert.equal(ops.changeNodeType(before, 'missing', { type: 'parallel_gateway' }).doc, before)
})

test('typeChoices offers a task every task, a gateway every gateway, an event the events of its own group, anything else nothing', () => {
  assert.deepEqual(typeChoices({ type: 'parallel_gateway' }), Object.keys(PALETTE_ITEMS).filter((k) => PALETTE_ITEMS[k].group === 'gateways'))
  assert.ok(typeChoices({ type: 'start_event' }).every((k) => PALETTE_ITEMS[k].node.type === 'start_event'))
  assert.ok(typeChoices({ type: 'end_event', event_definition: { kind: 'terminate' } }).includes('end_event'))
  assert.ok(typeChoices({ type: 'intermediate_catch_event', event_definition: { kind: 'timer' } }).includes('message_throw_event'))
  assert.deepEqual(typeChoices({ type: 'task' }), ['task', 'user_task', 'service_task', 'send_task', 'receive_task', 'script_task', 'business_rule_task', 'manual_task'])
  assert.deepEqual(typeChoices({ type: 'sub_process' }), [])
  assert.deepEqual(typeChoices({ type: 'text_annotation' }), [])
  assert.deepEqual(typeChoices({ type: 'something_else' }), [])
})

test('changeNodeType turns a task into another kind of task: its size, its fields, its name and its connections stay', () => {
  const before = ops.updateNode(decision(), 't1', { name: 'Validate invoice', width: 200, height: 80, fields: { duration: 15 } }).doc
  const { doc: d } = ops.changeNodeType(before, 't1', { type: 'user_task' }, { names: { task: 'New activity' } })
  const { id, lane_id: lane, ...task } = byId(d, 't1')
  assert.deepEqual([id, lane, task.type, task.name, task.width, task.height, task.fields], ['t1', 'l1', 'user_task', 'Validate invoice', 200, 80, { duration: 15 }])
  assert.deepEqual(d.edges, before.edges)
})

// The select refuses nothing: what a new type may not be connected to is listed, not blocked.
test('changeNodeType to a type its connections do not suit leaves it to the rules', () => {
  const before = decision()
  const { doc: d } = ops.changeNodeType(before, 'g', { type: 'event_based_gateway' }, { names: TYPE_NAMES })
  assert.equal(byId(d, 'g').type, 'event_based_gateway')
  const rules = (document) => evaluate(document, {}, null).filter((issue) => issue.element_id === 'g').map((issue) => issue.rule)
  assert.equal(rules(before).includes('B01'), false)
  assert.ok(rules(d).includes('B01'), `an event-based gateway that leads to tasks: ${rules(d)}`)
})

test('a sequence flow across participants is refused while B13 is on, whatever B02 says', () => {
  const d = twoLanes()
  d.lanes[1].kind = 'external'
  d.edges = d.edges.filter((e) => e.id !== 'f2')
  assert.equal(ops.connectionError(d, 't1', 't2', { policy: { ...ops.DEFAULT_POLICY, messageFlowParticipants: false } }), 'block_sequence_participants')
  assert.equal(ops.connectionError(d, 't1', 't2', { policy: { ...ops.DEFAULT_POLICY, sequenceParticipants: false } }), null)
})

test('making a lane external under its sequence flows is refused while B13 is on', () => {
  assert.equal(ops.updateLane(twoLanes(), 'l2', { kind: 'external' }).error, 'block_sequence_participants')
  const lifted = ops.updateLane(twoLanes(), 'l2', { kind: 'external' }, { policy: { ...ops.DEFAULT_POLICY, sequenceParticipants: false } })
  assert.equal(lifted.doc.lanes[1].kind, 'external')
  assert.equal(ops.updateLane(twoLanes(), 'l2', { name: 'Treasury' }).doc.lanes[1].name, 'Treasury')
})

test('moving a connected element into an external lane is refused while B13 is on', () => {
  const d = twoLanes()
  d.lanes.push({ id: 'x', name: 'Bank', kind: 'external', order: 3, size: 180 })
  assert.equal(ops.moveNodes(d, ['t2'], { x: 0, y: 180 }).error, 'block_sequence_participants')
  assert.equal(byId(ops.moveNodes(d, ['t2'], { x: 0, y: 180 }, { policy: { ...ops.DEFAULT_POLICY, sequenceParticipants: false } }).doc, 't2').lane_id, 'x')
  assert.ok(ops.moveNodes(d, ['t2'], { x: 40, y: 0 }).doc, 'a move inside its lane goes through')
})
