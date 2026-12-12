# Bali::BpmnEditor::Component

A BPMN 2.0 diagram editor with lanes: a React Flow island built exactly like
[`Bali::Gantt`](gantt.md). **Bali knows BPMN; the app knows its business.** The
component takes one document, saves the whole document back to the app, checks
modelling rules, and reaches the app through drawers, remote searches and
events. It knows nothing about positions, departments, approval flows or the
states of the app's records.

A diagram that only reads passes no `urls:` and no `editable:` — the same
island, with the editing chrome gone.

- Data contract and validation: `Bali::BpmnEditor::Data` (start there).
- Island mechanics: [react-island.md](react-island.md).
- Executable reference for every endpoint below: `test/dummy/app/controllers/admin/process_flows/`,
  `test/dummy/app/models/process_flow.rb` and the page `/admin/process_flows/:id`.

---

## Installation

The same four steps as the Gantt.

```bash
yarn add react react-dom @xyflow/react @rails/request.js
```

All four are **optional peers**: an app that never mounts the editor does not
install them. No layout or routing library is needed — both are Bali's own.

```js
// app/javascript/bpmn-editor-island.js — a dedicated bundler entry
import 'bali-view-components/bpmn-editor-entry'
```

```js
// esbuild.config.mjs
entryPoints: ['app/javascript/application.js', 'app/javascript/bpmn-editor-island.js']
```

```js
// app/javascript/application.js — weighs nothing, loads the entry on first sight
import 'bali-view-components/bpmn-editor-loader'
```

```erb
<%# layout <head> %>
<%= react_island_meta_tags('bpmn-editor', js: 'bpmn-editor-island.js', css: 'bpmn-editor-island.css') %>
```

Build the island minified, so the bundler defines `process.env.NODE_ENV` as
`"production"` and React's production build is the one bundled: esbuild does
both with `minify: true` (or `define: { 'process.env.NODE_ENV': '"production"' }`).
Measured in the dummy app: the island entry with React's development build,
unminified, is 2.1 MB; minified with React's production build, 695 KB.

The entry also installs the `bali_bpmn_event` Turbo Stream action (see
[Extension points](#extension-points)) — on `window.Turbo` if it is there, or on the
first `turbo:load` when Turbo is loaded after the island's entry.

---

## Usage

```erb
<% if (reason = @flow.edit_blocked_reason) %>
  <%= render Bali::Alert::Component.new(color: :info) { reason } %>
<% end %>
<%= render Bali::BpmnEditor::Component.new(
      data: FlowDiagram.new(@flow).to_h,
      editable: policy(@flow).edit_diagram?,
      palette: { preset: :analytic, notes: { signal_event: "Pending confirmation" } },
      rules: { disabled: %i[R16], severities: { R11: :error }, options: { min_lanes: 3 } },
      fields: { nodes: FlowDiagram.node_fields, lanes: FlowDiagram.lane_fields },
      name: @flow.name,
      watermark: (@flow.draft? ? "Borrador" : nil),
      urls: {
        save: flow_diagram_path(@flow),
        diagram: flow_diagram_path(@flow),
        finalize: flow_diagram_finalization_path(@flow),
        references: flow_reference_options_path(@flow),
        new_reference: new_flow_reference_path(@flow),
        lane_assignees: flow_lane_assignee_options_path(@flow),
        new_lane_assignee: new_flow_lane_assignee_path(@flow),
        import: new_flow_bpmn_import_path(@flow)
      },
      id: dom_id(@flow, :bpmn)) %>
```

`FlowDiagram` is **your** serializer: the object that maps your tables to the
contract. `editable:` is yours to decide and the island only hides controls —
authorize every endpoint on the server anyway.

## Parameters

| Parameter | Default | Description |
|---|---|---|
| `data:` | required | The document (`Hash` or `Bali::BpmnEditor::Data`) |
| `editable:` | `false` | May change the document. Without `urls[:save]` it stays read-only: there would be nowhere to save. Why it cannot be edited is the host's to say, with a `Bali::Alert` above it |
| `autosave:` | `true` | Save with a ~1.2 s debounce after each change, with no save button: a failed save is not tried again until the next change, so «Retry save» appears until one succeeds. `false`: only the «Save draft» button saves |
| `lock_orientation:` | `false` | No orientation switch in the toolbar. `true` keeps the document's own orientation (`data[:orientation]`, the one source of it); `:horizontal` or `:vertical` turns a document stored the other way on load, as the switch would, and the next save stores it — e.g. a macroprocess map whose lanes are always vertical. A 200 that leaves `orientation` out is read in the forced one: it is the document the island sent. `nil` is `false`. Anything else raises `ArgumentError` |
| `external_lanes:` | `true` | Lanes may be marked as external participants (grey lane, white activities, joined by message flows). `false` hides that checkbox in the lane panel and the external entries of the default legend |
| `open_issues:` | `false` | Open the pending-issues panel on load (editable only): for a page whose purpose is to show what a diagram still has to fix |
| `confirm_linked_delete:` | `false` | Ask before deleting a sub-process linked to an entity of the app (`reference` with an `id`): «Delete linked sub-processes?» names them, with Cancel and Delete. Anything else is deleted at once, as always. What the app does with the entity afterwards is its own — the dummy offers it again under «To place», since its `stencil` lists what no sub-process links |
| `layout:` | `:compact` | How "Tidy up" (and the first layout of a document without coordinates) arranges the flow: `:compact` folds it to fit `page:` legibly, `:straight` keeps the happy path in one line — see [Layout](#layout). An unknown value raises |
| `page:` | `{ width: 8.5, height: 11, orientation: "landscape" }` | The sheet, in inches: the compact layout's target, and what the image, SVG and print outputs are laid on. `orientation:` is `"landscape"` or `"portrait"`; anything else, or a non-positive size, raises |
| `palette:` | `:descriptive` | A preset, an `Array` of keys (exactly those), or a `Hash` — see [Palette](#palette) |
| `legend:` | hidden | `true` (the default entries), `{ add: [...], remove: [...] }`, a full `Array`, or `false` — see [Legend](#legend) |
| `controls:` | all but `minimap:` | `{ key => true \| false }`: which pieces of the chrome show — see [Controls](#controls). An unknown key or a value that is not true or false raises |
| `rules:` | `{}` | `{ disabled:, enabled:, severities:, messages:, options: }` — see [Rules](#rules). `:structure` keeps only what holds for any diagram with lanes — `R11`, `R18`, `R25`, `R26`, `B09`, `VIS-10` and the inside-a-lane block — for a map of processes or an architecture, which is no process model. `false` runs no rule at all: no pending issues, no immediate blocks while drawing, no "Rules" button — and "Finalize" checks nothing on the client (the host's `urls[:finalize]` still may) |
| `fields:` | `{}` | `{ nodes: { type => [field] }, lanes: [field] }`, the properties panel's own fields — see [Fields](#fields). An unknown key raises |
| `urls:` | `{}` | `save`, `diagram`, `finalize`, `references`, `new_reference`, `lane_assignees`, `new_lane_assignee`, `lane_panel`, `import`, `annotations`. An unknown key raises |
| `name:` | `nil` | Title of the image and print outputs, the file names, the main participant of the `.bpmn` |
| `title:` / `title_badge:` | `nil` | What is being edited, in the editor's own bar, centred in the room between its left controls (save status, pending, rules) and its right ones (history, outputs, save), with an optional badge (`"Modo edición"`), e.g. `"Proceso: Alta de proveedor"`. The bar stays in full screen, so it names the diagram there too. A long title is cut with «…» and read whole on hover; when less than 17rem is left on the bar's row it moves to the next one, with whatever controls follow it that fit. `title_badge:` needs `title:`; `title:` raises with `full_page:` (use its `title:`) and with `chrome: :minimal` (no bar) |
| `watermark:` | `nil` | Text across the image and print outputs, e.g. `"Borrador"` |
| `review:` | `{}` | `{ tags: [{ key:, label:, color: }], compare_with: { document:, label:, match: }, compare_bar: { title:, match_note:, exit:, captions: } }`: the tags of the review notes and another document to compare against, paired `match: :auto` (default), `:id` or `:name` — see [Outputs, notes and comparison](#outputs-notes-and-comparison). `compare_bar:` leaves pieces of the comparison bar out, each `false` (all shown by default): `title` (the «Compare with …» label of a single comparison; a list keeps its picker), `match_note` («Elements paired by name»), `exit` («Close comparison») and `captions` (each side's label over its diagram). «Only changes», «Sync» and the views always stay. An unknown key or a value that is not true or false raises |
| `compare_open:` | `false` | Opens on load comparing against `review: { compare_with: }` — `true` (side by side, the comparison's default view), `:side_by_side` or `:overlay`. The overlay is offered only for versions of one process; asked for two different processes, the comparison opens side by side, and `bali-bpmn:compare-change` reports `mode: "side_by_side"`. Needs `compare_with:` (ArgumentError otherwise). For a `chrome: :minimal` editor, which has no «Compare» button: the app opens it with this or with `bali-bpmn:compare` — see [Embedding a diagram](#embedding-a-diagram) |
| `compare_index:` | `0` | Which comparison of `compare_with:` is picked on load (with `compare_open:`, or for «Compare»). An index outside the list raises ArgumentError |
| `selected_id:` | `nil` | The node shown selected on load — read-only too. The app moves it later with `bali-bpmn:select` — see [Embedding a diagram](#embedding-a-diagram) |
| `chrome:` | `:full` | `:minimal`: only the zoom controls, "Center the flow" and «Expand» (browser full screen, offered where the browser allows it) — no top bar, toolbars, palette, minimap or help line, the legend folded — and the editor takes its container's height and fits again when that changes. For read-only diagrams: with `editable:` or `full_page:` it raises. Anything else raises |
| `bordered:` | `true` | The editor's own frame: border, rounded corners and shadow, on the editor and on the placeholder shown while it loads. `false` for an editor inside a container that draws the frame — a card, a panel — with either chrome; the background stays. Not `true` or `false` raises |
| `full_page:` | `nil` | `{ title:, close_url:, status: }`: the editor is the page — a header with «Exit», the title, the status, the save status and the `with_action` slots, the `with_notice` slots under it, and the editor down to the bottom of the window. See [Full page](#full-page). An unknown key, a missing `title:`, a `close_url:` that is not a path or http(s) URL, or a status colour Bali::Tag does not take raises |
| `min_zoom:` | `0.4` | The floor of "Center the flow" and of the first view, `0.05..1`. Below it a large diagram scrolls instead of shrinking; a small embedded one may rather be whole (e.g. `0.2`) |
| `annotatable:` | `false` | With `editable: false` and `urls[:annotations]`: the diagram stays read-only but review notes can be added, edited and deleted, and are saved on their own — see [The save contract](#the-save-contract). Without that URL, or while editing, it has no effect |
| `badges:` | `true` | Whether the lanes' and nodes' `appearance.badge` show on load. Only the badge: the colour and the fading stay. The exports (SVG, PNG, print) and the nodes' accessible names follow what is shown. The app changes it later with `bali-bpmn:badges` |
| `badge_toggle:` | `true` | Offer «Show badges» (`badges_toggle`, replaceable with `i18n:`), the switch that shows and hides them: in the view toolbar, or beside the zoom with `chrome: :minimal`. Only when a node or lane of the document shown has a badge — re-read when the document changes. A String is the switch's own label (`"Show status"`, at most 32 characters): its text, its accessible name, and its title when a narrow canvas shows only the switch. `false` leaves the state to the app |
| `wheel_zoom:` | `:auto` | What the mouse wheel does on the canvas. `:auto`: it zooms an editable diagram, a `chrome: :minimal` one (the host sized its container for it), a `full_page:` one, full screen and the comparison; a read-only diagram among the page's content scrolls the page instead, and Ctrl + wheel (⌘ + wheel on a Mac) zooms, with a brief «Use Ctrl + scroll to zoom» over it. `true`: the wheel always zooms — a page that gives a read-only editor a box of its own (two editors side by side, a fixed height) says so. `false`: never; the zoom buttons only, not even the pinch. A trackpad pinch zooms in every other case |
| `i18n:` | `Translations.island` | Flat string table; Spanish and English ship with the gem, in the locale the component is built in. It travels once per render, not once per editor — see [The strings table](#the-strings-table) |
| `id:` | generated | DOM id. The host's stream answers target it; generated (`bpmn-editor-<hex>`) when omitted, so two editors on one page never share one |

Any other option (`class:`, `aria:`…) lands on the wrapper element. `data:` is the document,
so HTML data attributes go on a wrapper of your own.

---

### The strings table

The island's strings are some 630 keys, 70 KB in Spanish. The first editor of a
render writes the table in a `<script type="application/json"
data-bali-bpmn-i18n="<key>">`, the key being its content's digest; every editor
carries only that key (`data-bpmn-editor-i18n-key-value`), and the island reads
the table once and keeps it for the rest of the page's life. A host's `i18n:`
is another table with its own key.

- **Turbo**: a Turbo Frame response writes the table in each editor, since
  Turbo keeps only the frame's part of the response. The response never
  depends on which tables the requesting page already holds: an HTTP cache, or
  a back navigation into a fresh tab, may hand it to a page that holds none.
  A lazily loaded detail carries the table each time (some 58 KB, 14 KB
  gzipped).
- **A table that never arrives** (HTML cut out of a response by hand, say):
  the island shows the English defaults and warns once in the console.
- **Inline**: `data-bpmn-editor-i18n-value`, the whole table as JSON, is still
  read when an element carries no key.

## The data contract

```jsonc
{
  "version": 12,                       // optimistic lock; the server bumps it
  "orientation": "horizontal",         // or "vertical"
  "activity_shape": "card",            // or "chevron" — see Activity shape
  "status_label": "Borrador v0.3",     // shown as is; the editor interprets no states
  "pool": { "x": 0, "y": 0, "length": null },
  "lanes": [
    { "id": "l1", "name": "Accounts payable", "kind": "internal",   // internal | external
      "order": 1, "size": 180,
      "assignee": { "id": "position:42", "label": "Accounts payable", "group": "Position" },
      "appearance": { "color": "#DC2626", "badge": "Unassigned" },              // the app's look
      "fields": {} }
  ],
  "nodes": [
    { "id": "n1", "type": "user_task", "lane_id": "l1", "name": "Validate invoice",
      "documentation": "…", "x": 120, "y": 40, "width": 150, "height": 64,    // size: null = «Auto»
      "reference": { "id": "77", "label": "Supplier onboarding", "url": "/…" },   // sub_process
      "event_definition": { "kind": "timer", "expression": "PT1H" },              // events
      "appearance": { "color": "#E9A23B", "dimmed": true, "badge": "In progress" }, // the app's look
      "label_position": "top",                    // events, gateways, data: see Name position
      "label_orientation": "vertical",            // the same elements: the name reads upwards
      "fields": {} }
  ],
  "edges": [ { "id": "e1", "source": "n1", "target": "n2", "type": "sequence_flow",
               "label": "Yes", "ports": { "source": "auto", "target": "left" }, "waypoints": [] } ],
  "annotations": [ { "id": "a1", "target_id": "n1", "number": 1, "text": "…", "tag": "keep" } ],
  "stencil": [ { "reference": { "id": "78", "label": "…", "url": "/…" } } ],
  "issues": [ { "rule": "APP1", "element_id": "n9", "severity": "error", "message": "…" } ]
}
```

- **Coordinates are pool-relative.** `x`/`y` is a node's top-left corner measured
  from the pool origin, so moving every lane at once only changes `pool.x/y`.
- **Lanes stack** along the main axis (y for horizontal lanes, x for vertical ones)
  in `order`, each `size` thick, and share one length along the flow: computed from
  the nodes, or `pool.length` once the user stretches it.
- **Node types** follow BPMN element names in snake_case: `task`, `user_task`,
  `service_task`, `send_task`, `receive_task`, `script_task`,
  `business_rule_task`, `manual_task`, `sub_process`, `exclusive_gateway`,
  `parallel_gateway`, `inclusive_gateway`, `complex_gateway`,
  `event_based_gateway` (`instantiate`, `event_gateway_type: "parallel"`),
  `start_event`, `intermediate_catch_event`, `intermediate_throw_event`,
  `end_event`, `text_annotation`, `group`, `data_object`, `data_collection`,
  `data_input`, `data_output`, `data_store`. Events carry `event_definition.kind`:
  `timer`, `message`, `conditional`, `signal`, `multiple`, `parallel_multiple`,
  `escalation`, `compensation`, `link`, `error`, `cancel`, `terminate`.
- **A type the island does not know is kept**: drawn as a dashed box and saved
  back untouched.
- **A document without coordinates is laid out on load** (the same layout as the
  toolbar's "Tidy up", with the component's `layout:` and `page:`) — and so is one
  the server answers with, and each `compare_with:` document. Lanes need only `id`,
  `name`, `kind` and `order`; a node without `lane_id` (a start or end event, say)
  is laid out in the first lane.
- **A linked sub-process is named by its reference.** While a `sub_process` has a
  `reference` with a `label`, its `name` is that label: the editor sets it on load, on
  every `200` and when a reference is picked or created (`reference-created`), and the name
  cannot be edited — no rename on the canvas, and the panel's field disabled with the
  `props_name_from_reference` note. A name the server sends that differs from the label is
  replaced by it on screen, and the next save carries it. «Unlink» drops the
  `reference` and keeps the name, which is editable again from then on.
- **`stencil`** is the app's list of entities to place; **`issues`** are pending
  issues the server computed. Both are written by the server and never saved back.
- **`appearance`** is how the app wants a node or a lane to look, with no meaning the editor
  knows: `color` (a hex colour — the outline, and a tint over an activity),
  `dimmed` (`true`/`false` — the node faded) and `badge` (a string of at most 24
  characters, on the node's bottom-right corner, black or white text on `color`,
  whichever contrasts more). It is drawn on the canvas, in the PNG, SVG and print
  outputs and in the comparison, and explained by the app in the legend with
  `swatch: "color"` entries. Like `stencil` and `issues` it is server data: never
  saved back, so every `200` has to carry it again. `Data` raises on an unknown key,
  a colour that is not hex, a `dimmed` that is not a boolean or a longer badge.
  Without it a node looks exactly as before. Its words are in the node's accessible name:
  the name, the badge and "faded" (`appearance_dimmed` in `i18n:`, which the app may
  reword, since what fading means is the app's).
- **A lane's `appearance`** takes the same keys and limits — a lane whose assignee no
  longer exists, say. `color` tints the lane's header and edges its outer side, `dimmed`
  fades the header, and `badge` sits beside the name on the outer side: across a
  horizontal lane's header (it turns with the name), above a vertical lane's name. A
  comparison mark shares the badge's line, so the name keeps its length; in a lane at its
  minimum size the badge ends in an ellipsis (its whole text is its tooltip). «Show badges»
  and `badges:` cover lanes' badges too, the switch is offered when a lane has one, and
  the PNG, SVG, print and comparison draw it as the canvas does; the `.bpmn` export leaves
  it out. Like a node's it is never saved back: every `200` carries it again.

`Data` raises `InvalidError` on structural problems (no id, duplicate ids, unknown
orientation, a coordinate that is not a number, an unknown edge type or port) and on a
`url` (`reference`, a stencil item's `reference`, a lane's `assignee`) that is not a path
or `http(s)` — a `javascript:` URL would run on the click that follows it; the editor
neither links nor follows one either. Ids are unique across lanes, nodes and edges
together, not only within each list: an issue's `element_id` and a note's `target_id`
do not say which kind of element they name (the editor mints `lane_`, `n_`, `e_` and `a_`
ids followed by six random characters, never the id of an element deleted before, so a
comparison by id does not take a deletion and a creation for a rename). It
does **not** raise on dangling references — an edge to a missing node, a node in a
missing lane — because those are modelling problems the editor lists as pending
issues (R25, R26), and an imported document has to open to be fixed.

### Node size

A node's `width` and `height` are its own size; absent, `null` or `0` is **«Auto»**: the
default of its type (an activity 150 × 64, a gateway 50 × 50, an event 36 × 36).

- **Who resizes**: the activities (every task type and `sub_process`), in an editable
  editor only. Events and gateways are symbols of a fixed size and keep the one they
  have. A read-only diagram draws the stored sizes and offers no handle.
- **How**: the selected activity's bottom-right corner handle (the top-left corner stays;
  the box is drawn at the new size while it moves and the connections follow it), or
  «Size» in the properties panel — width and height, taken on Enter or on leaving the
  field. «Auto» there sets both back to `null`. Either way it is one undo step, and the
  local arrangement then moves along what the larger box runs into and grows the lane.
- **Limits**: the island keeps a size it sets between 80 × 40 and 800 × 400
  (`MIN_NODE_SIZE` / `MAX_NODE_SIZE` in `model/catalog.js`). `Data` only rejects a negative
  size: a document may draw an activity outside those limits (the catalog preview draws them
  at 28 px), and it opens and saves as it came. A `0` from a numeric column of the app's is
  «Auto».
- **Saved as `null`**: «Auto» sends `"width": null, "height": null` rather than dropping
  the keys, so an app that maps the document onto its own columns clears them.
- **Everything follows the box**: the name inside it (wrapped to the new width, with as
  many lines as the height holds), the badge tab, the task marker and the [+], the routes,
  the image, SVG and print outputs, and the `.bpmn` bounds.
- **Tidy up keeps it**: an activity with a size of its own keeps it, and the layout makes
  room for it. Only Auto activities are narrowed when `layout: :compact` tightens a flow
  that does not fit the page — which gives them a width of their own (110), «Auto» in the
  panel puts the default back.

### Name position

The name of an event, a gateway or a data element is drawn outside its shape. Where: under
an event or a data element (to the right of an event in vertical lanes, where the flow leaves
by its bottom) and above a gateway, to the left of its top port. `label_position` on the node
is where a person put it instead — «Name position» in the properties panel:

- **`"top"`**: above the shape, to the left of its top port, as a gateway's name already is,
  so none of the four ports is taken by the name and a connection may use any. A name above
  stands over the row an activity beside it would take (64 px) and over that activity's
  pending badge, and 6 px left of the port, clear of the arrowhead of a connection ending
  there.
- **`"bottom"`**: under the shape — centred under an event or a data element, to the left of
  a gateway's bottom port, which is a branch's way out.
- **absent or `null`** («Auto»): the editor's own placement above. Every document saved
  before the key existed has none, and opens and saves exactly as it did.

`label_orientation` turns the same name — «Name direction» in the panel:

- **`"vertical"`**: the name reads upwards, as a horizontal lane's does, its lines side by
  side in a box as tall as the name is long (100 px at most, three lines). It stays at its
  position: above, it starts next to the shape; below, it ends there.
- **`"horizontal"`, absent or `null`**: across, as always.

Both are optional and only mean something on those elements; an activity, an annotation and
a group hold their own name. «Auto» and «Horizontal» send `null` rather than dropping the
key, as an Auto size does. A blank string is none too, for the editor and for `Data` (which
hands it on as `nil`): an app that keeps the keys in text columns sends `""` for every node
that never had them. `Data` raises on any other value. The name's box is the same one
everywhere: the canvas, the routes (which never cross a name, and avoid the port under one),
the local arrangement and Tidy up, the image, SVG and print outputs. Connections on the
side a name stands beside leave to the right of the port, so the name is not in their
way. In the `.bpmn` export a
name placed or turned by hand travels as the shape's `<bpmndi:BPMNLabel>` bounds — BPMN DI
has bounds and no rotation, so a turned name's are the tall box it is drawn in; a name left
to the editor has none, as before. An app that maps the document onto its own columns needs
one for each key, or the next `200` draws the name the editor's way again.

---

## The save contract

The rule underneath: **the server is authoritative, and always answers with the
whole document.**

| Request | When | Answer |
|---|---|---|
| `PUT urls[:save]` `{ diagram:, version: }` | autosave (debounced) and «Retry save», or «Save draft» without autosave | `200` the whole document with the new `version` and server `issues` · `409` stale version · `422` `{ errors: [...] }` or `{ errors: [...], issues: [...] }` |
| `GET urls[:diagram]` | after a 409, and on `bali-bpmn:reload` | `200` the whole document |
| `POST urls[:finalize]` `{ diagram:, version: }` | "Finalize flow", once the client found no errors and any save in flight is answered | `200` the whole document · `422` `{ errors:, issues:, version: }` |

- On a **409** the island fetches `urls[:diagram]`, replaces its document (history
  cleared) and tells the user someone else changed it. Without `urls[:diagram]` (or
  if that GET fails) it says the change failed, as on any other error.
- On a **422** the messages are shown and the change stays unsaved. When it also carries
  `issues` — the same shape as the document's, `[{ rule, element_id, severity, message }]` —
  they replace the document's `issues` as a finalize's 422 does: the elements they name are
  marked on the canvas and the pending panel opens — once per set of issues: with autosave a
  refusal naming the same issues as the last one leaves the panel as the person left it. They join the editor's own issues by the
  rules of [App rules](#rules) (an issue of a rule the client runs, or on an element that is
  no longer there, is dropped), and with `rules: false` nothing is shown, as with every
  server issue. `errors` alone works as before. The next `200` brings the document's
  `issues` back.
- A **200** replaces the local document — unless the user kept editing while the
  request was out: then only `version` and `issues` are taken and the newer local
  state is saved next. Everything else the server writes waits for that next `200`:
  `stencil`, each lane's and node's `appearance`, and any value the server normalized. A
  host that changes `appearance` on a save sees it drawn one save later when the user kept
  editing meanwhile.
- **Ids are stable.** An id the editor mints (`lane_`, `n_`, `e_`, `a_` + six characters) is
  the element's for good: no load, layout or «Tidy up», edit, undo or redo, reload or
  adopted `200` changes it — the editor never maps one id onto another, and a `200` is
  taken as the server sent it. A host may store it as the element's `uid` and send it back;
  the `client_node_id` / `client_lane_id` of a drawer name the same id. Only the `.bpmn`
  export rewrites ids, inside the XML file (`101` → `_101`, see
  [Outputs](#outputs-notes-and-comparison)); the document is untouched. If the server
  answers with other ids, those are the ones from then on.
- Undo and redo work on the client; each step is just one more `PUT`. The version
  travels apart from the document, so undoing never sends an old version.
- `diagram` omits `issues`, `stencil` and every node's and lane's `appearance`; the server writes them.
- A finalize that fails still saved the draft, so its 422 carries the new `version`;
  without it the next save would answer 409. The status says the draft is saved (or
  unsaved, if it was edited while the request was out).
- Requests go one at a time, and an answer to a request sent before a reload is ignored.

`test/dummy/app/controllers/admin/process_flows/diagrams_controller.rb` is the
reference: it validates through `Bali::BpmnEditor::Data`, answers 409 on a stale
version and returns `ProcessFlow#to_diagram`.

**Notes on a read-only diagram** (`annotatable: true`, `editable: false`): the same
protocol — serialized, one request at a time, the version tracked apart — to its own
endpoint, carrying only the notes. Nothing else of the document can change there.

| Request | When | Answer |
|---|---|---|
| `PUT urls[:annotations]` `{ annotations:, version: }` | a note added, edited or deleted (debounced) | `200` the whole document with the new `version` · `409` stale version (the island re-GETs `urls[:diagram]`) · `422` `{ errors: [...] }` |

The reference is `Admin::ProcessFlows::AnnotationsController`. Without
`urls[:annotations]`, `annotatable:` has no effect.

---

## Palette

```ruby
palette: :descriptive                      # default
palette: %i[start_event task exclusive_gateway end_event lane sequence_flow]
palette: { preset: :full,
           items: { complex_gateway: false, signal_event: "disabled" },
           notes: { signal_event: "Pending confirmation with the area" },
           note_legend: "Dotted outline: pending confirmation" }
```

Presets follow the conformance sub-classes of OMG BPMN 2.0 (§2), which are also the
levels of Bruce Silver's *BPMN Method and Style*:

- `:descriptive` — none/user/service task, sub-process, exclusive and parallel
  gateways, none/timer/message start, none/message/terminate end, lane, sequence
  and message flow, association, text annotation, group, data object and store.
- `:analytic` — adds the other task types, inclusive and event-based gateways, the
  intermediate events (timer, message, signal, conditional, link, escalation,
  compensation) and their start/end counterparts, data collections and data
  input/output.
- `:full` — every element, including the complex gateway and the multiple /
  parallel-multiple events.

`items:` adds (`true`), removes (`false`) or shows greyed (`"disabled"`) an item.
`notes:` marks an item with a dotted outline and puts the note in its tooltip;
`note_legend:` explains the mark at the foot of the palette, and `note_label:` names the
marked items in each group's header ("3 pending confirmation"). Keys:
`Bali::BpmnEditor::Palette::KEYS`.


**What each element is.** Every palette item explains itself in a tooltip — on hover and
on keyboard focus, in the palette and in the quick menu's "More": its name, what it is
(`palette_<key>_summary`) and when to use it (`palette_<key>_when`), plus the app's note
when there is one. A third string, `palette_<key>_editor`, says what this editor does with
the element; it is shown in the Lookbook `catalog` preview, next to the rules that check
the element (each rule declares the palette keys it applies to, `appliesTo`). The three
are island strings like any other: an app replaces them with `i18n:`. The tooltip is
portaled into the editor's root — a tooltip inside the scrolling palette would be
clipped or give it a horizontal scrollbar — and takes the page's theme.

## Controls

`controls:` shows or hides each piece of the chrome. All show by default but the minimap;
pass only what changes:

```ruby
controls: { minimap: true }                  # add the minimap
controls: { exports: false, help: false }    # a viewer without downloads or the help line
```

| Key | What it shows |
|---|---|
| `zoom:` | −, the percentage and + in the zoom bar |
| `fit:` | «Center the flow» in the zoom bar |
| `fullscreen:` | «Full screen» in the view toolbar, «Expand» with `chrome: :minimal` |
| `minimap:` | The minimap (`false` by default) |
| `navigate:`, `participants:` | Those buttons of the view toolbar |
| `selection:` | «Select all» and the box selection beside the zoom (editable) |
| `stencil:` | «To place» (editable) |
| `add_lane:`, `auto_layout:`, `connect:` | Those buttons of the canvas toolbar (editable) |
| `pending:`, `rules:`, `compare:`, `exports:` | The pending issues, «Rules», «Compare» and the four downloads in the top bar |
| `help:` | The help line under the canvas |

The palette, undo/redo, «Save draft» (`autosave: false`) and «Finalize» are what editing
is, and stay while `editable:`. `open_issues:` still opens the pending panel on load with `pending: false`;
closed, nothing reopens it. Three pieces have an option of their own: the legend (`legend:`), «Show badges»
(`badge_toggle:`) and the orientation switch (`lock_orientation:`). `chrome: :minimal` has no
top bar or toolbars, so only `zoom:`, `fit:` and `fullscreen:` change anything there.
Keyboard shortcuts and the wheel are not chrome: hiding the zoom buttons leaves `wheel_zoom:`
as it is.

## Activity shape

`data[:activity_shape]` is what every task and sub-process is drawn as: `"card"` (the
default, a rounded rectangle) or `"chevron"`, an arrow pointing right, for a map of
macroprocesses whose activities are the processes. Flows of a process or a procedure keep
the cards. It points right in either orientation; in vertical lanes a connection from above
enters by its top, one from the side by its notch.

```ruby
# A macroprocess map, always in vertical lanes; the flows of its processes leave both out.
data: FlowDiagram.new(flow).to_h.merge(activity_shape: "chevron"),
lock_orientation: :vertical
```

It belongs to the document, like `orientation`: the canvas, the palette and «To place», the
legend, the comparison and the image, SVG and print outputs all draw it, and a save sends it
back. A connection from the side enters a chevron by its notch and leaves by its point; the name, the task
marker and the pending mark keep inside its outline, and a linked sub-process keeps its [+].
Selected, a chevron is outlined with its own shape (the solid, haloed ring while reading, the
dashed one while editing), and so is its keyboard focus.
The `.bpmn` export has no shape for it and writes BPMN tasks as always. Anything else
raises `InvalidError`.

## Legend

A collapsible legend floats over the canvas when the app asks for it. `legend: true`
shows the default entries: `task`, `sub_process`, `external_lane`, `external_task`,
`issue` — without the two external ones under `external_lanes: false`. Editing them or
giving a list shows it too.

```ruby
legend: true
legend: { remove: %i[external_task],
          add: [ { key: "rework", label: "Rework", swatch: "color", color: "#dc2626" } ] }
```

Swatches: `task`, `sub_process`, `gateway`, `start_event`, `end_event`,
`external_lane`, `external_task`, `issue`, `color` (needs `color:`). Review-note
tags in use are added automatically, and show even without `legend:`.

### Colours

Each kind of element has its own colour, the same in every theme (SoftExpert's
convention): the start event yellow, activities blue, gateways orange, the Yes/No decision
blue, the end event red and the related procedure (a collapsed sub-process with its [+])
grey. The palette, the canvas, the legend, the minimap and the image, SVG and print outputs
draw them (the `.bpmn` export carries only `appearance.color`). The start's yellow is 1.7:1 on
white, under WCAG's 3:1 for an outline — the convention's colour, kept on purpose; the others
reach it. Each is
one CSS custom property on the editor, the border; the fill is that colour mixed with the
canvas at `--bpmn-fill`, so it darkens with a dark theme and the name inside keeps reading
(10.9:1 light, 7.6:1 dark, measured on an activity):

| Property | Default | Paints |
|---|---|---|
| `--bpmn-start` | `#e6c300` | Start events |
| `--bpmn-activity` | `#1597c9` | Tasks (and the border of an external participant's) |
| `--bpmn-decision` | `var(--bpmn-activity)` | The Yes/No decision (an exclusive gateway without its X) |
| `--bpmn-gateway` | `#d97706` | Gateways and intermediate events |
| `--bpmn-end` | `#d32f2f` | End events |
| `--bpmn-sub-process` | a grey of the theme | Collapsed sub-processes |
| `--bpmn-fill` | `45%` | How much of each colour its fill takes |

The defaults are declared in `@layer base` under `:where()`, so any rule of the app's sheet
wins, in a layer or out of one.

```css
.bali-bpmn-editor { --bpmn-activity: #2563eb; --bpmn-fill: 30%; }
```

An activity the app colours (`appearance.color`) leaves its kind's fill out, so the app's
colour reads as its legend shows it.

---

## Rules

Every rule has an id, a severity (`error` / `warning`), the element it points at
and a message. **The draft always saves;** "Finalize flow" refuses while there is
an error. Messages come from the i18n table (`rule_<ID>`), interpolating `%{name}`.

An element with an issue carries a warning triangle on the canvas. The top bar's «N pending»
lists every issue of the diagram, and the properties panel of the selected node, connection
or lane opens with the ones that point at it — message and rule id — under «Pending on this
element» (`props_issues`), the server's `issues` among them.

Each key below changes a default: R16 is on and R17/R19 off out of the box, R11 is an
error, and the options default to 2 lanes and 25 activities.

```ruby
rules: { disabled: %i[R16], enabled: %i[R17 R19], severities: { R11: :warning },
         messages: { R06: "Name the trigger, not «%{name}»." },
         options: { min_lanes: 3, max_activities: 40 } }
```

The options are positive whole numbers; anything else raises.

On by default — the standard catalogue of #1489:

| ID | Rule | Source |
|---|---|---|
| R01 | An activity has at most one incoming sequence flow | bpmnlint `fake-join`; Method and Style |
| R02 | An activity has at most one outgoing sequence flow | bpmnlint `no-implicit-split` |
| R03 | Every outgoing flow of an exclusive/inclusive split has a label | Method and Style; bpmnlint `conditional-flows` |
| R05 | Paths of a parallel/inclusive split that meet again are merged by a gateway; a path that ends in an end event needs no merge | Method and Style; AFAL COM-21 |
| R06 | The start event names its trigger (not "Start") | Camunda modeling guidelines |
| R07 | Each end event names the end state (not "End") | Camunda modeling guidelines |
| R08 | A message or timer event names the communication or the term, not just its kind («Mensaje», «Tiempo»). No element needs a description: a decision's criterion is its name (R09, B11) | AFAL EVM-04, EVM-06 |
| R09 | Every flow element has a name (merging gateways and parallel splits exempt) | bpmnlint `label-required`; AFAL COM-06, COM-08, DEC-01 |
| R10 | Every lane holds at least one activity | #1489 |
| R11 | A sub-process references something | #1489 |
| R12 | A start event and at least one end event | bpmnlint; AFAL EVI-01 |
| R13 | No disconnected element | bpmnlint `no-disconnected` |
| R16 | Distinct activity names | Method and Style; AFAL ACT-06 |
| R18 | No overlapping elements | #1489 |
| R21 | At least `min_lanes` lanes with activities (default 2): an empty lane is no participant | #1489; AFAL LAN-09 |
| R22 | Lanes have a specific name | Camunda modeling guidelines |
| R23 | Activities and gateways have a specific name | Camunda modeling guidelines |
| R24 | A start event has no incoming flow; an end event no outgoing | BPMN 2.0 §10.5 |
| R25 | No connection to a missing element | BPMN 2.0 §8.4.13 |
| R26 | Every flow element sits inside a lane (when there are lanes) | BPMN 2.0 §10.8 |
| B01 | An event-based gateway leads only to catching events or receive tasks, at least two | BPMN 2.0 §10.6.6; bpmnlint |
| B02 | A message flow joins different participants | BPMN 2.0 §9.3 |
| B03 | An association has an artifact or data element at one end | BPMN 2.0 §7.6 |
| B04 | No sequence flow touches an artifact or data element | BPMN 2.0 §8.4.13 |
| B05 | A link event has its pair (same name, other kind) | BPMN 2.0 §10.5.5; bpmnlint `link-event` |
| B06 | Error/cancel end events have no boundary to catch them at this level | BPMN 2.0 §10.5.3 |
| B08 | At most one blank start event | bpmnlint `single-blank-start-event` |
| B09 | No duplicate sequence flows | bpmnlint `no-duplicate-sequence-flows` |
| B10 | An instantiating event-based gateway has no incoming flow | BPMN 2.0 §10.6.6 |
| B11 | A decision (exclusive, Yes/No or inclusive split) is phrased as a question, and does not start with a verb («Autorizar solicitud») | Camunda modeling guidelines; AFAL COM-13, DEC-01 |
| B12 | No two ways out of a decision (exclusive or inclusive split) carry the same label — **error** | BPMN 2.0 §10.6.2; Method and Style |
| B13 | No sequence flow crosses into an external participant; while B13 is on, the editor refuses to draw one, to move an element across participants with its flows or to make a lane external under them; an imported diagram can bring one — **error** | BPMN 2.0 §8.4.13, §9.3 |

From AFAL's BPMN criteria matrix (Criterios BPMN Rev.01), the rules the matrix grounds
in BPMN 2.0, also on by default. Their id is the code of the criterion; `criteria` lists
every code a rule covers:

| ID | Rule | Criteria | Severity |
|---|---|---|---|
| COM-19 | A merge closes its split with the matching gateway: Yes/No → XOR, XOR → XOR, OR → OR, AND → AND (the opening is the merge's immediate dominator) | COM-15…COM-19 | error |
| COM-20 | Nested splits close from the inside out: each branch of the outer split reaches its merge through one connection. The message names the inner split (`%{inner}`), the nearest element every path of that branch goes through; `rule_COM-20_parallel` when the inner split is parallel and the merge exclusive (what follows the merge would run once per path); `rule_COM-20_implicit` when the branch splits without a gateway | COM-20 | error |
| COM-12 | A parallel split's outgoing flows carry no labels | COM-12 | error |
| COM-02 | The Yes/No decision has exactly two ways out (R03 asks for their labels) | COM-02, COM-07 | error |
| DEC-03 | The Yes/No decision's ways out answer its question (Yes / No) | DEC-03 | warning |
| EST-05 | Every cycle has a way out | EST-05 | error |
| EST-01 | Every element lies on a path from a start event to an end event | EST-01, EST-02, SEC-04, EVF-01 | error |
| VIS-10 | No element the host's palette does not offer (an imported diagram) | EVM-01, VIS-10 | error |
| EVI-03 | A start, end or conditional event names a fact or a state, not an action | EVI-03, EVF-03, EVM-09 | warning |
| EVI-05 | A plain start whose name speaks of a period («Cierre mensual») should be a timer start | EVI-05 | warning |

**AFAL's guidelines** — the matrix's criteria whose origin is «Lineamiento AFAL», not
BPMN 2.0 — are not in the editor's catalogue. They ship as an optional package that
registers them (`registerBpmnRule`); a host that follows AFAL's matrix imports it in the
**same bundle as the editor** — the island's own entry — so both share one rule registry:

```js
// app/javascript/bpmn-editor-island.js
import 'bali-view-components/bpmn-editor-entry'
import 'bali-view-components/bpmn-editor/afal-rules'
```

(With `registerBpmnEditor(application)` in the main bundle, import it there instead.)
Imported, they are on; `rules: { disabled: %i[ACT-02] }` still turns one off, and
`severities:`/`messages:` apply as to any rule. A host that does not import the package
never runs them, whatever `rules:` names — the editor warns in the console about a
configured id no rule has:

| ID | Rule | Criteria | Severity |
|---|---|---|---|
| COM-22 | A return to an earlier activity lands on a merging XOR placed before it, never on the activity nor on an AND | ACT-13, COM-22, EST-04 | error |
| EVF-04 | End events have distinct names | EVF-04 | error |
| SUB-05 | The flows into and out of a related procedure are labelled, and differ | SUB-05, SUB-06, SUB-07 | error |
| ACT-02 | An activity is worded as infinitive + object, not a noun («Validación de…») | ACT-02 | warning |
| ACT-07 | An activity does not only receive or pass on information («Recibir…», «Turnar…») | ACT-01, ACT-07, ACT-08 | warning |
| ACT-09 | No ongoing responsibility as an activity («Dar seguimiento», «Garantizar») | ACT-09 | warning |
| ACT-03 | No vague phrase, screen instruction («Dar clic») or several actions in one box | ACT-03, ACT-04, ACT-05 | warning |
| ACT-10 | Validating, reviewing, approving or authorizing is followed by a decision | ACT-10, ACT-11, ACT-12 | warning |
| LAN-08 | No two lanes with nearly the same name («Gerente Jurídico» / «Gte. Jurídico») | LAN-08 | warning |
| VIS-02 | The diagram is legible on its `page:` (11 px text printed at 6 pt or more) | VIS-02, VIS-08 | warning |

The «Rules» dialog is one table grouped by the matrix's chapters: id, rule, criteria,
source and severity (or «Off»).
VIS-10 needs to know the palette: the editor passes the palette keys the host leaves
enabled (`palette:`); with no palette configured it checks nothing.

The B rules are warnings. Off by default: R14 (gateway that merges and splits), R15
(unnecessary gateway), R17 (verb + object), R19 (flow too large, `max_activities`),
R04 (Yes/No decision with more branches), R20 (`min_activities`), B07 (complex
gateway).

The word lists the naming and wording rules match are i18n entries, pipe-separated,
compared without accents or case, so they follow the language of the UI and a host
rewrites any of them through `i18n:`: `generic_*_names` and `vague_verbs` (R06, R07,
R08, R17, R22, R23), `action_verbs`, `infinitive_endings` (Spanish `ar|er|ir`; empty in
English, where only `action_verbs` counts) and `not_infinitives` (EVI-03, B11, ACT-02,
ACT-03), `nominal_endings` (ACT-02), `transition_verbs` (ACT-07), `continuous_phrases`
(ACT-09), `vague_phrases`, `operative_phrases` and `conjunctions` (ACT-03),
`decision_verbs` (ACT-10), `periodic_words` (EVI-05).

**Blocks on the spot** come from the same switches: with R01/R02 on, a connection
that breaks one-in/one-out is refused with a message; R26 refuses a drop outside a
lane, R21 deleting below the minimum of lanes, B02/B03/B04 the
wrong kind of connector. Deleting a lane that holds elements is always refused.
A document that already breaks a rule (an imported one) still opens and saves; the
problems are listed as pending, and only the edits made on it are checked.

**App rules** register from JavaScript, or come from the server in `issues`:

```js
import { registerBpmnRule } from 'bali-view-components/bpmn-editor'

registerBpmnRule({
  id: 'APP1',
  severity: 'warning',
  check: (doc) => doc.nodes.filter((n) => n.type === 'user_task' && !n.fields?.form)
    .map((n) => ({ element_id: n.id, message: `«${n.name}» needs a form.` }))
})
```

The client answers for every rule it runs: a server issue for one of those (`R01`
in a `422`) is dropped, since the client re-checks the document as it is now. Server
issues for rules the client does not run — the app's own, or one `rules:` turns off —
stay until the next answer.

---

## Fields

The properties panel edits name and description, the timer expression, the
sub-process reference and the review notes. The app adds its own fields, stored
in the element's `fields`: per node type (`"*"` for every node) and for lanes.

```ruby
fields: {
  nodes: {
    "*" => [ { key: "owner_note", label: "Owner's note", type: "textarea", maxlength: 280 } ],
    user_task: [ { key: "duration", label: "Duration (minutes)", type: "number", min: 0, max: 480 },
                 { key: "systems", label: "Systems", type: "multi_select", url: "/systems/options" } ]
  },
  lanes: [ { key: "notes", label: "Notes", type: "textarea" } ],
  documentation: { maxlength: 1000 }   # the built-in «Description» of activities, events and gateways
}
```

Types: `text`, `textarea`, `number`, `select`, `multi_select` (local `options:` or a
remote `url:` answering `[{ id, label }]`), `readonly`.

Limits, checked when the component is built (`ArgumentError` otherwise):

A limit given as `nil` is no limit.

- `maxlength:` — a positive integer, on `text` and `textarea` fields and on
  `documentation:`. The control takes no more characters than that; a stored value already
  longer is shown whole and not cut. The server still has to check what it saves.
- `min:` / `max:` — numbers (a numeric string such as `"0"` too), `min` not above `max`, on
  `number` fields only. The browser's
  number control steps within them; it does not stop a typed value outside them, so the
  server checks that too.

---

## Extension points

1. **Link a sub-process to an existing entity** — a remote search at
   `urls[:references]?q=` answering `[{ id, label, description, url, group }]` — an
   array, nothing else. A request that fails, or an answer that is not an array, shows
   "The search failed" in the panel rather than "No results".
2. **Create the referenced entity** — "Create new" opens the app's drawer at
   `urls[:new_reference]?client_node_id=…&editor_id=…` (on its own when a
   sub-process is placed and there is no search). The app's form answers with:

   ```erb
   <%# create.turbo_stream.erb %>
   <%= bali_bpmn_reference_created(target: params[:editor_id], client_node_id: params[:client_node_id],
         reference: { id: procedure.id, label: procedure.name, url: procedure_path(procedure) }) %>
   ```

   The editor links the node and saves. Cancelled, the node stays unlinked and R11 lists it.
   The form's button closes the drawer on that answer only with `drawer: true`
   (`f.submit_group "Create and link", drawer: true`); without it the node is linked and the
   drawer stays open. The same holds for the lane responsible's and the import's drawers.
3. **Stencil** — the document's `stencil` shows as "To place"; dragging one creates a
   linked sub-process.
4. **Lane responsible** — a grouped search at `urls[:lane_assignees]?group=…&q=` (the
   groups are whatever `group` the app returns) and a drawer at `urls[:new_lane_assignee]`
   answered with `bali_bpmn_lane_assignee_created(target:, client_lane_id:, assignee:)`.
   **Or the whole lane, drawn by the app** — with `urls[:lane_panel]` the panel of a
   selected lane draws no «Name», no «External participant» checkbox and no responsible
   search: it loads `<turbo-frame id="bpmn-lane-panel">` from `urls[:lane_panel]` with
   `lane_id`, `name`, `kind` (`internal` / `external`), `assignee_id`, `assignee_group`,
   `assignee_label` (empty when the lane has none) and `editable` (`true` / `false`; a
   read-only editor loads it too) added to its query; any params the app wrote in the URL
   are kept, which is how its form learns the editor's DOM id. Picking another lane
   loads it anew, and so does the same lane changed (an answer, an undo). The lanes'
   `fields:` stay under it, drawn by the editor. Read-only, a
   click on a lane selects it and opens the panel with the frame at `editable=false`, with
   nothing that changes the diagram (a click on a node still
   only marks it); without `lane_panel` a reader's click on a lane selects nothing. The app answers
   with `bali_bpmn_lane_update(target:, client_lane_id:, name:, kind:, assignee:)` —
   `assignee: nil` removes it — applied as one step of undo; an external lane turns grey
   and is exported as its own participant, as with the checkbox, and a kind that would put
   a sequence flow across participants is refused while B13 is on. A `CustomEvent`
   `bali-bpmn:lane-update` works too, dispatched on the editor element itself: one
   dispatched from inside the frame bubbles past the editor with another target and is
   not heard.

   ```ruby
   urls: { save: …, lane_panel: flow_lane_panel_path(flow, editor_id: dom_id(flow, :bpmn)) }
   ```
5. **Import BPMN** — the toolbar button opens `urls[:import]?editor_id=…` in the drawer;
   the app turns the file into a document and answers `bali_bpmn_reload(target:
   params[:editor_id])`. Parsing BPMN is the app's: the dummy's drawer
   (`Admin::ProcessFlows::ImportsController`) does not, and reloads its sample so the
   round trip can be tried.
6. **Navigation** — read-only, a click on a node with `reference.url` navigates;
   editing, a double-click does. The cancelable `bali-bpmn:open-reference` event comes
   first (`event.preventDefault()` to handle it yourself).

The helpers (`Bali::BpmnEditorHelper`) render the `bali_bpmn_event` Turbo Stream
action: `bali_bpmn_reference_created`, `bali_bpmn_lane_assignee_created`,
`bali_bpmn_lane_update`, `bali_bpmn_reload`, and `bali_bpmn_event(event, target:, **detail)`, the generic form they
write. `target:` is required — the editor's DOM id, which it hands the drawer as
`editor_id` — and the event reaches that editor only: two editors on a page can hold the
same ids. A target that is not on the page is reported on the console and dropped. A
`reference:` or `assignee:` whose `url` is not a path or `http(s)` raises `ArgumentError`
(the rule of `Data`, which would otherwise raise on the next render of the saved document);
one that reaches the editor some other way (a hand-made `bali_bpmn_event`, a `CustomEvent`)
is linked without its `url`, as a pick in the search is.

The stream does not have to be a drawer's response: wherever Turbo applies it — a
broadcast to a page with `turbo_stream_from`, `Turbo.renderStreamMessage`, or a
`<turbo-stream>` the page receives some other way — it reaches the editor it names:

```ruby
# the import job, when it is done
Turbo::StreamsChannel.broadcast_stream_to(flow, content: ApplicationController.helpers.bali_bpmn_reload(target: "flow_#{flow.id}_bpmn"))
```

A long import can therefore answer at once, show the editor read-only with a notice while
the job runs, and broadcast `bali_bpmn_reload(target:)` (or replace the editor) when it
is done; the editor needs no «importing» state of its own.

### Events

Dispatched on the component element, bubbling:

| Event | `detail` |
|---|---|
| `bali-bpmn:ready` | `{}` — once, when the island has mounted, listens for the events below and has applied the ones it kept (see below) |
| `bali-bpmn:dirty-change` | `{ dirty }` — mark a tab, warn before leaving |
| `bali-bpmn:saved` | `{ document }` |
| `bali-bpmn:finalized` | `{ document }` |
| `bali-bpmn:open-reference` | `{ node_id, reference }` — cancelable |
| `bali-bpmn:badges-change` | `{ visible }` — the person switched «Show badges» |
| `bali-bpmn:compare-change` | `{ open, index, mode }` — the comparison opened, switched to another of `compare_with:` (`index`) or to another view (`mode`: `"side_by_side"` or `"overlay"`, the one drawn), or closed (`{ open: false, index, mode: null }`) — by the person («Compare», the comparison bar's picker, its views, its «×») or by `compare_open:` and `bali-bpmn:compare`. Nothing on load unless it opens there |
| `bali-bpmn:exported` | `{ request_id, format, frame, svg \| png, width, height, comparison? }` — the answer to `bali-bpmn:export`, see [Exporting for the app](#exporting-for-the-app) |
| `bali-bpmn:export-failed` | `{ request_id, message }` — a `bali-bpmn:export` that asked for what there is not (a `format` other than `"svg"` / `"png"`, a `frame` that is not a boolean, an empty `font_family`) or whose drawing failed |
| `bali-bpmn:selection-change` | `{ node_id, reference, type, lane_id, lane_name }` — the person picked a node (a click, or Enter / Space on a focused node): its id, its `reference` (or `null`), its element type and its lane (`null`s outside one). `{ node_id: null, reference: null }` when they cleared it (a click on the empty canvas, Escape) |

Listened for: `bali-bpmn:reload`, `bali-bpmn:reference-created`
(`{ client_node_id, reference }`), `bali-bpmn:lane-assignee-created`
(`{ client_lane_id, assignee }`), `bali-bpmn:lane-update` (`{ client_lane_id, name, kind,
assignee }` — the answer of `urls[:lane_panel]`; `assignee: null` removes it, a key left
out keeps the lane's, an unknown lane or a `kind` other than `internal` / `external` is
dropped), `bali-bpmn:select` (`{ node_id }`, `null` to clear —
the node is selected and brought into view if it is not; it is not echoed back as a
`selection-change`), `bali-bpmn:badges` (`{ visible }` — shows or hides the badges, with
no `badges-change` back), `bali-bpmn:compare` (`{ index, mode }` — opens the comparison
against `compare_with[index]` in `mode` (`"side_by_side"`, `"overlay"` or `true` for the default
view), switches either of them while it is open, or closes it with `{ mode: null }`; an omitted
`index` or `mode` keeps the current one. A detail naming an index outside the list or an unknown
mode is dropped. `compare-change` answers with what is drawn), `bali-bpmn:export`
(`{ request_id, format, frame, font_family }` — see [Exporting for the app](#exporting-for-the-app)). Like the others, only when
dispatched on the component element. `bali_bpmn_event("compare", target:, index: 1, mode: "overlay")`
sends it from a Turbo Stream. `select`, `badges`, `compare` and `export` sent after the editor's
controller connected but before the island listens (its bundle still loading, or the moment
after its first paint) are kept and applied, in order, once it does, and only then is `ready`
emitted — what the app sends on hearing it comes after them; one sent before the
controller connected is lost — wait for `bali-bpmn:ready`, or say it on load with
`selected_id:`, `badges:` or `compare_open:`.

Several flows in tabs: render one editor per `Bali::Tabs` panel, each with its own
`id:`, and listen for `dirty-change` on each. Leaving with unsaved changes: a full page
load gets the browser's warning; on a Turbo visit, with autosave (and always for the notes
of `annotatable:`) the pending change is sent at once, and without it the visitor is asked
to confirm.

---

## Embedding a diagram

A page that shows diagrams as part of its own UI — a map of processes next to the flow
behind the selected box (the «split view» preview) — needs the editor to draw and
report, and the app to decide:

```erb
<div class="h-[520px]">
  <%= render Bali::BpmnEditor::Component.new(
        data: ProcessMap.new(processes).to_h,          # boxes with `appearance:`
        chrome: :minimal, rules: false, selected_id: @process.id, min_zoom: 0.2,
        legend: [ { key: "current", label: "Current version", swatch: "color", color: "#16a34a" } ],
        id: "process_map") %>
</div>
```

- **The app's look**: each node's `appearance` (colour, dimmed, badge), explained in the legend.
  The wheel zooms a `chrome: :minimal` editor (`wheel_zoom: :auto`): its container is a box of
  its own. The badges show on load unless `badges: false`; «Show badges» lets the person hide them
  (`badge_toggle: false` takes it away), and `bali-bpmn:badges` `{ visible }` sets them from the
  app — say, one switch for every diagram of a screen, listening to `badges-change`.
- **Selection both ways**: `selected_id:` on load; `bali-bpmn:select` `{ node_id }` to move it;
  `bali-bpmn:selection-change` `{ node_id, reference }` when the person picks a node. In a
  read-only diagram the selection shows solid and haloed, with no handles, quick menu or
  properties panel (unless `annotatable:`). Nodes are focusable, and Enter or Space act as a click.
- **A click that only selects**: read-only, a click on a node with `reference.url` still
  navigates — unless the app takes `bali-bpmn:open-reference` over with
  `event.preventDefault()`; then the click only selects.
- **Minimal chrome**: the container gives the height; the editor fills it and fits again
  on every frame its size changes (no easing of its own, so an animated container never
  leaves it cut off). The page still scrolls over a read-only diagram: the wheel does not zoom it.
- **«Expand»**: beside the zoom, a minimal-chrome editor offers browser full screen — for a
  read-only panel too small to read; Esc or the same button bring it back, fitted again. It
  shows only where the browser allows full screen (`document.fullscreenEnabled`): not in an
  `<iframe>` without `allowfullscreen` — Lookbook's own frame, so open the preview on its own
  URL — nor on an iPhone.
- **Comparing from the app's own menu**: a `chrome: :minimal` editor has no «Compare» button.
  With `review: { compare_with: [...] }` the app opens the comparison on load
  (`compare_open: true`, `compare_index:`) or later from its own menu, dispatching
  `bali-bpmn:compare` `{ index, mode }` on the editor (`{ mode: null }` closes it), and keeps
  that menu in step with `bali-bpmn:compare-change` — which also says when the person closed
  it with «×» or picked another option in the comparison bar. The comparison fills the
  container like the diagram, with its bar (views, the list of changes, «×»), and follows
  `badges:`, the badge switch and `wheel_zoom:`.
- **Inside the app's own card**: a panel that draws the frame itself — its header on top,
  the flow edge to edge underneath — passes `bordered: false`, so there is one frame and it
  is the panel's. The header can be a `Bali::Card` with `style: :flush` (no border, radius or
  shadow) plus the app's own divider (`class: "border-b border-base-300"`). A comparison opened
  there can drop the bar's title, its «Elements paired by name» note, its «×» and the sides' captions
  with `review: { compare_bar: }`. The «Inside a card» preview has all three.
- **Swapping the document**: the app renders another editor — a Turbo Frame (the preview's
  own Stimulus controller points the frame's `src` at the flow's URL), or a `<template>` per
  document cloned into place.
- **A flow that slides in beside the map**: the preview puts the map in a
  `Bali::SplitView` with `collapsible: true` ([guide](../guides/master-detail.md#a-detail-that-slides-in-collapsible-true)).
  The preview uses `master_width: :equal` (map and flow the same width) and `height: :screen`
  (both as tall as the window leaves them); a minimal-chrome editor fills its pane's height and
  refits. The map has the whole width until a box is clicked; the frame's fetch opens the pane at
  once with its loading state, the flow lands beside the map, and «Close» or Esc give the width
  back. While the island's JavaScript loads, each editor shows a skeleton of its own. On `split-view:close` the app sends
  `bali-bpmn:select` `{ node_id: null }` so the map drops the selection too. An editor mounted
  in a pane that has no size yet waits for one before drawing. The detail is laid out at its
  open width from the first frame, so its diagram is fitted once; the map follows its
  shrinking column frame by frame.

---

## Full page

A screen whose whole purpose is the diagram — "edit the flow", "see version 1.0" — gets
the window rather than a 640 px box among the page's content:

It is `full_page:` and not `page:`, which already names the sheet the layout and the outputs
are laid on.

```erb
<%= render Bali::BpmnEditor::Component.new(
      data: FlowDiagram.new(@flow).to_h,
      editable: policy(@flow).edit_diagram?,
      urls: { save: flow_diagram_path(@flow), diagram: flow_diagram_path(@flow) },
      full_page: { title: @flow.name, close_url: flow_path(@flow),
                   status: { label: "Edit mode", color: :info } },
      id: dom_id(@flow, :bpmn)) do |editor| %>
  <% editor.with_action do %>
    <%= render Bali::Button::Component.new(name: "Publish", variant: :primary, size: :sm) %>
  <% end %>
  <% if @flow.importing? %>
    <% editor.with_notice do %>
      <%= render Bali::Alert::Component.new(color: :info, size: :sm) do %>Importing the BPMN file…<% end %>
    <% end %>
  <% end %>
<% end %>
```

- **The header is the server's**: «Exit» (a `Bali::Link` to `close_url:`), the title (the
  page's `h1`), the status (a `Bali::Tag`), the save status and the host's actions, wrapping on a
  narrow screen. Rendered in ERB rather than by the island so the slots take any markup and
  component of the host, and «Exit» is a real link before the JavaScript arrives. The island
  draws its save status into the header («Draft saved», «Saving…», «Could not save» — the notes'
  own with `annotatable:`) and the top bar no longer shows it, nor `status_label` or «Read only».
- **`status:`** is the host's word on the document — `"Read only"`, `{ label: "Locked", color:
  :warning }`, `"Version 1.0"`; any `Bali::Tag` colour. Omitted, the document's `status_label`
  is shown and kept current: a finalize, a 409 or a reload that changes it changes the header.
  The editor interprets no states: a read-only page is `editable: false` plus the status that
  says so.
- **«Exit» never loses work and never traps.** With nothing unsaved and no request out it is an
  ordinary link (Turbo follows it). Otherwise it waits — the debounce skipped, the request in flight
  answered, what was edited meanwhile sent — and then follows it; the link shows it is busy. If
  a save fails (422, a network error), a dialog offers «Retry» and «Exit without saving»; closing
  it stays on the page with the change still unsaved. A 409 met on the way reloads the server's
  document and stays, with the conflict notice. «Exit» does not trigger the leave-with-unsaved-changes
  guard of [Events](#events) a second time, and «Exit without saving» sends nothing more. A
  Ctrl/⌘-click opens `close_url` in a new tab and leaves the editor alone.
- **Height**: from the header's top edge to the bottom of the window (`100dvh`, at least 36rem),
  both in a page of its own and inside an app layout, under its topbar — the edge is measured
  and kept as what stands above it changes, as `Bali::SplitView` `height: :screen` does. Put
  nothing below it. A layout that keeps room below the page — `Bali::AppLayout`'s default
  `body_container: :wide` pads it with `p-4 md:p-6` — says how much in
  `--bali-bpmn-page-bottom` (0 by default), or its content scrolls by that much:

  ```css
  .app-layout-body-container { --bali-bpmn-page-bottom: 1rem; }
  @media (width >= 48rem) { .app-layout-body-container { --bali-bpmn-page-bottom: 1.5rem; } }
  ```

  `body_container: :full` has no padding and needs nothing. The editor inside keeps its own bars and fills the rest; the browser full
  screen button stays, and in full screen, with the header out of sight, the top bar shows the
  save status and `status_label` again.
- **Not with `chrome: :minimal`** (ArgumentError). `with_notice` and `with_action` without
  `full_page:` raise too.

## Editing

- **Palette**: click an element and click inside a lane, or drag it. Over a sequence
  flow it is inserted into it — nothing disconnects, and what follows moves along.
- **Quick menu** next to the selected element: activity, intermediate event,
  gateway, end, or "More", towards any of four directions, already connected. It opens where
  it covers no other element — to the right, to the left, below or above, 14 px from the
  element or further out (up to 104 px) when a neighbour or the lane below stands that near —
  so a click on a neighbour reaches the neighbour; with every place taken, to the right as
  before. A group
  frames elements and does not count; once open, the menu stays where it is while that
  place is free, so a pan or a zoom does not make it jump. When the
  spot ahead is taken the following elements move along; past the first or last lane,
  across the flow, that lane grows. Towards a lane the flow may not reach (an external
  participant, which takes message flows only), the element stays in its own lane, which
  grows to hold it. A direction where nothing can go (into a lane header) is disabled, and
  its tooltip says why.
- **Branching**: an activity has one way in and one way out (R01/R02). Asked for a second
  way out, the quick menu offers "Split with: Decision (exclusive) · Parallel" (and
  Inclusive when the palette has it): the gateway goes after the activity, the existing way
  out passes through it, and the new element is its second branch — one undo step. The
  existing way goes on straight; asked to put the new branch where it already goes, the
  new one goes beside it (below a horizontal flow, right of a vertical one). A Yes/No
  decision names its ways — the existing one «Sí»/«Yes», the new one «No» in the editor's
  language; the other gateways leave them as pending (R03). When the way out already leads
  to a splitting gateway, the new element is one more branch of it. A connection drawn by
  hand that the rule refuses stays refused, and the notice offers "Add gateway", which
  does the same. A way back into an activity that already has its way in enters through a
  merging XOR placed right before the activity, in its lane — the activity and what
  follows it move along.
- **Lanes**: add, rename in the header (double-click), drag the header over another
  lane to reorder or elsewhere to move them all, resize one lane or the common length,
  mark external (grey lane, white activities). A lane is never shorter than its title
  along the header (`laneMinSize`, `model/geometry.js`): naming it, the app's
  `lane-update` and opening a diagram saved narrower widen it, and the resize control
  stops there. A title longer than 300 px wraps to two lines, then ends in «…».
- **Connections**: drag from a node's dot, or the "Connect" tool (also the quick menu's
  arrow and the palette's connectors). While connecting, a banner over the canvas says
  what to pick next — «Esc» or «Cancel» end it —, the source stands out, a dashed line
  follows the pointer from it, what the connection may not reach is faded (not what a
  gateway would make valid: the notice offers it), the pointer is a crosshair and the
  properties panel stays closed. Drag an end to
  reconnect; pick exit/entry ports or "Recalculate route"; double-click a label to edit it.
  Routing is orthogonal and goes around elements; a label sits beside its line, next to
  where it leaves its source.
- **Selection**: Shift+click, Ctrl+A, "Select all", or "Box select" (for touch
  screens). Align vertically across lanes; horizontally only inside one lane.
- **Alignment guides**: while an element is dragged, a dashed line runs on the centre line it
  would share with every element of its column or its row — in the stretches between the
  shapes and the names drawn outside them, never over either. The line shows exactly
  while the drop will align them — a dropped element's centre goes to the 10 px grid, so
  that is within 5 px of the other centre — and it compares centres, not edges, so an event,
  a gateway and an activity line up. Several elements dragged together each get theirs; a
  dragged lane gets none.
- **Keyboard**: Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z), Ctrl+A, Delete/Backspace, Esc,
  arrows move the selection (10 px a press, Shift for 1 px; a run of presses is one undo
  step, and the local arrangement runs when the key goes up — a Shift nudge keeps its pixel).
  Shortcuts reach the editor last touched. Esc that cancels Connect or placing, a rename or
  the selection of an editable editor calls `preventDefault()`, so a page-level Esc (a
  `Bali::SplitView` detail) waits for the next one. A read-only selection is a pointer (often
  the app's «the one open»): Esc clears it and still reaches the page, as does an Esc with
  nothing to let go of.
- **Wheel**: zooms an editable canvas. Over a read-only diagram it scrolls the page, as
  anywhere else on it; the zoom bar and a pinch still zoom.
- **Place a name**: «Name position» in the properties panel of an event, a gateway or a data
  element — «Above», «Below» or «Auto» — and «Name direction» — «Horizontal» or «Vertical»:
  see [Name position](#name-position).
- **Change the type** of a task, a gateway or an event: «Type» in its properties panel lists
  the other elements of its palette group the app left enabled — a task any task, a gateway
  any gateway, a start event the start events, and so for intermediate and end events. The
  element stays where it is, with its id: its connections, notes, name, description, size and
  `fields` are kept, and it is one undo step. A name it never got (the old type's default)
  becomes the new type's; a timer that stays a timer keeps its expression; a gateway turned
  parallel drops the labels of its ways out, which a parallel split does not carry. A
  sub-process is tied to an entity of the app: it is offered no other type, and no task is
  offered to become one. The select refuses nothing: whether what the element is connected
  to still suits its new type is the rules' to say — an event-based gateway that leads to
  tasks (B01), one that starts the process with a way in (B10) — as pending issues, like any
  element drawn that way. `fields` of the old type the new one has no input for stay in the
  node and are saved as before; turning the type back shows them again.
- **Resize an activity**: the corner handle of the selected one, or «Size» in the
  properties panel; «Auto» returns to the type's size — see [Node size](#node-size).
- **Local arrangement** (always on) and **Tidy up**: see [Layout](#layout).
- **Orientation**: horizontal ↔ vertical lanes, keeping lanes and reading order.

## Layout

The **local arrangement** runs after every edit that changes the structure (add, insert,
connect, move, delete, rename); neither the user nor the host can turn it off. It keeps what
the user placed where they placed it and only fixes what collides: an element whose footprint
— shape, name and pending badge — runs into another moves *forward along the flow*, and so do
the ones after it. Two elements of one row — their shapes side by side along the flow — may
be left close, and the least is measured between the **shapes**: 20 px. There a name counts
where it is drawn, not as part of one box around its element: a gateway's stands above its
row, so the diamond comes as close to the activity before it as another activity would — as
long as the name does not reach over that activity's top port (with an activity of the
default width, a name up to 98 px wide; the widest, 100 px, keeps it one grid step further).
An event's name under it is drawn in that row, so the event keeps the room the name takes
(27 px for «Fin»). No name is left over another shape, another name, a pending badge or the
stub of a neighbour's port. A shape left closer than the least, or a little over another's
edge, moves forward to the least; only one dropped on another — over more than half of it —
goes to the next free spot, 80 px past the other's footprint (90 px between two activities,
the pending badge counted). Two neighbours closer than 36 px have their port stubs running
past each other: when the two ports face each other the connection is a straight line, or
takes one step halfway when they are not on one line and nothing stands or runs there;
otherwise it is routed like any other. Across rows the room is the one it always was — a
box around each element with its name, 15 px from the next row's (26 px between two
activities one over the other) and 40 px along the flow — because the router needs its
channels there. A connection that finds no way through a gap still pushes what follows
along, from its far end first and then from the element right after its near one; if not
even so, the diagram is spaced as before elements could be left close. A lane is fitted to
where a name stood before this release (a gateway's is drawn 12 px higher), so a diagram
saved before is not moved by its first edit. A deletion that leaves a stretch of the flow wider than a column empty in
every lane closes it: what lies beyond moves back, all lanes together, and nothing before the
gap moves. Lanes grow and shrink to their content; connections are routed again. The edit and
its arrangement are one undo step, and the nodes slide into place (0.22 s) instead of jumping.
Typing in the properties panel, resizing lanes and moving the pool are not re-arranged.

**Tidy up** lays the whole diagram out again: a straight happy path, the branches of a split
symmetric around it, exceptions alternating below and above, aligned columns and uniform
spacing. Then it fits the view, clear of the toolbars and of the open legend or properties
panel. A fit never goes below **40 %**; a larger diagram opens at its start and scrolls.

With `layout: :compact` (the default) the columns fold into **bands**: the first reads left
to right, the next comes back right to left under it, and so on — the flow serpentines down
the lanes, which stay horizontal and whole, each holding one group of rows per band it takes
part in. Tidy up takes the fewest bands with which the diagram fits `page:` legibly, so a
diagram that fits straight stays straight; one that fits no way takes the band count that
shows it largest. A step on a returning band is a straight line out of the left side. Vertical
lanes are always laid out straight. `layout: :straight` keeps one band.

Before folding, compact **tightens** the flow: each column as wide as what it holds (an
event or a gateway with its name), tasks 120 px wide (their name takes more lines), 40 px
between neighbours, and the names of events and gateways wrapped at 100 px into up to three
lines. Only if the tightened flow still does not fit legibly does it fold, into the fewest
bands. Legible is unchanged: 6 pt for the 11 px text (VIS-02). The page fit measures what
the outputs draw — lanes ending just past the content, not with the canvas' room for the
next element. The 10-step «Alta de proveedor» of the demo fits a landscape letter page
straight at 0.727; 14 steps and more fold.

The Lookbook playground starts with `layout: :straight`: a demo builds a flow step by step
and reads it left to right. The component's default stays `:compact`.

**Fits the page legibly** means the canvas' running text (names and labels, 11 px) prints at
**6 pt or more**: 11 px is 8.25 pt, so the diagram may shrink to 6 / 8.25 ≈ 0.73 of its size
inside the sheet's 10 mm margins, measured on what the image export draws (content, margins and
title). `model/page.js` (`pageFit`) computes it.

The canvas reserves no room for the **legend**: when the view settles with an element under
the open legend, it folds itself to its title. Opened again by hand, it stays open until the
view moves.

What is kept at zero after any operation:

- elements on top of each other; a flow element outside its lane or on its header;
- a connection through an element, an element's name or a pending badge;
- two connections sharing a stretch of line (parallel lines keep ≥ 12 px apart);
- labels on labels, lines or elements; a badge on a label;
- two branches of a gateway with up to three ways out leaving by the same side. The
  continuation in the gateway's own lane (with none, the branch most in line with it) leaves
  straight by the reading-direction side — right, or bottom in vertical lanes — and the others
  by the side towards their target. "Tidy up" keeps that continuation on the gateway's row
  even when the longest way ahead goes to another lane.

Conventions, and where they come from:

| Convention | Source |
|---|---|
| Orthogonal connections, as few bends and crossings as possible; a jump where two lines cross | Camunda best practices, *Creating readable process models* (avoid crossing flows) |
| The happy path in a straight line, left to right (top to bottom in vertical lanes) | Bruce Silver, *BPMN Method and Style* (2nd ed.) — the happy path; Camunda (model left to right, emphasize the happy path) |
| Splits drawn symmetrically | Camunda (model symmetrically) |
| A loop back runs under or over the flow, not through it | Camunda (avoid crossing flows); *Method and Style* |
| Flow in on the left/top side, out on the right/bottom; a gateway's branches leave by distinct corners, the straight one by the reading side | *Method and Style*; Camunda (model symmetrically) |
| Uniform element sizes, a 10 px grid, uniform spacing | *Method and Style* |
| Event names below the event, gateway names above it; a connection's label next to where it leaves its source | *Method and Style* (labeling); Camunda (labeling gateways and their outgoing flows) |
| Text annotations and data objects next to the element they belong to | *Method and Style* |
| Message flows between participants drawn vertically (horizontally in vertical lanes) | *Method and Style* (collaboration diagrams) |
| No overlapping elements | bpmnlint, `no-overlapping-elements` |
| Lanes fitted to their content | *Method and Style* |

The measurement behind this is `test/javascript/bpmn_editor/support/layoutQuality.js`; the tests
run it over five reference flows after Tidy up (both orientations) with these caps, and
over 200 random sequences of 30 edits (hard violations: 0, and no deletion leaves a stretch
wider than a column empty).

| Reference flow | Hard | Crossings | Avg. bends | Max. bends |
|---|---|---|---|---|
| Invoice (3 lanes, external participant) | 0 | 0 | ≤ 1 | ≤ 2 |
| Decision with rework | 0 | ≤ 1 | ≤ 1.5 | ≤ 4 |
| Three-branch parallel | 0 | 0 | ≤ 1 | ≤ 2 |
| 60 activities, 4 lanes | 0 | 0 | ≤ 1 | ≤ 2 |
| Two external participants | 0 | 0 | ≤ 1 | ≤ 2 |

## Outputs, notes and comparison

- **Download .bpmn**: BPMN 2.0 XML with diagram interchange. A node's `appearance.color`
  goes on its `BPMNShape` twice: as **BPMN in Color** (OMG, BPMN MIWG, 2018 —
  `color:border-color` and `color:background-color`, namespace
  `http://www.omg.org/spec/BPMN/non-normative/color/1.0`), the attributes the
  specification names, and as **bpmn.io's** `bioc:stroke` and `bioc:fill` (namespace
  `http://bpmn.io/schema/bpmn/biocolor/1.0`), which bpmn-js and Camunda Modeler read and
  write — they write both pairs too. The background is the tint the canvas paints. The
  namespaces are declared only when a node has a colour, so a document without one
  exports as before; `badge` and `dimmed` are not exported — no interchange format has them — and neither is a lane's `appearance`. External lanes become
  participants of their own (message flows are only valid between participants);
  a referenced sub-process becomes a `callActivity` whose `calledElement` is the
  reference's `id` — an `xsd:QName`, so an id that does not start with a letter or `_`
  goes out prefixed (`101` → `_101`), like every other id in the file; an importer maps
  it back. Ids that would meet in the file (`a b` and `a_b`, `1` and `_1`, an external lane
  `main` and the main participant) are told apart with `_2`, `_3`… in document order, and
  every reference follows. Unknown types travel in a `bali:element` extension.
- **Download image (PNG) / SVG and Print**: the whole diagram, with the `name:` as title,
  `status_label` under it and the `watermark:` across. When it fits `page:` legibly it is laid
  on a sheet of that size, centred inside 10 mm margins and shrunk only as much as it must;
  otherwise it keeps its own size. Print uses the same sheet (`@page` of the page's size).
- **Review notes**: numbered markers on elements, a text and a tag from
  `review: { tags: }`, edited in the properties panel and saved in `annotations`.
- **Comparison**: with `review: { compare_with: }` — one comparison, or a **list** the
  comparison bar offers to pick from (`[{ document:, label:, match: }, …]`) — "Compare"
  (or the app: `compare_open:`, `bali-bpmn:compare`) shows what was added (green), removed (red) and changed (amber). It opens **side by
  side**, the two panes' zoom and panning kept together («Sync», on by default); pointing
  at an element highlights its counterpart in the other pane (a step moved to another lane
  shows where it was and where it is); «Only changes» fades what did not change. The
  **overlay** (one canvas) is offered only for versions of one process: `match: :id`, or
  `:auto` with more than half of the paired elements paired by id (`SAME_PROCESS_SHARE`,
  model/diff.js) — two different processes drawn on one canvas would read as one. An element is
  changed when its name, type, description, lane, event kind or reference changed (for a
  connection, its label and kind), not when it merely moved. How the two documents pair
  their elements is `match:`:
  - `:auto` (default) — by id first, then what id left unpaired by name, with the rules of
    `:name` below. A version whose ids the app recreated (a destructive import) still
    pairs; two different processes pair by name. Ids are trusted only while at least half
    of the named elements they pair keep their name (`ID_NAME_AGREEMENT`): two processes
    whose ids the app numbers on its own (rows `1`, `2`…) share ids without being related,
    and then pair as `:name`.
  - `:id` — two versions of **one** document, whose ids are stable across saves. A renamed
    task is *changed*.
  - `:name` — two **different** documents that share steps ("Supplier onboarding"
    against "Customer onboarding"), whose ids mean nothing to each other. Elements pair
    by normalized name (case, accents and spacing ignored), lanes by name, connections
    by the pair of elements they join; unnamed elements (gateways, events) pair by type
    by **structure** — the already paired elements they come from and lead to, repeated
    until nothing more pairs — and only without that evidence by type in order of
    appearance. A name repeated in a document pairs first within the lane of the same
    name, then by position along the flow. A renamed task is *removed* plus *added* — by
    name nothing else ties the two together. The header says "Elements paired by name".

  A changed element carries its reasons (`name`, `type`, `documentation`, `lane`, `event`,
  `reference`); one whose lane changed is **moved to another lane**, marked ⇄ and counted
  apart. The summary above the diagram reads "N added · N removed · N changed (N moved to
  another lane)" — each count in its singular or plural — and opens into the list of
  changes, each with what changed («type: Task → Service task», «lane: Control desk →
  Purchasing», «name: …»): picking one brings it to the middle and highlights it, on the
  overlay or in its pane side by side.

  Colour is never the only cue (WCAG 1.4.1): added, removed, changed and moved elements,
  lanes and connections also carry a mark — **+**, **−**, **✎**, **⇄** — on daisyUI's
  `success` / `error` / `warning` with their `-content` colour, legible in the light and
  the dark theme; the comparison's legend shows them, and the node's accessible name says
  them.

  Over one canvas, a removed lane is drawn after the current ones with its elements in
  its band, and a removed element whose old place is taken moves along the flow until
  both read. Side by side, each pane fits its own diagram, again when the editor resizes.

### Exporting for the app

An app that lays the flow in a document of its own (a PDF with its header and footer,
built on the server) asks the editor for the drawing instead of downloading it — the
editor is what lays out a document that arrives without coordinates. It works in
`chrome: :minimal` and `:full`, editable or not:

```js
const editor = document.getElementById('flow_1_bpmn')
editor.addEventListener('bali-bpmn:exported', (event) => {
  const { request_id, svg, width, height } = event.detail
  if (request_id === 'pdf-42') upload(svg, width, height) // the app's own code
})
editor.addEventListener('bali-bpmn:export-failed', (event) => console.error(event.detail.message))
editor.dispatchEvent(new CustomEvent('bali-bpmn:export', {
  detail: { request_id: 'pdf-42', format: 'svg', frame: false }
}))
```

The request, `bali-bpmn:export` on the component element:

| Key | Default | |
|---|---|---|
| `request_id` | `null` | Anything; returned as sent, so the app tells its answers apart |
| `format` | `"svg"` | `"svg"` (the markup as a string) or `"png"` (a `data:image/png;base64,…` URL drawn at 2×, 1× for a diagram over 8000 px on a side, as «Download image») |
| `frame` | `true` | `true`: what «Download SVG» draws — the `name:` as title, `status_label` under it, the `watermark:`, on the `page:` sheet when it fits. `false`: **the drawing alone at its own size**, no title, status label, watermark or sheet |
| `font_family` | — | The CSS `font-family` the SVG declares, e.g. `"Inter, sans-serif"`. Without it, `system-ui, -apple-system, 'Segoe UI', sans-serif` |

The answer, `bali-bpmn:exported` on the same element: `{ request_id, format, frame, svg,
width, height }` (`png` and `scale` instead of `svg` for a PNG). `width` and `height`
are the drawing's size in CSS pixels — the SVG's own `width` / `height`, and the PNG's
size divided by `scale`. The drawing is the document as shown: the nodes' and lanes' `appearance`
(colour, fading) and their badges only while they are shown (the person's «Show badges», or
`bali-bpmn:badges`). A request sent before the island listens is kept and answered once it
does (after `bali-bpmn:ready`, since the drawing is asynchronous); one sent before the
editor's controller connected is lost — wait for `ready`.

**With the comparison open** (`compare_open:`, `bali-bpmn:compare`, «Compare»), the answer
also carries `comparison`:

```js
comparison: {
  label: 'Version 1', index: 0, mode: 'side_by_side',
  before: { svg, width, height },   // the compared document, its removed elements marked
  after:  { svg, width, height },   // this document, its added and changed elements marked
  summary: { added: 3, removed: 1, changed: 2, moved: 1, text: '3 added · 1 removed · 2 changed (1 moved to another lane)' },
  changes: [
    { state: 'changed', mark: 'moved', label: 'Moved to another lane', kind: 'node', id: 't5',
      type: 'send_task', name: 'Notify the requester', lane: 'Control desk', reasons: ['lane'],
      detail: ['lane: Requester → Control desk'] },
    …
  ]
}
```

Both sides are drawn whatever the view on screen (side by side or overlay), with the
comparison's marks — the colour and the **+ − ✎ ⇄** chip, drawn as lines — on elements,
lanes and connections; `frame: true` gives each the title, with «Before · label» and
«Now» as its subtitle. `changes` is the summary panel's list, in its order and its words
(the editor's locale): one row per lane and node, `lane` the node's lane in its own
document (`null` for a lane), `mark` the chip (`moved` is a change of lane), `detail` what
the list shows under the name. `summary` counts connections too, as the panel does, so
its counts can exceed `changes.length`. The top-level `svg` is the document without marks.

**prawn-svg.** The SVG is plain SVG 1.1: `<text>` (one per line), concrete colours (`#rrggbb`
in attributes, `rgb()` in `style`), no `<foreignObject>`, no CSS, no `dominant-baseline`
(each baseline is placed explicitly), arrowheads with `orient="auto"`. A host draws it
with `pdf.svg(svg, width: …, enable_web_requests: false)`; `test/bali/components/bpmn_editor/prawn_svg_export_test.rb`
does that with a sample. Fonts: prawn-svg takes the first family of the list it knows and
falls back to `sans-serif` → Helvetica, a PDF standard font with no characters outside
Windows-1252. To embed the host's own font, register it under the family the SVG
declares — the default's first name, or the one passed in `font_family`:

```ruby
pdf.font_families.update("Inter" => { normal: "fonts/Inter-Regular.ttf",
                                      semibold: "fonts/Inter-SemiBold.ttf",
                                      bold: "fonts/Inter-Bold.ttf" })
pdf.svg(svg, width: pdf.bounds.width, enable_web_requests: false) # svg from font_family: "Inter, sans-serif"
```

The drawing uses weights 400, 500, 600, 700 and 800; prawn-svg falls back to the nearest
style the family has (with Helvetica, 500 and 600 print regular). Text is wrapped by
character count, not measured, so a font of similar width keeps every label inside its shape.

---

## On a narrow screen

Two thresholds, both about the editor itself, not the window (an editor in a narrow
column of a wide page counts as narrow):

- **The editor narrower than 768 px when it mounts** (`NARROW_WIDTH`; not `chrome: :minimal`, which has no palette and no toolbar): the palette,
  «To place» and the legend start folded (the person opens them). Opened, the palette is a layer
  over the canvas with a close button, and it folds again once an element is picked to place.
  Selecting an element does not open the properties panel by itself — it would cover the canvas and the quick menu. «Properties», in
  the view toolbar while something is selected, opens it.
- **The canvas narrower than 40rem** (a container query on `.bpmn-canvas`, flow.css): the
  toolbars show their icons only (the name stays as the accessible name and the title) and
  stack, the minimap steps out, the legend sits above the zoom bar (and steps out while the
  quick menu is open), and the «Connect» banner wraps below the toolbars.

With room on neither side of the selected element, the quick menu goes below it, slid sideways
to stay inside the canvas.

---

## Accessibility

The canvas is mouse-first, like the Gantt's: keep a non-canvas path to what matters
(a list of activities, a form). What the island does carry: real buttons with
`aria-label`s and `aria-pressed` states, labelled groups, native modal `<dialog>`s
(`dialog.bpmn-dialog`, opened with `showModal()`: over the whole page, the rest inert,
focus given back on close), the pending panel as a list and the rules as a table,
notices in live regions, visible
focus, documented shortcuts, and a `<noscript>` notice in the mount.

The canvas keeps React Flow's small attribution link, in the page's theme. Its MIT licence
would let it go (`proOptions: { hideAttribution: true }`, which the Gantt uses), but the
authors ask commercial users who hide it to subscribe to React Flow Pro; whether to hide it
is the maintainers' call, not a default here.

## Lookbook previews

| Preview | What it shows |
|---|---|
| `bali/bpmn_editor/playground` | The whole editor against the dummy's endpoints, every option a parameter: `sample` (invoice, empty, rework, parallel, partners, large), `orientation`, `palette`, `layout`, `page` (Letter, A4, Legal × landscape, portrait), `lock_orientation` (false, true, horizontal, vertical), `external_lanes`, `autosave`, `optional_rules`, `rule_severity` (default, strict, relaxed: `rules:` with `enabled:`, `disabled:`, `severities:`, `messages:` and `options:`; structure: `rules: :structure`; off: `rules: false`), `server`, `theme`, `locale`, `name`, `watermark`, `fresh`, `activity_shape`, `legend`, `minimap` (both on here). Each sample keeps its own record; `fresh` puts it back on every visit |
| `bali/bpmn_editor/macroprocess_map` | A map of processes drawn as chevrons (`activity_shape: "chevron"`) with the default chrome; `activity_shape=card` for the cards, `legend` and `minimap` add them, `hidden` takes `zoom`, `fit`, `fullscreen` or all three away. Stored in horizontal lanes and shown in vertical ones (`lock_orientation: :vertical`); `lock_orientation` takes `horizontal` or `false` too |
| `bali/bpmn_editor/default` | Read-only viewer: no `editable:`, no `urls:`. `legend` and `minimap` add them. `appearance` on: the app's colours, fading and badges on four elements and one lane (`Sin responsable`), explained in the legend and carried into the outputs |
| `bali/bpmn_editor/split_view` | The «50/50» pattern in a collapsible `Bali::SplitView`: a map of processes in vertical lanes (`appearance:`, `chrome: :minimal`, `rules: :structure`, a colour legend), alone until a box is clicked, and then, sliding in beside it, the read-only flow behind that box (`chrome: :minimal`, `annotatable:`); «Close» or Esc return to the map. `?selected=b3` is a deep link (`selected_id:`, opened on load). The dummy's own Stimulus controller listens to `selection-change` (and shows the box's lane from it), takes `open-reference` over, swaps the right-hand editor and drives "Previous" / "Next" with `bali-bpmn:select`; a version picker swaps the document too, and the app's own «Compare» menu compares the flow against its previous version or another flow (`bali-bpmn:compare`, kept in step by `compare-change`); `?compare_open=true` opens it comparing |
| `bali/bpmn_editor/compare_flows` | "Supplier onboarding" against "Customer onboarding" or "Employee onboarding" (`match: :name`) or its own previous version (`match: :id`), picked from links above the editor. `compare_open` / `compare_index` open it comparing on load; `chrome=minimal` draws it without the top bar, with the app's own menu (option and view) above it |
| `bali/bpmn_editor/full_page` | `full_page:`: the header with «Exit», the title, the status, the save status, the app's actions (`actions`) and a notice above the canvas (`notice`). `mode` (edit, read only, locked, version) picks the status, and `document` gives none of the app's: the document's own `status_label`, kept current; `server`: `slow` makes «Exit» wait ~2 s for the save, `error` makes it offer «Retry» and «Exit without saving»; `autosave` off leaves «Exit» the last change to save |
| `bali/bpmn_editor/in_a_card` | A panel that draws the frame itself: a `Bali::Card` with `style: :flush` as its header and a `chrome: :minimal` flow with `bordered: false` under it (`bordered` puts the editor's frame back to compare). `compare` opens it against another process, and `title`, `match_note`, `exit` and `captions` are `review: { compare_bar: }` |
| `bali/bpmn_editor/host_export` | The app asking for the drawing (`bali-bpmn:export`): a `chrome: :minimal` flow with buttons for the SVG without frame, the PNG and the framed SVG, and a comparison open in the editor exported with both sides and its changes; each answer is shown under its editor (the images, and the summary as JSON). The buttons are the dummy's own Stimulus controller |
| `bali/bpmn_editor/host_integration` | The app around the editor: a console of the `bali-bpmn:*` events, buttons answering through the Turbo Stream helpers, the read-only pattern (an alert above a locked editor), and two flows in `Bali::Tabs` marked while unsaved |
| `bali/bpmn_editor/rules_gallery` | One rule at a time: a flow that breaks it (`example=failing`) or follows it (`passing`), with the issues panel open. `optional_rules` loads the optional rule package. The examples are `test/fixtures/bpmn_editor/rule_examples.json`, shared with the JS tests |
| `bali/bpmn_editor/configured` | Palette with disabled items and notes; legend with added/removed entries |
| `bali/bpmn_editor/review` | Review notes, comparison and the watermarked outputs; `editable` lets notes be added |
| `bali/bpmn_editor/catalog` | Every palette element as its icon draws it and as the canvas does, with its name |
| `bali/bpmn_editor/pair` | Two editors on one page: an event the app sends to one reaches that one only |
| `bali/bpmn_editor/placed_names` | The names of a start event and of a decision placed by hand (`label_position`) and an end event's turned to read upwards (`label_orientation`), the rest left to the editor; `editable` (on its own record) offers «Name position» and «Name direction» in the properties panel, and `orientation` draws it in vertical lanes |
| `bali/bpmn_editor/resized_activities` | Two activities with a size of their own and the rest «Auto»; `editable` (on its own record) offers the corner handle, «Size» and «Auto» in the properties panel; off, the read-only viewer draws the stored sizes |

The samples are `test/fixtures/bpmn_editor/samples.json`, in English and Spanish, read by
the dummy (`BpmnSampleFlows`) and by the JS layout tests alike.

**Dummy-only switches.** The playground's `server` parameter adds `?server=` to the
editor's URLs, and the dummy answers as a host in trouble would: `conflict` (409),
`error` (422 with messages), `reject_save` (422 with messages and `issues`, one of them on
an activity), `slow` (~2 s), `issues` (the server's own pending issues),
`reject_finalize` (Finalize → 422 with issues) — `Admin::ProcessFlows::DemoServer`, for
demonstration only. The optional rule package loads only where a preview asks for it: the
dummy builds a second island bundle (`test/dummy/app/javascript/bpmn-editor-island-with-rules.js`,
`import 'bali-view-components/bpmn-editor/afal-rules'`) and those previews point the island's
meta tags at it. The import drawer (`Admin::ProcessFlows::ImportsController`) does not
parse BPMN: it reloads the sample and answers `bali_bpmn_reload`.

`/admin/process_flows/:id` in the dummy is the editor in a real layout, with the
drawers of the extension points working; `/admin/process_flows/:id/edit` is the same flow with
`full_page:`, under the layout's topbar and beside its side menu.
