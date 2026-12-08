// Whether what is selected opens the properties panel: anything while
// editing or writing notes; a lane alone for a reader whose app draws who
// the lane is (`urls.lane_panel`); nothing otherwise — a reader's selection
// only marks the node.
export function selectionOpensPanel (selection, { editable, notesOnly, readsLanes }) {
  if (editable || notesOnly) return selection.nodes.length > 0 || selection.edges.length > 0 || selection.lanes.length > 0
  return Boolean(readsLanes) && selection.lanes.length > 0
}
