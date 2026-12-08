// The local arrangement, run after every edit that changes the structure. It
// keeps what the user placed where they placed it and only fixes what
// collides or what a deletion emptied:
//
// - Every element owns a footprint: its shape, its name and its pending badge.
// - Walking along the flow, an element whose footprint runs into one already
//   placed in the same row moves FORWARD along the flow until it is clear —
//   and so do the ones after it, one collision at a time.
// - A deletion that leaves a stretch of the flow axis empty in every lane,
//   wider than a column, closes it: what lies beyond moves back, all lanes
//   together, so the arrangement before the gap and across lanes is kept.
// - Flow elements stay clear of the lane header.
// - Each lane then fits its content, growing or shrinking, with the lanes
//   after it moving along, and the shared length follows the content (no
//   long empty tail).
// - Positions snap to a 10 px grid (Method and Style's uniform spacing).
//
// Pure and idempotent: arranging an arranged document returns it unchanged
// (same object), so an edit and its arrangement are one undo step.
import { isFlowNode, isArtifactLike } from './catalog.js'
import { layoutLanes, nodeBox, laneMinSize, orientationOf } from './geometry.js'
import { nodeLabelBox, badgeBox } from './labels.js'
import { routeDiagram, STUB, CHANNEL } from './router.js'

export const GRID = 10
export const GAP_ALONG = 80 // between neighbours on the flow axis: two port stubs and two channels
// How close two shapes may be left by hand before one of them moves: room for
// the arrowhead of the connection between them along the flow, and for the
// pending badge (9 px over the corner) across it. The gaps above are where the
// editor puts things by itself; these, the least a person may leave. A
// connection that finds no way through is still given room (makeRoom).
const MIN_ALONG = 20
// Between two names, which touching would read as one.
const LABEL_GAP = 4
export const LANE_PAD = 20
export const HEADER_GAP = 40
// Column to column along the flow in "Tidy up" (layout.js) — and the widest
// empty stretch a deletion may leave.
export const STEP = { horizontal: 230, vertical: 150 }

const snap = (v) => Math.round(v / GRID) * GRID
const snapCenter = (start, size) => snap(start + size / 2) - size / 2
// The first centre on the grid at or past `start`: forward, never back into what it clears.
const snapCenterForward = (start, size) => Math.ceil((start + size / 2) / GRID) * GRID - size / 2

// What an element draws, each as an offset box relative to the node's x/y.
// The footprint is their bounding box, which is what a lane has to hold; two
// elements collide by their parts, since a gateway's name stands above its
// row and takes none of the room between its diamond and the activity before.
function parts (node, orientation) {
  const box = nodeBox(node)
  const offset = (kind, p) => ({ kind, dx: p.x - box.x, dy: p.y - box.y, w: p.w, h: p.h })
  const list = [offset('shape', box)]
  const label = nodeLabelBox(node, orientation)
  if (label) list.push(offset('label', label), offset('room', nodeLabelBox(node, orientation, { room: true })))
  if (isFlowNode(node)) {
    list.push(offset('badge', badgeBox(node)))
    list.push(...portStubs(box, orientation).map((stub) => offset('stub', stub)))
  }
  return list
}

// Where a connection leaves each side: its stub, which the router draws
// without looking (router.js searches from the stub's end on), for up to
// three ports spread CHANNEL apart, plus the 3 px it keeps off a name. A
// neighbour's name there would be crossed by the first connection drawn.
const STUB_REACH = STUB + 3
const STUB_SPREAD = CHANNEL + 4
// Across the flow, only the 15 px two rows always kept between a name and a
// shape: the whole stub there moved elements of diagrams saved before.
const ROW_REACH = 15
function portStubs (box, orientation) {
  const [up, sideways] = orientation === 'vertical' ? [STUB_REACH, ROW_REACH] : [ROW_REACH, STUB_REACH]
  return [
    { x: box.cx - STUB_SPREAD, y: box.y - up, w: STUB_SPREAD * 2, h: up },
    { x: box.cx - STUB_SPREAD, y: box.y + box.h, w: STUB_SPREAD * 2, h: up },
    { x: box.x - sideways, y: box.cy - STUB_SPREAD, w: sideways, h: STUB_SPREAD * 2 },
    { x: box.x + box.w, y: box.cy - STUB_SPREAD, w: sideways, h: STUB_SPREAD * 2 }
  ]
}

// The room two parts of different elements keep, or null when they may lie
// over each other: shapes, the least a person may leave; names, a gap to read
// as two; a name, a shape and a badge only must not be drawn over one
// another; a stub is kept free of names alone (shapes already stand apart).
function roomBetween (a, b) {
  const kinds = [a.kind, b.kind]
  // A stub is checked against where the name stood before it was lifted off
  // its row (labels.js `room`), and nothing else is: against the drawn box, a
  // gateway whose name hung 15 px under the activity of the row above moved a
  // column on the first edit of a saved diagram.
  if (kinds.includes('stub') || kinds.includes('room')) return kinds.includes('stub') && kinds.includes('room') ? { along: 0, across: 0 } : null
  if (a.kind === 'shape' && b.kind === 'shape') return { along: MIN_ALONG, across: 0 }
  if (a.kind === 'label' && b.kind === 'label') return { along: LABEL_GAP, across: LABEL_GAP }
  return { along: 0, across: 0 }
}

// The room an element is given — what a lane has to hold, what «Tidy up»
// spaces columns by — as an offset box relative to the node's x/y: shape,
// name where it stood (`room`) and badge.
const ROOM = ['shape', 'room', 'badge']
function bounds (list) {
  const held = list.filter((p) => ROOM.includes(p.kind))
  const [dx, dy] = [Math.min(...held.map((p) => p.dx)), Math.min(...held.map((p) => p.dy))]
  return { dx, dy, w: Math.max(...held.map((p) => p.dx + p.w)) - dx, h: Math.max(...held.map((p) => p.dy + p.h)) - dy }
}
export const footprint = (node, orientation) => bounds(parts(node, orientation))

const rangeOverlap = (a1, a2, b1, b2, margin) => a1 < b2 + margin && b1 < a2 + margin

// Arranges, then routes: a connection the router could not lay without
// crossing a node or sharing a line means its corridor is too tight, so the
// elements from its far end on move along the flow and it routes again.
// `before`: the document the edit started from; elements it had and `doc`
// lacks were deleted, and the gap they leave is closed.
// `keep`: ids the user just placed by hand to the pixel (arrow keys with
// Shift) — they are not snapped to the grid, only moved if they collide.
export function arrange (doc, { before = null, keep = null } = {}) {
  const start = before ? closeGaps(before, doc) : doc
  return settle(start, keep, false) || settle(start, keep, true) || place(start, keep)
}

// Places, routes and makes room until every connection finds its way; null
// when eight rounds did not do. `roomy`: with the spacing of before elements
// could be left close (place) — what is tried when the router cannot cope
// with what closeness left it: a connection still drawn through a shape is
// worse than elements standing apart.
function settle (doc, keep, roomy) {
  let current = place(doc, keep, { roomy })
  let stuck = null
  for (let round = 0; round < 8; round++) {
    const failed = [...routeDiagram(current).entries()].filter(([, r]) => r.failed).map(([id]) => id)
    if (!failed.length) return current
    // The same connections after room was made at their far end: the tight
    // spot is at the near one — an element left 20 px after their source,
    // inside whose clearance the source's stub ends.
    current = place(makeRoom(current, failed, { near: !roomy && failed.join() === stuck }), keep, { roomy })
    stuck = failed.join()
  }
  return roomy ? current : null
}

// Stretches of the flow axis no element covers, between the first element
// and the last, wider than a column: [{ from, to }] in pool coordinates.
export function emptyStretches (doc) {
  const layout = layoutLanes(doc)
  const orientation = layout.orientation
  const { cross } = layout.axis
  const spans = (doc.nodes || []).filter((n) => n.type !== 'group').map((n) => {
    const fp = footprint(n, orientation)
    const start = (Number(n[cross]) || 0) + (cross === 'x' ? fp.dx : fp.dy)
    return [start, start + (cross === 'x' ? fp.w : fp.h)]
  }).sort((a, b) => a[0] - b[0])
  const gaps = []
  let end = spans.length ? spans[0][1] : 0
  for (const [from, to] of spans.slice(1)) {
    if (from - end > STEP[orientation]) gaps.push({ from: end, to: from })
    end = Math.max(end, to)
  }
  return gaps
}

// The empty stretches `doc` has where `before` had an element it no longer
// has: what a deletion left behind.
export function gapsLeftBy (before, doc) {
  const kept = new Set((doc.nodes || []).map((n) => String(n.id)))
  const removed = (before.nodes || []).filter((n) => !kept.has(String(n.id)) && n.type !== 'group')
  if (!removed.length) return []
  const layout = layoutLanes(before)
  const { cross } = layout.axis
  const centers = removed.map((n) => { const b = nodeBox(n); return cross === 'x' ? b.cx : b.cy })
  return emptyStretches(doc).filter((gap) => centers.some((c) => c > gap.from && c < gap.to))
}

function closeGaps (before, doc) {
  const gaps = gapsLeftBy(before, doc)
  if (!gaps.length) return doc
  const { cross } = layoutLanes(doc).axis
  const orientation = orientationOf(doc)
  const startOf = (n) => (Number(n[cross]) || 0) + (cross === 'x' ? footprint(n, orientation).dx : footprint(n, orientation).dy)
  const moved = new Set()
  const nodes = doc.nodes.map((n) => {
    const by = gaps.filter((g) => startOf(n) >= g.to).reduce((sum, g) => sum + snap(g.to - g.from - GAP_ALONG), 0)
    if (!by) return n
    moved.add(String(n.id))
    return { ...n, [cross]: (Number(n[cross]) || 0) - by }
  })
  return { ...doc, nodes, edges: doc.edges.map((e) => (moved.has(String(e.source)) || moved.has(String(e.target))) && e.waypoints && e.waypoints.length ? { ...e, waypoints: [] } : e) }
}

function makeRoom (doc, edgeIds, { near = false } = {}) {
  const layout = layoutLanes(doc)
  const { cross } = layout.axis
  const along = (n) => { const b = nodeBox(n); return cross === 'x' ? b.cx : b.cy }
  let from = Infinity
  for (const id of edgeIds) {
    const edge = doc.edges.find((e) => String(e.id) === id)
    const ends = [edge.source, edge.target].map((nid) => doc.nodes.find((n) => String(n.id) === String(nid))).filter(Boolean)
    if (ends.length !== 2) continue
    const [first, last] = ends.map(along).sort((a, b) => a - b)
    // `near`: from the first element past the near end, the far end included.
    const next = near ? Math.min(...doc.nodes.map(along).filter((at) => at > first)) : last
    from = Math.min(from, next)
  }
  if (from === Infinity) return doc
  return { ...doc, nodes: doc.nodes.map((n) => (along(n) >= from ? { ...n, [cross]: (Number(n[cross]) || 0) + GAP_ALONG / 2 } : n)) }
}

// The first step of `arrange`, without routing. What arrange does after it
// only moves elements forward along the flow (makeRoom, collisions) and
// leaves every lane as thick as this fits it, so the arranged document is
// never smaller than this one — layout.js bounds a candidate's page fit by it.
export function place (doc, keep = null, { roomy = false } = {}) {
  if (!doc.nodes || !doc.nodes.length) return fitLanesToContent(doc)
  const orientation = orientationOf(doc)
  const layout = layoutLanes(doc)
  const { main, cross } = layout.axis
  const header = layout.entries.length ? layout.header : 0
  const crossSize = cross === 'x' ? 'w' : 'h'
  const mainSize = main === 'y' ? 'h' : 'w'
  const crossD = cross === 'x' ? 'dx' : 'dy'
  const mainD = main === 'y' ? 'dy' : 'dx'

  const items = doc.nodes.filter((n) => n.type !== 'group').map((n) => {
    const drawn = parts(n, orientation)
    const box = nodeBox(n)
    return {
      node: n,
      size: { cross: cross === 'x' ? box.w : box.h, main: main === 'y' ? box.h : box.w },
      cross: Number(n[cross]) || 0,
      main: Number(n[main]) || 0,
      fp: bounds(drawn),
      parts: drawn
    }
  })
  const start = (it, axis) => (axis === 'cross' ? it.cross + it.fp[crossD] : it.main + it.fp[mainD])
  const end = (it, axis) => start(it, axis) + (axis === 'cross' ? it.fp[crossSize] : it.fp[mainSize])
  // A part's span on an axis, where its element stands now.
  const span = (it, part, axis) => {
    const from = axis === 'cross' ? it.cross + part[crossD] : it.main + part[mainD]
    return [from, from + (axis === 'cross' ? part[crossSize] : part[mainSize])]
  }
  // Where `it` clears `p` going forward along the flow, or null when it
  // already does: the furthest any of its parts has to go past one of p's.
  // Where `it` clears `p` going forward along the flow, by their parts, or
  // null when it already does: the furthest any of its parts has to go past
  // one of p's.
  const clearOf = (it, p) => {
    let needed = null
    for (const a of it.parts) {
      for (const b of p.parts) {
        const room = roomBetween(a, b)
        if (!room) continue
        const [a1, a2] = span(it, a, 'cross')
        const [b1, b2] = span(p, b, 'cross')
        if (!rangeOverlap(a1, a2, b1, b2, room.along) || !rangeOverlap(...span(it, a, 'main'), ...span(p, b, 'main'), room.across)) continue
        needed = Math.max(needed ?? -Infinity, it.cross + b2 + room.along - a1)
      }
    }
    return needed
  }
  const shapesAcross = (it, p) => rangeOverlap(...span(it, it.parts[0], 'main'), ...span(p, p.parts[0], 'main'), 0)
  // Dropped ON another: its shape over more than half of the other's along
  // the flow (or of its own, the smaller). Less is a shape left too close.
  const onTop = (it, p) => {
    const [a1, a2] = span(it, it.parts[0], 'cross')
    const [b1, b2] = span(p, p.parts[0], 'cross')
    return shapesAcross(it, p) && Math.min(a2, b2) - Math.max(a1, b1) > Math.min(a2 - a1, b2 - b1) / 2
  }
  // As before elements could be left close: one box around each element,
  // 40 px from the next along the flow and 15 across, and what is nearer goes
  // a whole GAP_ALONG on.
  const apart = (it, p) => (rangeOverlap(start(it, 'main'), end(it, 'main'), start(p, 'main'), end(p, 'main'), 15) &&
    rangeOverlap(start(it, 'cross'), end(it, 'cross'), start(p, 'cross'), end(p, 'cross'), GAP_ALONG / 2)
    ? snapCenter(end(p, 'cross') + GAP_ALONG - it.fp[crossD] + GRID / 2, it.size.cross)
    : null)
  // Where `it` has to go to stand clear of `p`, or null. Close is for two
  // elements of one row — their shapes side by side along the flow — which
  // is where a person wants them close and where the connection between them
  // is a straight line. Across rows the room is the one of before: there the
  // router needs its channels, and 600 random sessions with rows 16 px apart
  // ended with connections drawn through a gateway. `roomy`: that room
  // everywhere, when not even so every connection found its way (arrange).
  const clearance = (it, p) => {
    if (roomy || !shapesAcross(it, p)) return apart(it, p)
    const to = clearOf(it, p)
    if (to == null) return null
    // On top of another, it goes to the next free spot, at the editor's own
    // spacing; too close or just over its edge, to the nearest place it may stay.
    return snapCenterForward(onTop(it, p) ? end(p, 'cross') + GAP_ALONG - it.fp[crossD] : to, it.size.cross)
  }
  // By where the shape starts: by the footprint's, a gateway close after an
  // activity came first (its name reaches back over it) and pushed the activity past itself.
  if (roomy) items.sort((a, b) => (start(a, 'cross') - start(b, 'cross')) || (start(a, 'main') - start(b, 'main')))
  else items.sort((a, b) => (a.cross - b.cross) || (a.main - b.main))

  const placed = []
  for (const it of items) {
    // Clear of the header, on the grid.
    // The shape keeps a port stub and its clearance off the header; the name
    // keeps the usual padding.
    if (header && isFlowNode(it.node)) {
      it.cross = Math.max(it.cross, header + HEADER_GAP)
      const minStart = header + LANE_PAD
      if (start(it, 'cross') < minStart) it.cross += minStart - start(it, 'cross')
    }
    // Centres on the grid, not corners: an event, a gateway and a task in one
    // row then share a centre line (their sizes differ).
    if (!keep || !keep.has(String(it.node.id))) {
      it.cross = snapCenter(it.cross, it.size.cross)
      it.main = snapCenter(it.main, it.size.main)
    }
    for (let guard = 0; guard < 500; guard++) {
      const hit = placed.find((p) => clearance(it, p) != null)
      if (!hit) break
      it.cross = clearance(it, hit)
    }
    placed.push(it)
  }

  let changed = false
  const moved = new Set()
  const byId = new Map(items.map((it) => [String(it.node.id), it]))
  const nodes = doc.nodes.map((n) => {
    const it = byId.get(String(n.id))
    if (!it) return n
    if (it.cross === Number(n[cross]) && it.main === Number(n[main])) return n
    changed = true
    moved.add(String(n.id))
    return { ...n, [cross]: it.cross, [main]: it.main }
  })
  const next = changed
    ? { ...doc, nodes, edges: doc.edges.map((e) => (moved.has(String(e.source)) || moved.has(String(e.target))) && e.waypoints && e.waypoints.length ? { ...e, waypoints: [] } : e) }
    : doc
  return fitLanesToContent(next)
}

// Each lane as thick as its content (footprints plus padding), never under
// the minimum; content that sits far from the top of its lane moves up. The
// lanes after a resized one move along, and the shared length follows the
// content.
export function fitLanesToContent (doc) {
  const layout = layoutLanes(doc)
  if (!layout.entries.length) return dropLength(doc)
  const orientation = layout.orientation
  const { main } = layout.axis
  const mainSize = main === 'y' ? 'h' : 'w'
  const mainD = main === 'y' ? 'dy' : 'dx'
  let offset = 0
  const shiftByNode = new Map()
  const shiftByLane = new Map()
  const sizes = new Map()
  for (const entry of layout.entries) {
    const inLane = doc.nodes.filter((n) => String(n.lane_id) === String(entry.id) && n.type !== 'group' && !(isArtifactLike(n) && n.lane_id == null))
    let contentStart = null
    let contentEnd = null
    for (const n of inLane) {
      const fp = footprint(n, orientation)
      const s = (Number(n[main]) || 0) + fp[mainD]
      const e = s + fp[mainSize]
      contentStart = contentStart == null ? s : Math.min(contentStart, s)
      contentEnd = contentEnd == null ? e : Math.max(contentEnd, e)
    }
    let inner = 0
    let size = laneMinSize(entry.lane, orientation)
    if (contentStart != null) {
      // Where the content starts inside the lane once fitted: LANE_PAD from the top.
      inner = snap(offset + LANE_PAD - contentStart)
      size = Math.max(size, snap(contentEnd - contentStart + LANE_PAD * 2 + GRID / 2))
    }
    for (const n of inLane) shiftByNode.set(String(n.id), inner)
    // What frames or annotates the lane follows it: its content's shift, or the lane's own.
    shiftByLane.set(String(entry.id), contentStart != null ? inner : offset - entry.offset)
    sizes.set(String(entry.id), size)
    offset += size
  }
  // Groups, and artifacts dropped in no lane, were left out of the content
  // above (they do not size a lane) and move with the lane they lie over.
  for (const n of doc.nodes) {
    if (shiftByNode.has(String(n.id)) || (n.type !== 'group' && !isArtifactLike(n))) continue
    const box = nodeBox(n)
    const middle = main === 'y' ? box.cy : box.cx
    const lane = n.lane_id != null ? layout.byId.get(String(n.lane_id)) : layout.entries.find((e) => middle >= e.offset && middle < e.offset + e.size)
    const shift = lane && shiftByLane.get(String(lane.id))
    if (shift) shiftByNode.set(String(n.id), shift)
  }
  let changed = false
  const lanes = doc.lanes.map((l) => {
    const size = sizes.get(String(l.id))
    if (size == null || Number(l.size) === size) return l
    changed = true
    return { ...l, size }
  })
  const moved = new Set()
  const nodes = doc.nodes.map((n) => {
    const shift = shiftByNode.get(String(n.id))
    if (!shift) return n
    changed = true
    moved.add(String(n.id))
    return { ...n, [main]: (Number(n[main]) || 0) + shift }
  })
  const next = changed
    ? { ...doc, lanes, nodes, edges: doc.edges.map((e) => (moved.has(String(e.source)) || moved.has(String(e.target))) && e.waypoints && e.waypoints.length ? { ...e, waypoints: [] } : e) }
    : doc
  return dropLength(next)
}

function dropLength (doc) {
  if (!doc.pool || doc.pool.length == null) return doc
  const pool = { ...doc.pool }
  delete pool.length
  return { ...doc, pool }
}
