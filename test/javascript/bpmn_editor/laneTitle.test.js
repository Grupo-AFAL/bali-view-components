// A lane is never narrower than its title on the main axis (geometry.js
// laneMinSize). In Node there is no canvas: titleWidth estimates by letters.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as ops from '../../../app/components/bali/bpmn_editor/model/operations.js'
import { load } from '../../../app/components/bali/bpmn_editor/model/load.js'
import { arrange } from '../../../app/components/bali/bpmn_editor/model/arrange.js'
import { hostEventHandlers } from '../../../app/components/bali/bpmn_editor/model/hostEvents.js'
import {
  laneMinSize, titleWidth, layoutLanes, MIN_LANE_SIZE, MAX_TITLE_LINE, TITLE_ROOM
} from '../../../app/components/bali/bpmn_editor/model/geometry.js'
import { doc, lanes, node } from './helpers.js'

const LONG = 'Administración de Mantenimiento'
const HUGE = 'Dirección Corporativa de Recursos Humanos, Desarrollo Organizacional y Relaciones Laborales'
const sizeOf = (d, id) => layoutLanes(d).byId.get(id).size

test('a short title asks nothing beyond the minimum lane size', () => {
  assert.equal(laneMinSize({ name: 'Tesorería' }, 'vertical'), MIN_LANE_SIZE.vertical)
  assert.equal(laneMinSize({ name: '' }, 'horizontal'), MIN_LANE_SIZE.horizontal)
  assert.equal(laneMinSize({}, 'vertical'), MIN_LANE_SIZE.vertical)
})

test('a long title asks for its whole width plus the header padding and the pending marker', () => {
  for (const orientation of ['horizontal', 'vertical']) {
    const min = laneMinSize({ name: LONG }, orientation)
    assert.ok(min >= titleWidth(LONG) + TITLE_ROOM[orientation], `${orientation}: ${min}`)
    assert.equal(min % 10, 0)
  }
  assert.ok(laneMinSize({ name: LONG }, 'vertical') > MIN_LANE_SIZE.vertical)
})

test('the width is measured in upper case, as the header draws it, and ignores the spaces around it', () => {
  assert.equal(titleWidth('cuentas por pagar'), titleWidth('CUENTAS POR PAGAR'))
  assert.equal(titleWidth('  Tesorería  '), titleWidth('Tesorería'))
  assert.equal(titleWidth(null), 0)
})

test('past MAX_TITLE_LINE a title wraps to a second line instead of widening the lane further', () => {
  assert.ok(titleWidth(HUGE) > MAX_TITLE_LINE)
  const cap = Math.ceil((MAX_TITLE_LINE + TITLE_ROOM.vertical) / 10) * 10
  assert.equal(laneMinSize({ name: HUGE }, 'vertical'), cap)
  assert.equal(laneMinSize({ name: HUGE + HUGE }, 'vertical'), cap)
})

const vertical = (names, extra = {}) => doc({
  orientation: 'vertical',
  lanes: lanes(...names).map((l) => ({ ...l, size: 160 })),
  ...extra
})

test('a new lane is born wide enough for its name', () => {
  const { doc: d, id } = ops.addLane(vertical(['A']), { name: LONG })
  assert.equal(sizeOf(d, id), laneMinSize({ name: LONG }, 'vertical'))
})

test('renaming a lane widens it and carries the next lanes and their nodes along; a shorter name shrinks nothing', () => {
  const before = vertical(['A', 'B'], { nodes: [node('t', 'task', 'l2', 240, 200)] })
  const renamed = ops.updateLane(before, 'l1', { name: LONG }).doc
  const grown = laneMinSize({ name: LONG }, 'vertical') - 160
  assert.equal(sizeOf(renamed, 'l1'), 160 + grown)
  assert.equal(renamed.nodes[0].x, before.nodes[0].x + grown)

  const shortened = ops.updateLane(renamed, 'l1', { name: 'A' }).doc
  assert.equal(sizeOf(shortened, 'l1'), 160 + grown)
})

test('the app’s lane-update answer widens the lane as a rename does', () => {
  const docRef = { current: vertical(['A', 'B']) }
  const handlers = hostEventHandlers({
    reload: () => {},
    apply: (operation) => { const result = operation(docRef.current); docRef.current = result.doc; return result },
    docRef
  })
  handlers['bali-bpmn:lane-update']({ detail: { client_lane_id: 'l2', name: LONG } })
  assert.equal(sizeOf(docRef.current, 'l2'), laneMinSize({ name: LONG }, 'vertical'))
})

test('a lane cannot be resized under its title', () => {
  const d = vertical([LONG])
  const wide = ops.updateLane(d, 'l1', { name: LONG }).doc
  const { doc: resized, clamped } = ops.resizeLane(wide, 'l1', 100)
  assert.equal(sizeOf(resized, 'l1'), laneMinSize({ name: LONG }, 'vertical'))
  assert.equal(clamped, true)
})

test('a saved lane narrower than its title opens wide enough, its neighbours moved along, its nodes left alone', () => {
  const saved = vertical([LONG, 'B'], { nodes: [node('t', 'task', 'l1', 80, 200), node('u', 'task', 'l2', 240, 200)] })
  const opened = load(saved)
  const grown = laneMinSize({ name: LONG }, 'vertical') - 160
  assert.equal(sizeOf(opened, 'l1'), 160 + grown)
  assert.equal(opened.nodes.find((n) => n.id === 't').x, saved.nodes[0].x)
  assert.equal(opened.nodes.find((n) => n.id === 'u').x, saved.nodes[1].x + grown)
})

test('opening a document whose lanes already fit their titles changes nothing', () => {
  const saved = vertical(['A', 'B'])
  assert.deepEqual(load(saved).lanes, saved.lanes)
})

test('Tidy up never squeezes a lane under its title', () => {
  const d = load(vertical([LONG, 'B'], { nodes: [node('t', 'task', 'l1', 120, 200)] }))
  assert.equal(sizeOf(arrange(d), 'l1'), laneMinSize({ name: LONG }, 'vertical'))
})

test('turning the diagram keeps every lane at least as long as its title in the new orientation', () => {
  const d = ops.setOrientation(load(doc({ lanes: lanes(LONG, 'B') })), 'vertical').doc
  assert.ok(sizeOf(d, 'l1') >= laneMinSize({ name: LONG }, 'vertical'))
})
