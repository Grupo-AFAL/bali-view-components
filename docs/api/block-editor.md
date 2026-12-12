# Bali::BlockEditor::Component

A rich text editor powered by [BlockNote](https://www.blocknotejs.org/) and React, integrated into Rails via a Stimulus controller. Provides a modern block-based editing experience with support for rich text, code blocks, tables, multi-column layouts, file uploads, @mentions, #entity references, inline comments, AI assistance, and PDF/DOCX export.

Content can be stored as BlockNote JSON, HTML or **Markdown**, and the UI comes in two sizes -- a full block editor or a cut-down `:simple` preset for description fields. For forms, `Bali::FormBuilder` wraps both behind [`f.rich_text_group` / `f.block_editor_group`](#formbuilder-helpers).

## Installation

Everything in this section is **free software** (MPL-2.0 or MIT) and needs no commercial licence. The paid BlockNote XL packages are deliberately *not* part of it -- see [BlockNote XL packages](#blocknote-xl-packages-paid-opt-in).

### Step 1 -- npm packages

```bash
yarn add @blocknote/core@^0.53.0 @blocknote/react@^0.53.0 @blocknote/mantine@^0.53.0 \
         @mantine/core@^8.3.0 @mantine/hooks@^8.3.0 \
         react@^19 react-dom@^19
```

The three `@mantine/*` entries are easy to miss: `@blocknote/mantine` needs `@mantine/core` and `@mantine/hooks` and does not bring them along.

Code blocks are syntax-highlighted by default, which needs one more package:

```bash
yarn add shiki@^3
```

You can skip `shiki` if you render the component with `syntax_highlighting: false` (see [Syntax highlighting](#syntax-highlighting)). Leaving highlighting on *without* `shiki` installed still builds, but code blocks fail at runtime and the console shows `` BlockEditor: syntax highlighting is on but `shiki` could not be loaded ``.

All of these are declared as **optional** peer dependencies of `bali-view-components`, so your package manager will neither install them for you nor warn when they are missing. The ranges come from `package.json`, and each stops before the next major nobody has run here: `@blocknote/*` `>=0.53.0 <0.54.0`, `@mantine/*` `>=8.3.0 <9`, `react` / `react-dom` `>=18.0.0 <20`, `shiki` `>=1.17.4 <4`.

**Keep every `@blocknote/*` package on the same version.** Mixing, say, `@blocknote/core` 0.52.1 with `@blocknote/react` 0.51.0 is not a build error -- the packages share types and internal ProseMirror plugin keys across the boundary, so a mismatch surfaces as a menu that never opens or content that silently fails to serialise. Upgrade them as a set.

**Keep exactly one copy of each `prosemirror-*` package in the bundle.** This one has a signature symptom: the editor mounts, renders and accepts typing, but **Enter does nothing** -- the caret stays on the same line and the console shows

```
RangeError: Can not convert <> to a Fragment (looks like multiple versions of prosemirror-model were loaded)
    at Transaction.split
```

ProseMirror validates nodes with `instanceof` against its own copy of the classes, so two copies in one bundle make `splitBlock` -- which is what Enter runs -- throw. Nothing else breaks, which is why it survives a smoke test.

The duplicate comes from the lockfile, not from your code. With Yarn 1 it appears when you bump `@blocknote/*`: the new package asks for a range the existing lock entry does not literally list, so yarn adds a **second** entry instead of re-resolving the first, even when one version satisfies both. Check with:

```bash
find node_modules -type d -name prosemirror-model -maxdepth 4
```

More than one hit means you have it. The fix is to force a single copy in your `package.json`:

```json
"resolutions": {
  "prosemirror-model": "^1.25.11",
  "prosemirror-transform": "^1.12.0",
  "prosemirror-view": "^1.42.2"
}
```

then `yarn install` and rebuild. Re-check after every `@blocknote/*` upgrade: `resolutions` keeps the tree deduped but the pinned floor has to move with the editor.

> **Node >= 22 is required.** `@blocknote/core` 0.52 depends on `lib0` `1.0.0-rc.22`, which declares `engines.node: ">=22"`. Yarn 4 does not check it: on Node 20, `yarn install` adds `lib0` with no error and no warning, so the install will not tell you. This repository's own CI runs Node 22 for this reason. `lib0` is the only package in the tree that asks for 22.

### Step 2 -- esbuild flags

Bali's assets are bundled with esbuild. Two settings are required; both were found by building a real application, and each fails as a hard build error rather than a warning:

```javascript
// esbuild.config.mjs
const config = {
  entryPoints: ['app/javascript/application.js'],
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  outdir: 'app/assets/builds',

  // The BlockNote/Mantine packages expose their stylesheets through the
  // "style" export condition (e.g. the `@blocknote/mantine/style.css` that
  // BlockNoteEditorWrapper.jsx imports). Without this, those subpaths do
  // not resolve and the build fails.
  conditions: ['style'],

  loader: {
    // Without these, the build stops with a batch of "No loader is configured
    // for '.woff2' files" errors (18 in the app this was measured on) coming
    // from the fonts BlockNote and Mantine ship with their CSS.
    //
    // `file` and not `dataurl`: inlined, BlockNote's Inter (nine weights, each
    // as woff2 and woff) puts BlockNote's and Mantine's CSS at 395 KB gzipped;
    // with `file` it is 35 KB, and the browser fetches only the weights it paints.
    '.woff': 'file',
    '.woff2': 'file',
    '.ttf': 'file',
    '.eot': 'file'
  }
}
```

> **No `publicPath: '/assets'` next to `file`, or the fonts 404.** esbuild writes each font's URL relative to the CSS it emits -- `url("./inter-v12-latin-500-W67HLOMG.woff2")` -- and Propshaft rewrites it to the digested path it serves, `/assets/inter-v12-latin-500-W67HLOMG-356485f0.woff2`. With `publicPath: '/assets'` the URL comes out as `/assets/inter-v12-latin-500-W67HLOMG.woff2`. Propshaft resolves a URL by its logical path, and `/assets` is where it is mounted, not part of that path: it looks for `assets/inter-…`, finds nothing, logs `Unable to resolve '/assets/inter-v12-latin-500-W67HLOMG.woff2' for missing asset 'assets/inter-v12-latin-500-W67HLOMG.woff2'` and leaves the URL as written, which 404s. `dataurl` works with or without `publicPath`, at the size above.

The same thing on the CLI:

```bash
esbuild app/javascript/application.js --bundle --format=esm --jsx=automatic \
  --conditions=style \
  --loader:.woff=file --loader:.woff2=file \
  --loader:.ttf=file --loader:.eot=file \
  --outdir=app/assets/builds
```

> **Link the CSS, or the editor looks broken and nothing fails.** The editor's stylesheets are imported from JavaScript, so esbuild emits them as a **separate file** next to the bundle -- an `application.js` entry point produces `app/assets/builds/application.css`. If your layout only has `javascript_include_tag "application"`, add the matching `stylesheet_link_tag "application"`. Otherwise every test still passes, nothing is logged, and the editor simply renders unstyled.

### Step 3 -- Rails configuration

Enable the component in your Bali initializer:

```ruby
# config/initializers/bali.rb
Bali.config do |config|
  config.block_editor_enabled = true
end
```

The component does not render unless `block_editor_enabled` is `true`. When it is `false` the component logs a warning through `Rails.logger.warn` on every render, and in `development` it also renders a visible red dashed notice in place of the editor. In every other environment it renders an empty string -- which is why `assert_response :success` happily passes on a page whose editor never appeared.

### Step 4 -- Create a dedicated entry

The BlockEditor controller is **not** exported from the package root (`bali-view-components`), because pulling it in would drag React and BlockNote into every bundle. Give it its own bundler entry — the whole file is one line:

```javascript
// app/javascript/editor.js
import 'bali-view-components/block-editor-entry'
```

A dedicated entry matters for two reasons: the editor imports CSS from JS (in its own entry esbuild emits it as `editor.css`; inside the main entry it would be appended to your application stylesheet), and the editor weighs several MB that only capture screens need.

The entry registers the controller on the Stimulus application your app exposes as `window.Stimulus` — it deliberately does **not** start a second application, because two applications scanning the same DOM mount every controller twice. If your app does not set `window.Stimulus`, either expose it or use the [manual registration](#alternative----bundle-it-eagerly) below.

### Step 5 -- Load it lazily

Loading the entry from the form view does not work: Bali drawers and modals inject their content with fetch + `innerHTML`, and `<script>` tags inserted through `innerHTML` never execute — the editor stays unmounted with an empty div and no error. Loading it in every layout wastes several MB on pages with no editor.

Two pieces solve this. Import the loader once in your MAIN bundle (it weighs nothing):

```javascript
// app/javascript/application.js
import 'bali-view-components/block-editor-loader'
```

And publish the digested asset paths in your layout's `<head>` (the helper is exposed to host views by the engine):

```erb
<%= block_editor_meta_tags %>
```

The loader watches the DOM and injects the editor's `<link>` and `<script>` the first time a `block-editor` controller appears — full page, Turbo navigation or drawer alike. `block_editor_meta_tags` defaults to assets named `editor.js` / `editor.css`; pass `js:`/`css:` to override, or `css: nil` if your entry emits no stylesheet.

### Alternative -- bundle it eagerly

If your app uses the editor on most pages (or you prefer no indirection), skip Step 5 and register the controller straight into your main bundle:

```javascript
import { registerBlockEditor } from 'bali-view-components/block-editor'

registerBlockEditor(application)
```

This is the setup the lazy path replaces: everything travels in `application.js`, on every page.

---

## BlockNote XL packages (paid, opt-in)

> **This section is pending review by legal and is not legal advice.** What follows separates two
> different kinds of statement, and you should treat them differently. The "Licence facts" block
> below is *measured* -- every line in it was read out of the installed package metadata and the
> repository, and can be re-checked with the commands given. Everything after it summarises what
> the BlockNote project publishes about its own commercial terms; it is a convenience restatement
> of an upstream marketing page, it is not verified, and whether any of it makes a given
> deployment compliant is a question for the legal team, not for this document. Do not treat this
> page as a clearance to ship the XL packages.

Four optional features are built on **BlockNote XL** packages, licensed `GPL-3.0 OR PROPRIETARY`.

### Licence facts as of `@blocknote/*` 0.53.0

Measured on the versions this repository installs (the 0.52.1 column re-checked at 0.53.0:
all seven `license` fields are identical). Re-check with
`npm view @blocknote/<pkg>@<version> license`, and for what ships in the published gem/npm
package, the `files` array in the repository root `package.json`.

| Package | `license` field at 0.52.1–0.53.0 | `license` field at 0.46.2 | Reached from |
|---|---|---|---|
| `@blocknote/core` | `MPL-2.0` | `MPL-2.0` | static import, always |
| `@blocknote/react` | `MPL-2.0` | `MPL-2.0` | static import, always |
| `@blocknote/mantine` | `MPL-2.0` | `MPL-2.0` | static import, always |
| `@blocknote/xl-ai` | `GPL-3.0 OR PROPRIETARY` | `GPL-3.0 OR PROPRIETARY` | `import()` in `index.js`, only when `ai_url:` is set |
| `@blocknote/xl-multi-column` | `GPL-3.0 OR PROPRIETARY` | `GPL-3.0 OR PROPRIETARY` | `import()` in `index.js`, only when `multi_column: true` |
| `@blocknote/xl-pdf-exporter` | `GPL-3.0 OR PROPRIETARY` | `GPL-3.0 OR PROPRIETARY` | `import()` in `exportPdf()`, only when the user clicks Export PDF |
| `@blocknote/xl-docx-exporter` | `GPL-3.0 OR PROPRIETARY` | `GPL-3.0 OR PROPRIETARY` | `import()` in `exportDocx()`, only when the user clicks Export DOCX |

Their non-BlockNote companions are permissively licensed: `ai` is `Apache-2.0`, `docx` is `MIT`,
`@react-pdf/renderer` is `MIT`, `@mantine/core` and `@mantine/hooks` are `MIT`, `shiki` is `MIT`.

Four further facts, each checkable:

1. **The 0.52 upgrade changes no licence.** All seven `@blocknote/*` packages declare exactly the
   same `license` string at 0.52.1 as they did at 0.46.2. The upgrade moves versions, not terms.
2. **No XL code is distributed by this project.** The four XL packages appear in
   `bali-view-components` only as module specifier strings inside dynamic `import()` calls. They
   are absent from `dependencies` and from `peerDependencies`, they are not vendored, and the
   `files` array of the published npm package (`app/**/*`, `lib/bali/**/*.rb`, `MIT-LICENSE`,
   `README.md`) contains no XL code. Installing `bali-view-components` installs no XL package.
   `bali-view-components` itself is `MIT`.
3. **They are installed in `test/dummy`.** The demo/test application lists all four in its
   `package.json` so the features can be exercised. `test/dummy` is not published to npm and is
   not part of the gem.
4. **Reaching for them is a deliberate act by the host application.** A host must both install
   the package and turn the feature on. Neither happens by default, and an app that does neither
   builds and runs with no XL package present.

**What is NOT settled here:** whether AFAL's own use of any XL package -- in `test/dummy`, in a
host application, or in CI -- is covered by GPL-3.0 or requires a commercial licence, and what
the terms of such a licence are. That determination belongs to legal and must be made before GA.

| Package | Feature | Enabled by | License |
|---------|---------|-----------|---------|
| `@blocknote/core`, `@blocknote/react`, `@blocknote/mantine` | Core editor | always | **MPL-2.0** -- free for any project, including closed-source |
| `@blocknote/xl-multi-column` | Multi-column layouts | `multi_column: true` | **GPL-3.0 or commercial** |
| `@blocknote/xl-pdf-exporter` + `@react-pdf/renderer` | PDF export | `export: true` / `export: [:pdf]` | **GPL-3.0 or commercial** |
| `@blocknote/xl-docx-exporter` + `docx` | DOCX export | `export: true` / `export: [:docx]` | **GPL-3.0 or commercial** |
| `@blocknote/xl-ai` + `ai` | AI assistance | `ai_url: '...'` | **GPL-3.0 or commercial** |

**These packages are not declared as peer dependencies of `bali-view-components`, on purpose.** Listing them as peers led people to install them reflexively -- and installing them is the act that puts a closed-source app on the hook for the licence. Install them explicitly, only after deciding you are entitled to:

```bash
# Multi-column layouts
yarn add @blocknote/xl-multi-column@^0.53.0

# PDF export
yarn add @blocknote/xl-pdf-exporter@^0.53.0 @react-pdf/renderer@^4

# DOCX export
yarn add @blocknote/xl-docx-exporter@^0.53.0 docx@^9

# AI assistance
yarn add @blocknote/xl-ai@^0.53.0 ai@^6
```

**What BlockNote publishes about these terms** (unverified restatement -- read the source before relying on any of it, and see the review notice at the top of this section):

- **Open-source projects (GPL-3.0 compatible):** described as free to use under GPL-3.0.
- **Closed-source / proprietary applications:** described as requiring a [BlockNote Business subscription](https://www.blocknotejs.org/pricing) for a commercial licence to use any XL package. Pricing, seat counts and the scope of a licence are stated on that page; they have changed before and are deliberately not copied here.
- Startup and non-profit discounts are mentioned on the same page.

Whether any of that applies to a particular deployment is a legal determination, not an engineering one.

### How "optional" actually works at build time

Every XL import in this component is a dynamic `import()` inside a `try`, **awaited one per line**. That shape is load-bearing, not style:

```javascript
// index.js
try {
  const xlAi = await import('@blocknote/xl-ai')
  await import('@blocknote/xl-ai/style.css')
  const aiLocales = await import('@blocknote/xl-ai/locales')
  const aiSdk = await import('ai')
  // ...
} catch (error) { /* feature stays off */ }
```

esbuild only treats a dynamic import as optional when it can attribute the failure to a surrounding `try`, and it cannot do that for an import nested in a `Promise.all` argument list. While these imports were grouped in a `Promise.all`, an application that installed only the free core **did not compile at all** -- 27 esbuild resolution errors for packages it had deliberately not bought. That is fixed; keep the one-await-per-line shape if you touch this code.

What this does and does not buy you:

- An app that never installs the XL packages **builds and runs**. Turning the corresponding feature on at render time logs a console error and the feature stays off.
- An app that *does* install them gets them in the bundle as separate chunks, loaded on demand: the multi-column chunk when `multi_column: true`, the AI chunk when `ai_url` is set, the exporter chunks when the user clicks an export button. The base editor bundle stays free of them.

---

## Basic Usage

### Minimal Editor

```erb
<%= render Bali::BlockEditor::Component.new(
  editable: true,
  placeholder: 'Start typing...'
) %>
```

### Read-Only Display

```erb
<%= render Bali::BlockEditor::Component.new(
  initial_content: @document.content,
  editable: false
) %>
```

`editable: false` also turns uploads off, whatever `upload_url:` says. That is worth stating
because the default is the other way round: **not passing `upload_url:` does not disable
uploads, it enables them** — the default is `:auto`, which resolves to the engine's own
endpoint. A viewer that still accepted uploads was collecting unattached blobs nobody could
see (#1092).

`readonly:` is accepted as a deprecated alias of `editable: false` and is removed in 4.0. It
used to be a silent no-op: not a parameter, so it landed in `**options` and was painted as
`readonly="readonly"` on a `<div>`, where it means nothing — the screen stayed editable.

### Inside a Form

When `input_name` is provided, the editor syncs its content to a hidden input field. Use `format:` to control the serialization format.

```erb
<%= form_with model: @post do |f| %>
  <%= render Bali::BlockEditor::Component.new(
    initial_content: @post.content,
    input_name: 'post[content]',
    format: :json,
    placeholder: 'Write your post...'
  ) %>

  <%= f.submit 'Save' %>
<% end %>
```

**Format options:**
- `:json` (default) -- Serializes as BlockNote JSON. Lossless round-trip. **Adaptive** — see below.
- `:blocks` -- Always `editor.document`: an Array of blocks.
- `:prosemirror` -- Always the ProseMirror document: `{ "type": "doc", … }`.
- `:html` -- Serializes as HTML via `blocksToHTMLLossy`. Lossy (some block-level metadata may be lost).
- `:markdown` -- Serializes as Markdown via `blocksToMarkdownLossy`. Lossy, but keeps the column readable by everything else in the app: search, plain-text exports, APIs, LLM prompts.

An unknown `format:` raises rather than falling through to JSON.

#### The two JSON shapes

`:json` writes **one of two shapes**, and which one is not a preference — it is whether the
document holds a comment mark. BlockNote strips those from `editor.document`, so the editor
switches to the ProseMirror document to keep them:

| | `:blocks` (`editor.document`) | `:prosemirror` (`getJSON()`) |
|---|---|---|
| Root | `Array` of blocks | `{ "type": "doc", "content": [...] }` |
| Wrappers | none | `blockGroup` / `blockContainer` |
| Node properties | `props` | `attrs` |
| Tables | `{ "type": "tableContent", "rows": [...] }` | `table` → `tableRow` → `tableCell` |

That switch is not triggered by the host: it is triggered by **the first user who leaves a
comment**, and with auto-save that comment rewrites the column into the other schema without
anyone asking. Everything server-side that reads it — extracting references, indexing text,
diffing versions, exporting — then meets a shape it was not written for (#1091).

So pin the shape when the column is read by anything other than the editor:

```erb
<%= render Bali::BlockEditor::Component.new(
  initial_content: @document.content,
  input_name: 'document[content]',
  format: :blocks,
  config: { comments: { url: :auto, commentable: @document, user: current_user_hash } }
) %>
```

`format: :blocks` with comments on is a **trade-off**: the threads survive in their store,
their anchors do not, because the anchor is the mark `editor.document` strips. The editor
warns in the console the first time it drops one. `format: :prosemirror` keeps everything and
pins the other shape.

#### Through the wrappers

`DocumentEditor` takes `format:` too and hands it to the editor it mounts — and when you do
not pass one, **it pins `:prosemirror` as soon as `comments:` is on** (#1098). That screen is
the one the adaptive default hurts most: comments plus auto-save means the first reader to
comment rewrites the column's schema. Pinning writes from the very first save what the
adaptive shape was going to write anyway, only declared. An explicit `format:` always wins,
`:json` included — a host that wants the adaptive behaviour asks for it and gets it.

```erb
<%= render Bali::DocumentEditor::Component.new(
  title: @document.title,
  initial_content: @document.content,
  document_url: document_path(@document),
  config: { comments: { url: :auto, commentable: @document, user: current_user_hash } }
) %>
<%# no format: → :prosemirror, because comments are on %>
```

`DocumentPage` does **not** take `format:` and raises if you pass one: it mounts a read-only
editor with no `input_name`, so it renders no hidden input and there is nothing to serialize.
The keyword would be an option that does nothing — and left to fall through it would paint
`format="blocks"` on the wrapper div in silence, which is the failure mode of #1092.

Two ways to tell what you were handed:

```ruby
Bali::BlockEditor.content_format(@document.content)  # => :blocks, :prosemirror or nil
```

```js
// The hidden input declares it, server-rendered and kept up to date on every write
outputElement.dataset.contentFormat // => "blocks" | "prosemirror" | "html" | "markdown"
```

Each format has a matching input prop, so the stored value is *parsed* rather than shown as raw source:

| `format:` | Load the stored value with | Parsed by |
|-----------|---------------------------|-----------|
| `:json` | `initial_content:` | `JSON.parse` (or `setContent` for ProseMirror JSON) |
| `:html` | `html_content:` | `editor.tryParseHTMLToBlocks` |
| `:markdown` | `markdown_content:` | `editor.tryParseMarkdownToBlocks` |

Before the editor mounts, the hidden input already carries the **original** content for the configured format. A form submitted without ever touching the editor round-trips the stored value instead of blanking the column.

### Loading HTML Content

If you have existing HTML content (e.g., from a legacy Trix editor), use `html_content:` instead of `initial_content:`. The editor parses the HTML into blocks on mount.

```erb
<%= render Bali::BlockEditor::Component.new(
  html_content: @post.body_html,
  input_name: 'post[content]',
  format: :json
) %>
```

### Storing Markdown

Use `format: :markdown` with `markdown_content:` to keep a plain `text` column that stays legible outside the editor.

```erb
<%= render Bali::BlockEditor::Component.new(
  markdown_content: @post.body,
  input_name: 'post[body]',
  format: :markdown
) %>
```

Markdown is a lossy target by construction (BlockNote names the serializer `blocksToMarkdownLossy`): anything Markdown cannot express -- including this component's custom inline content, `@mentions` and `#entity references` -- is not guaranteed to survive a round-trip. Use `:json` when fidelity matters more than legibility.

---

## Presets

`preset:` chooses how much editing UI is exposed.

| `preset:` | Formatting toolbar | Side menu (drag handle / `+`) | Slash menu (`/`) | File panel |
|-----------|-------------------|-------------------------------|------------------|------------|
| `:full` (default) | complete | yes | yes | yes |
| `:simple` | block type select, bold, italic, strikethrough, inline code, link | no | no | no |

```erb
<%= render Bali::BlockEditor::Component.new(
  markdown_content: @task.description,
  input_name: 'task[description]',
  format: :markdown,
  preset: :simple
) %>
```

`@mentions` and `#entity references` still work under `:simple` when their respective options are configured -- the preset only removes the three menus listed above.

> **The simple preset restricts the UI, never the schema.** Tables, images, columns and every other block spec stay registered even though nothing in the simple UI can insert them. This is deliberate: if the schema could not represent a construct already present in stored content, merely opening a record and saving it would silently destroy that part of the document.

---

## Text size

`size:` sets how large the editor renders its content.

| `size:` | Body text | h1 | h2 | h3 |
|---------|-----------|----|----|----|
| `:xs` | 0.75rem (12px) | 36px | 24px | 15.6px |
| `:sm` | 0.875rem (14px) | 42px | 28px | 18.2px |
| `:md` (default) | 1rem (16px) | 48px | 32px | 20.8px |
| `:lg` | 1.125rem (18px) | 54px | 36px | 23.4px |

```erb
<%= render Bali::BlockEditor::Component.new(
  markdown_content: @task.description,
  input_name: 'task[description]',
  preset: :simple,
  size: :sm
) %>
```

**The scale is uniform.** BlockNote declares the size of the editor body once and derives everything inside it in `em` -- headings at `3em`/`2em`/`1.3em`/`1em`/`.9em`/`.8em`, and `font-size: inherit` for paragraphs, list items, quotes and table cells. Changing `size:` therefore moves the whole document in proportion; it never leaves the paragraphs at one scale and the headings at another.

The geometry a list is read by scales with it: the bullet gutter, the indent per nesting level and the height of a check row are all part of the text's rhythm, and at 12px text a 24px gutter reads as a list whose markers have drifted away from it. Code blocks scale too. Every one of these spells exactly the px it always did at `:md`.

The editor **chrome** does not scale: toolbars, the side menu, the slash menu and the comment thread cards keep their size at every setting. They are UI rather than content, and shrinking a menu below its hit target is not what a compact field asked for.

`size:` pairs naturally with `preset: :simple`, which already shortens the editor to textarea height -- together they turn the editor into something that reads as a form field rather than a document canvas. It is forwarded by the FormBuilder helpers like any other option:

```erb
<%= f.rich_text_group :description, size: :sm %>
```

An unknown size raises `ArgumentError` at the call site rather than silently falling back to the default.

---

## Syntax highlighting

Code blocks are highlighted with [Shiki](https://shiki.style/) by default (`syntax_highlighting: true`). Turning it off swaps in BlockNote's plain code block and never loads `shiki`:

```erb
<%= render Bali::BlockEditor::Component.new(syntax_highlighting: false) %>
```

**This is the single biggest lever on bundle size.** `shiki` pulls in the whole grammar set, and the grammars dwarf the highlighter itself. In one application, turning highlighting off took the built bundle from **14.3 MB to 3.6 MB**.

Highlighting on is worth it for documentation-style content; for a description field or a comment box it rarely is. `shiki` is only needed when highlighting is on -- see [Step 1](#step-1----npm-packages).

---

## FormBuilder helpers

`Bali::FormBuilder` exposes the editor the way Rails exposes `rich_text_area`: bind a plain text column and get an editor, with no wiring at the call site.

```erb
<%= form_with model: @task, builder: Bali::FormBuilder do |f| %>
  <%= f.rich_text_group :description %>
  <%= f.block_editor_group :body, preset: :full, format: :json %>
<% end %>
```

| Helper | Preset | Default format | Use for |
|--------|--------|----------------|---------|
| `f.rich_text_group` / `f.rich_text` | `:simple` | `:markdown` | Description and note fields: bold/italic/lists over a plain text column |
| `f.block_editor_group` / `f.block_editor` | `:full` | `:markdown` | Full block editing; pass `format: :json` for BlockNote's native document JSON |

The `*_group` variants wrap the field in `Bali::FieldGroupWrapper` (label, `help:` text, errors); the bare variants render just the editor. Both derive `input_name` from the attribute and read the current value from the model through the prop matching `format:`, so no `markdown_content:` / `html_content:` / `initial_content:` is needed at the call site. Any other option is forwarded to `Bali::BlockEditor::Component`.

> **Not to be confused with `f.rich_text_area_group`.** That one is the ActionText/Trix helper and has nothing to do with this component -- different editor, different storage, different dependencies. The name similarity is unfortunate; check which one you are calling.

---

## Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `initial_content` | `String`, `Hash`, `Array` | `nil` | BlockNote JSON (or ProseMirror JSON) content to load |
| `html_content` | `String` | `nil` | HTML string to parse into blocks on mount |
| `markdown_content` | `String` | `nil` | Markdown string to parse into blocks on mount |
| `input_name` | `String` | `nil` | Hidden input `name` attribute for form submission |
| `format` | `Symbol` | `:json` | Serialization format: `:json` (adaptive), `:blocks`, `:prosemirror`, `:html` or `:markdown`. See [The two JSON shapes](#the-two-json-shapes) |
| `preset` | `Symbol` | `:full` | UI preset: `:full` or `:simple` (see [Presets](#presets)) |
| `size` | `Symbol` | `:md` | Text size of the editor body: `:xs`, `:sm`, `:md` or `:lg` (see [Text size](#text-size)) |
| `syntax_highlighting` | `Boolean` | `true` | Highlight code blocks with Shiki. `false` never loads `shiki` |
| `editable` | `Boolean` | `true` | Whether the editor is editable. `false` also turns uploads off |
| `readonly` | `Boolean` | — | **Deprecated**, removed in 4.0. Alias of `editable: !readonly` |
| `placeholder` | `String` | `nil` | Placeholder text shown when editor is empty |
| `upload_url` | `String`, `:auto` | `:auto` | Upload endpoint URL. `:auto` resolves from engine routes; `nil` turns uploads off, and so does `editable: false` |
| `export` | `Boolean`, `Array` | `false` | Enable export. `true` for both, or `[:pdf]`, `[:docx]`, `[:pdf, :docx]` |
| `export_filename` | `String` | `'document'` | Base filename for exported files (without extension) |
| `show_export_buttons` | `Boolean` | `true` | Render the built-in export buttons. `false` keeps export enabled but hides them, for callers driving `block-editor#exportPdf` / `#exportDocx` from their own UI |
| `ai_url` | `String` | `nil` | AI chat endpoint URL. Enables AI features when set |
| `mentions_url` | `String` | `nil` | Remote mentions search endpoint URL |
| `mentions` | `Array` | `nil` | Static list of mentionable users |
| `references_url` | `String` | `nil` | Entity reference search endpoint URL |
| `references_resolve_url` | `String` | `nil` | Batch entity reference resolution endpoint URL |
| `references_config` | `Hash` | `nil` | Custom entity type display configuration |
| `multi_column` | `Boolean` | `false` | Enable multi-column layouts (requires `@blocknote/xl-multi-column`) |
| `table_of_contents` | `Boolean` | `false` | Enable table of contents sidebar |
| `table_of_contents_container_id` | `String` | `nil` | DOM id to portal the table of contents into, instead of rendering it beside the editor |
| `comments` | `Hash` | `nil` | Inline comments configuration -- see [Comments](#comments). Comments are on when a Hash is given |
| `comments_container_id` | `String` | `nil` | DOM id to portal the threads sidebar into, instead of rendering it beside the editor |
| `**options` | `Hash` | `{}` | Additional HTML attributes passed to the wrapper div |

---

## Built-in Features (No Integration Required)

These features work out of the box with zero configuration:

- **Rich text** -- Bold, italic, underline, strikethrough, inline code
- **Headings** -- Levels 1-3
- **Lists** -- Bullet, numbered, checklist, toggle
- **Blockquotes**
- **Tables** -- Resizable with header rows
- **Code blocks** -- Syntax highlighting via Shiki for 22 languages (opt out with `syntax_highlighting: false`)
- **Dividers**
- **Slash menu** -- Type `/` to access all block types (`preset: :full` only)
- **Inline comments** -- MPL-2.0, no XL package required (see [Comments](#comments))

### Opt-in Features (XL Packages)

These features require explicit opt-in **and installing the corresponding paid-licence packages yourself** -- they are not peer dependencies (see [BlockNote XL packages](#blocknote-xl-packages-paid-opt-in)):

- **Multi-column layouts** -- 2 and 3 column layouts via slash menu (`multi_column: true`)
- **PDF/DOCX export** -- Export editor content to PDF or DOCX files (`export: true`)
- **AI assistance** -- AI-powered text generation and editing (`ai_url: '...'`)

If an XL package is not installed, the build still succeeds and the feature simply does not activate: the loader logs a console error and moves on. If it *is* installed, it lands in a separate chunk that is only fetched when the feature is used, so the base editor bundle stays free of it. See [How "optional" actually works at build time](#how-optional-actually-works-at-build-time) for why the code is written the way it is.

### Supported Code Languages

JavaScript, TypeScript, Python, Ruby, HTML, CSS, JSON, Bash, SQL, YAML, Markdown, XML, Java, Go, Rust, PHP, C, C++, C#, Swift, Kotlin, Plain Text.

---

## File Uploads

File uploads allow users to drag-and-drop or paste images, videos, audio, and other files into the editor.

### Option A: Engine Routes (Recommended)

Mount the Bali engine in your routes and the upload URL auto-resolves:

```ruby
# config/routes.rb
mount Bali::Engine => '/bali'
```

The engine provides `POST /bali/block_editor/uploads` which:
- Validates file type via MIME type detection (not just extension)
- Validates file size -- the effective default is **50 MB** (`Bali::BlockEditorUploadsController::MAX_FILE_SIZE`), used whenever `block_editor_max_upload_size` is left unset
- Blocks dangerous extensions (`.exe`, `.bat`, `.sh`, etc.)
- Creates an Active Storage unattached blob and returns `{ url: "..." }`

Configure authorization and limits:

```ruby
# config/initializers/bali.rb
Bali.config do |config|
  config.block_editor_enabled = true

  # Authorization - receives the controller instance
  config.block_editor_upload_authorize = ->(controller) {
    controller.current_user.present?
  }

  # Custom upload handler (optional, defaults to Active Storage)
  config.block_editor_upload_handler = ->(file, controller) {
    blob = ActiveStorage::Blob.create_and_upload!(
      io: file,
      filename: file.original_filename,
      content_type: file.content_type
    )
    Rails.application.routes.url_helpers.rails_blob_path(blob, only_path: true)
  }

  # Customize allowed types and size
  config.block_editor_allowed_upload_types = ['image/jpeg', 'image/png', 'image/webp']
  config.block_editor_max_upload_size = 5.megabytes
end
```

### Option B: Custom Upload Endpoint

Point to your own endpoint:

```erb
<%= render Bali::BlockEditor::Component.new(
  upload_url: '/api/uploads'
) %>
```

Or set it globally:

```ruby
Bali.config do |config|
  config.block_editor_upload_url = '/api/uploads'
end
```

**Your endpoint must:**
1. Accept `POST` with `multipart/form-data` containing a `file` field
2. Validate the CSRF token (`X-CSRF-Token` header). The editor reads it from `<meta name="csrf-token">`; on a page without one -- `csrf_meta_tags` renders nothing where forgery protection is off, as in Rails' test environment -- the file is sent without the header, and an endpoint that requires it answers 422, which the editor shows as an upload error.
3. Return JSON: `{ "url": "/path/to/uploaded/file" }`
4. Return a non-2xx status on failure

### Disabling Uploads

```erb
<%= render Bali::BlockEditor::Component.new(
  upload_url: nil
) %>
```

---

## @Mentions

Mentions let users type `@` to reference people. The suggestion menu appears with matching results.

### Static Mentions

Pass a list of users directly. Best for small, fixed lists.

```erb
<%= render Bali::BlockEditor::Component.new(
  mentions: [
    { id: 1, name: 'Alice Johnson' },
    { id: 2, name: 'Bob Smith' },
    { id: 3, name: 'Carlos Rivera' }
  ]
) %>
```

You can also pass simple strings:

```erb
<%= render Bali::BlockEditor::Component.new(
  mentions: ['Alice', 'Bob', 'Carlos']
) %>
```

### Remote Mentions

For larger user bases, point to a search endpoint:

```erb
<%= render Bali::BlockEditor::Component.new(
  mentions_url: '/api/users/search'
) %>
```

**Your endpoint must:**
1. Accept `GET` with a `?q=` query parameter
2. Return JSON: `[{ "id": 1, "name": "Alice Johnson" }, ...]`
3. Set `Accept: application/json` in the response

**Example Rails controller:**

```ruby
# app/controllers/api/users_controller.rb
class Api::UsersController < ApplicationController
  def search
    users = User.where('name ILIKE ?', "%#{params[:q]}%").limit(10)
    render json: users.map { |u| { id: u.id, name: u.name } }
  end
end
```

### Mention Data in Content

Mentions are stored in BlockNote JSON as inline content:

```json
{
  "type": "mention",
  "props": { "user": "Alice Johnson", "id": "1" }
}
```

---

## #Entity References

Entity references let users type `#` to reference domain objects like tasks, projects, or documents. Results are grouped by type with color-coded indicators.

### Setup

Entity references require two endpoints. **The engine ships both** — declare your
referenceable types once in `Bali.entity_reference_types` and point the editor at
`bali.entity_references_path` / `bali.resolve_entity_references_path`. That registry also
feeds `references_config`, so the chips get their icon, label and color without a second
declaration. See the entity references section of `docs/guides/engines.md`.

The rest of this section documents the wire contract, which is what you implement yourself
if you don't mount the engine:

```erb
<%= render Bali::BlockEditor::Component.new(
  references_url: '/api/entity_references',
  references_resolve_url: '/api/entity_references/resolve'
) %>
```

### Search Endpoint (`references_url`)

Called when the user types `#` followed by a query.

**Request:** `GET /api/entity_references?q=login`

**Response:**

```json
[
  { "entityType": "task", "entityId": "42", "entityName": "Fix login bug" },
  { "entityType": "project", "entityId": "7", "entityName": "Q4 Release" },
  { "entityType": "document", "entityId": "15", "entityName": "Login Flow Spec" }
]
```

**Example Rails controller:**

```ruby
# app/controllers/api/entity_references_controller.rb
class Api::EntityReferencesController < ApplicationController
  def index
    q = params[:q].to_s.downcase
    results = []

    results += Task.where('name ILIKE ?', "%#{q}%").limit(5).map do |t|
      { entityType: 'task', entityId: t.id, entityName: t.name }
    end

    results += Project.where('name ILIKE ?', "%#{q}%").limit(5).map do |p|
      { entityType: 'project', entityId: p.id, entityName: p.name }
    end

    render json: results
  end
end
```

### Resolve Endpoint (`references_resolve_url`)

Called once on editor load to resolve display names for entity references stored in the document. This allows names to stay up-to-date even if the referenced entity was renamed.

**Request:** `POST /api/entity_references/resolve`

```json
{
  "refs": [
    { "entityType": "task", "entityId": "42" },
    { "entityType": "project", "entityId": "7" }
  ]
}
```

**Response:**

```json
[
  { "entityType": "task", "entityId": "42", "entityName": "Fix login bug", "url": "/tasks/42" },
  { "entityType": "project", "entityId": "7", "entityName": "Q4 Release", "url": "/projects/7" }
]
```

When a `url` is returned, the entity reference chip becomes a clickable link.

**Example Rails controller:**

```ruby
def resolve
  refs = params[:refs] || []
  resolved = refs.filter_map do |ref|
    record = find_entity(ref[:entityType], ref[:entityId])
    next unless record

    {
      entityType: ref[:entityType],
      entityId: ref[:entityId],
      entityName: record.name,
      url: polymorphic_path(record)
    }
  end

  render json: resolved
end

private

def find_entity(type, id)
  case type
  when 'task' then Task.find_by(id: id)
  when 'project' then Project.find_by(id: id)
  when 'document' then Document.find_by(id: id)
  end
end
```

### Custom Entity Type Configuration

Override the default icons, labels, and colors per entity type, or declare your own. A key you
leave out keeps its default, so `task` below keeps its icon and its translated label:

```erb
<%= render Bali::BlockEditor::Component.new(
  references_url: '/api/entity_references',
  references_resolve_url: '/api/entity_references/resolve',
  references_config: {
    task:    { color: 'error' },
    invoice: { icon: '$', label: t('invoices.reference_label'), color: 'warning' }
  }
) %>
```

**Config options per type:**

| Key | Type | Description |
|-----|------|-------------|
| `icon` | `String` | Unicode character or emoji displayed in the chip |
| `label` | `String` | Type label on the chip, and the group it falls under in the suggestion menu |
| `color` | `String` | DaisyUI semantic color name (`info`, `accent`, `success`, `warning`, `error`, `secondary`, `primary`, `neutral`) or a CSS color value (`#ff0000`, `rgb(...)`, `var(--my-color)`). The chip's tint is that colour at 15% (25% under the pointer when the chip links somewhere); its name, type label and icon are the colour mixed 40% into `base-content`, like `text-soft-*`, so they follow light and dark |

**Default configuration:**

| Type | Icon | Label | Color |
|------|------|-------|-------|
| `task` | &#x2610; | `bali_view.block_editor.entity_types.task` (Task / Tarea) | `info` |
| `project` | &#x25C8; | `bali_view.block_editor.entity_types.project` (Project / Proyecto) | `accent` |
| `document` | &#x25E7; | `bali_view.block_editor.entity_types.document` (Document / Documento) | `success` |
| `default` | # | (none) | `secondary` |

### Entity Reference Data in Content

Entity references are stored in BlockNote JSON as inline content:

```json
{
  "type": "entityReference",
  "props": {
    "entityType": "task",
    "entityId": "42",
    "entityName": "Fix login bug",
    "url": "/tasks/42"
  }
}
```

---

## Comments

Inline commenting allows users to select text and attach comment threads, similar to Google Docs. Comments use BlockNote's built-in comments extension (free, MPL 2.0 license -- no XL package required).

### Basic Setup

Comments are configured through a single `comments:` **Hash**:

```erb
<%= render Bali::BlockEditor::Component.new(
  comments: {
    user: { id: current_user.id, username: current_user.name, avatar_url: current_user.avatar_url }
  }
) %>
```

| Key | Type | Description |
|-----|------|-------------|
| `user` | `Hash` | Current user authoring comments: `{ id:, username:, avatar_url: }`. `id` and `username` are required, `avatar_url` optional |
| `users` | `Array` | Static user list for resolution: `[{ id:, username:, avatar_url: }, ...]` |
| `users_url` | `String` | Remote endpoint for user resolution |
| `url` | `String` or `:auto` | REST API base URL for persistent thread storage (in-memory when omitted). `:auto` points at the engine's own endpoints and requires `commentable:` |
| `commentable` | Active Record | The host record the threads belong to. Only read when `url: :auto` |
| `sidebar` | `:interactive` / `:read_only` | Whether the threads panel carries its own reply box, reaction button and per-comment actions. Default `:interactive` |

> **Comments are on only when `comments:` is a non-empty Hash.** `comments: true` and `comments: {}` both leave them off, silently -- a truthy non-Hash is not a configuration. There is no separate `comments_user:` / `comments_url:` / `comments_users:` / `comments_users_url:` argument: passing those at the top level does not configure anything, they fall through to `**options` and end up as HTML attributes on the wrapper `div`.

### User Resolution

When displaying comments, the editor needs to resolve user IDs into display names and avatars. Two approaches are available:

#### Static User List

Pass a list of users directly. Best for small teams or preview contexts.

```erb
<%= render Bali::BlockEditor::Component.new(
  comments: {
    user: { id: '1', username: 'Alice', avatar_url: '' },
    users: [
      { id: '1', username: 'Alice', avatar_url: '/avatars/alice.jpg' },
      { id: '2', username: 'Bob', avatar_url: '/avatars/bob.jpg' },
      { id: '3', username: 'Carlos', avatar_url: '/avatars/carlos.jpg' }
    ]
  }
) %>
```

#### Remote User Resolution

For larger user bases, point to an endpoint that resolves user IDs:

```erb
<%= render Bali::BlockEditor::Component.new(
  comments: {
    user: { id: current_user.id, username: current_user.name, avatar_url: current_user.avatar_url },
    users_url: '/api/users/resolve'
  }
) %>
```

**Your endpoint must:**
1. Accept `GET` with `?ids[]=1&ids[]=2` query parameters
2. Return JSON: `[{ "id": "1", "username": "Alice", "avatarUrl": "/avatars/alice.jpg" }, ...]`

**Example Rails controller:**

```ruby
class Api::UsersController < ApplicationController
  def resolve
    users = User.where(id: params[:ids])
    render json: users.map { |u|
      { id: u.id.to_s, username: u.name, avatarUrl: url_for(u.avatar) }
    }
  end
end
```

### How Comments Work

1. **Creating a comment**: Select text in the editor and click the comment button in the formatting toolbar. A floating composer appears to write the initial comment.
2. **Viewing threads**: Click on highlighted (commented) text to see the thread in a floating popover. The threads sidebar on the right shows all comment threads.
3. **Replying**: Click a thread to expand it and add replies -- from the floating popover at the anchor, or from the card in the threads sidebar.
4. **Resolving**: Mark threads as resolved when the discussion is complete. Resolved threads are dimmed in the sidebar.
5. **Reactions**: Add emoji reactions to individual comments.

#### A read-only threads panel

`sidebar: :read_only` turns the panel into a list you read: threads still render,
resolved state still shows, and the reply box, the reaction button and the
per-comment action menu are hidden there. Writing then happens at the anchor, in
the floating popover.

```erb
<%= render Bali::DocumentEditor::Component.new(
  title: @document.title,
  initial_content: @document.content,
  document_url: document_path(@document),
  config: { comments: { url: :auto, commentable: @document, user: current_user_hash,
                        sidebar: :read_only } }
) %>
```

The mode is carried by a `data-comments-sidebar` attribute on an **ancestor** of the
sidebar, because the sidebar element itself is React's and Rails does not render it.
Bali puts it there for you in all three arrangements: on `.block-editor-component` for
the inline panel, on `.document-editor-panel` for DocumentEditor's, and -- through the
React wrapper -- on whatever container `comments_container_id:` names. A host that
mounts the sidebar somewhere Bali never sees can write the attribute itself.

Anything but `:interactive` or `:read_only` raises `ArgumentError` at the call site,
naming the value and the two modes, rather than falling back to a mode nobody asked
for.

> Until v3.1 this was the only behaviour, and it was not a choice -- three CSS rules
> hid all three controls in every sidebar while the paragraph above promised replies
> and reactions from the panel. The case that made it a defect rather than a
> preference: a thread whose anchor had been deleted ("Contenido original eliminado")
> has no popover to open, so with the panel inert there was no way to answer it at
> all (#1111).
>
> In v3.1 the mode reached only the editor's own root, so pairing it with
> `comments_container_id:` -- a public, documented option that portals the sidebar out
> of that root -- rendered a fully interactive panel with no error and no warning
> (#1113). DocumentEditor was the one portaling caller that worked, and only because it
> renders its own flagged panel around the container.

### Storage

#### In-Memory (Default)

When `comments[:url]` is not provided, comments are stored **in-memory** -- they exist only for the duration of the editor session and are lost on page reload. This is suitable for previews, demos, and single-session review workflows.

#### The engine's own storage (`url: :auto`)

Since v3.1 the engine ships the storage itself -- three tables, three controllers and the
nine endpoints below. Point the editor at them with `:auto` plus the record the threads
belong to:

```erb
<%= render Bali::BlockEditor::Component.new(
  comments: {
    url: :auto,
    commentable: @document,
    user: { id: current_user.id.to_s, username: current_user.name },
    users_url: users_path
  }
) %>
```

It resolves to `bali.block_editor_threads_path(commentable_type:, commentable_id:)` for that
record; `RESTThreadStore` keeps the query string on all nine sub-requests, so the scope
travels for free. Passing `:auto` without a `commentable:` raises -- there is no unscoped
thread list.

Installing the migration and configuring who may comment on what
(`Bali.block_editor_commentables`, `Bali.block_editor_comments_user`,
`Bali.block_editor_comments_authorize`) is covered in
[docs/guides/engines.md](../guides/engines.md), together with the permission matrix and the
migration path for apps that already had their own tables.

#### REST Persistence (your own endpoints)

Pass `comments[:url]` to persist comments to a database via REST API:

```erb
<%= render Bali::BlockEditor::Component.new(
  comments: {
    url: '/api/comments',
    user: { id: current_user.id, username: current_user.name, avatar_url: current_user.avatar_url }
  }
) %>
```

The `RESTThreadStore` will:
- Load existing threads on mount
- Poll for updates every 5 seconds
- Persist all CRUD operations (create/update/delete threads, comments, and reactions)
- Include CSRF tokens for Rails compatibility

#### REST API Contract

Your server must implement these endpoints (all relative to `comments[:url]`):

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | List all threads with nested comments and reactions |
| `POST` | `/` | Create thread with `initial_comment` |
| `PATCH` | `/:threadId` | Update thread (resolve/unresolve) |
| `DELETE` | `/:threadId` | Delete thread |
| `POST` | `/:threadId/comments` | Add comment to thread |
| `PATCH` | `/:threadId/comments/:id` | Update comment body |
| `DELETE` | `/:threadId/comments/:id` | Soft-delete comment |
| `POST` | `/:threadId/comments/:id/reactions` | Add emoji reaction |
| `DELETE` | `/:threadId/comments/:id/reactions` | Remove emoji reaction (emoji in body) |

**Response format** (thread with nested comments):

```json
{
  "id": 1,
  "resolved": false,
  "resolved_by": null,
  "metadata": {},
  "created_at": "2026-01-15T10:30:00Z",
  "updated_at": "2026-01-15T10:30:00Z",
  "comments": [
    {
      "id": 1,
      "user_id": "1",
      "body": { "type": "doc", "content": [...] },
      "metadata": {},
      "created_at": "2026-01-15T10:30:00Z",
      "updated_at": "2026-01-15T10:30:00Z",
      "reactions": [
        { "emoji": "👍", "created_at": "2026-01-15T10:31:00Z", "user_ids": ["1", "2"] }
      ]
    }
  ]
}
```

Both `snake_case` and `camelCase` response keys are accepted.

### Comments Data

Comment thread positions are stored as marks in the ProseMirror document. The thread content (comments, replies, reactions) is managed by the ThreadStore independently of the document content.

---

## PDF and DOCX Export

> **Licensing:** PDF and DOCX export use XL packages (`@blocknote/xl-pdf-exporter`, `@blocknote/xl-docx-exporter`), which are **not** peer dependencies -- you install them yourself. Free for open-source projects under GPL-3.0; closed-source applications require a [BlockNote Business subscription](https://www.blocknotejs.org/pricing). See [BlockNote XL packages](#blocknote-xl-packages-paid-opt-in).

Add export buttons below the editor:

```erb
<%= render Bali::BlockEditor::Component.new(
  export: true,
  export_filename: 'my-document'
) %>
```

**Export options:**

```ruby
export: true           # Both PDF and DOCX buttons
export: [:pdf]         # PDF only
export: [:docx]        # DOCX only
export: [:pdf, :docx]  # Both (same as true)
export: false          # No export buttons (default)
```

Exports include support for:
- All standard block types (headings, lists, tables, code blocks, etc.)
- @mentions (rendered as `@Name`)
- #entity references (rendered as `#Name`)
- Images with relative URL resolution (Active Storage paths work correctly)

### npm Dependencies for Export

```bash
# PDF export
yarn add @blocknote/xl-pdf-exporter@^0.53.0 @react-pdf/renderer@^4

# DOCX export
yarn add @blocknote/xl-docx-exporter@^0.53.0 docx@^9
```

They are imported dynamically, inside a `try`, when the user clicks an export button -- not at page load, and never when `export: false` (the default). If they are not installed at all, the build still succeeds and clicking export logs `BlockEditor: PDF export failed` to the console.

---

## AI Assistance

> **Licensing:** AI features use the XL package `@blocknote/xl-ai`, which is **not** a peer dependency -- you install it yourself. Free for open-source projects under GPL-3.0; closed-source applications require a [BlockNote Business subscription](https://www.blocknotejs.org/pricing). See [BlockNote XL packages](#blocknote-xl-packages-paid-opt-in).

AI features add an AI button to the formatting toolbar and an `/ai` slash command. Requires a chat endpoint compatible with the AI SDK.

```erb
<%= render Bali::BlockEditor::Component.new(
  ai_url: 'http://localhost:3456/api/ai/chat'
) %>
```

### npm Dependencies for AI

```bash
yarn add @blocknote/xl-ai@^0.53.0 ai@^6
```

They are imported dynamically, inside a `try`, only when `ai_url` is configured, so they land in a chunk that editors without AI never fetch. If they are not installed at all, the build still succeeds and setting `ai_url` logs `BlockEditor: Failed to load AI modules` to the console while the editor renders without AI.

### AI Chat Endpoint

The endpoint must implement the [AI SDK](https://sdk.vercel.ai/) streaming chat protocol.

**Example Node.js server:**

```javascript
// server/ai-chat.mjs
import { createServer } from 'http'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic()

createServer(async (req, res) => {
  if (req.method !== 'POST') { res.writeHead(405).end(); return }

  const body = await new Promise(resolve => {
    let data = ''
    req.on('data', chunk => { data += chunk })
    req.on('end', () => resolve(JSON.parse(data)))
  })

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Access-Control-Allow-Origin': '*'
  })

  const stream = anthropic.messages.stream({
    model: 'claude-sonnet-4-5-20250929',
    max_tokens: 1024,
    messages: body.messages
  })

  for await (const event of stream) {
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  }

  res.end()
}).listen(3456)
```

### AI Capabilities

When enabled, users can:
- Type `/ai` in the slash menu to open the AI prompt
- Select text and click the AI button in the formatting toolbar
- Ask the AI to generate, rewrite, summarize, or translate content

---

## Full-Featured Example

An editor with all capabilities enabled:

```erb
<%= render Bali::BlockEditor::Component.new(
  # Content
  initial_content: @document.content,
  input_name: 'document[content]',
  format: :json,
  placeholder: 'Start writing...',

  # File uploads (auto-resolved from engine routes)
  upload_url: :auto,

  # Mentions
  mentions_url: '/api/users/search',

  # Entity references
  references_url: '/api/entity_references',
  references_resolve_url: '/api/entity_references/resolve',

  # Multi-column layouts (XL package)
  multi_column: true,

  # Comments
  comments: {
    user: { id: current_user.id, username: current_user.name, avatar_url: current_user.avatar_url },
    users_url: '/api/users/resolve'
  },

  # Export
  export: true,
  export_filename: 'project-update',

  # AI (optional)
  ai_url: ENV['BLOCK_EDITOR_AI_URL']
) %>
```

---

## Theming

The editor follows the page's daisyUI theme; there is nothing to pass. `index.css` maps BlockNote's colour variables to the theme's tokens, on the editor and on the menus that float over it, and the editor tells BlockNote and [Mantine](https://mantine.dev/) whether the theme is light or dark from the `color-scheme` it declares. It also follows a `data-theme` switched in place on `<html>`, as the UserMenu's dark-mode switch does.

The stylesheets (`@blocknote/core/fonts/inter.css`, `@blocknote/mantine/style.css` and this component's `index.css`) are imported from `BlockNoteEditorWrapper.jsx`, so esbuild folds them into the CSS file it emits next to your JS bundle at build time. There is no runtime CSS loading and no Vite in this project -- if the bundle's stylesheet is not linked in the layout, the editor renders unstyled (see [Step 2](#step-2----esbuild-flags)).

---

## Architecture

The BlockEditor uses a **custom Stimulus controller** that manages a React component lifecycle:

1. **Turbo opt-out** -- `connect()` appends `<meta name="turbo-cache-control" content="no-cache">` if the page does not already have one. React's internal state (fiber tree, `__reactContainer$` expandos) does not survive Turbo's cache → preview → replace cycle, so the page is excluded from the Turbo cache rather than restored from it. The meta tag is removed again on `disconnect()`.
2. **Mount** -- `connect()` dynamically imports React, ReactDOM and `BlockNoteEditorWrapper`, then creates a React root.
3. **Submit flush** -- the wrapper hands the controller a `flush` callback, bound to the surrounding form's `submit` event (see [Content sync](#content-sync-and-form-submit)).
4. **Disconnect** -- destroys the tiptap/ProseMirror editor *before* unmounting the React root (ProseMirror plugins remove DOM nodes while destroying; if Turbo has already detached the tree, `removeChild` throws), then unmounts.

### Content sync and form submit

When `input_name` is set, the editor keeps a hidden input in sync with its content. Two writers:

- **Debounced** -- 500 ms after the last change (`SYNC_DELAY` in `useContentSync.js`).
- **On submit** -- the controller listens for `submit` on `this.element.closest('form')` (capture phase) and writes immediately, cancelling the pending debounce.

The second one is not an optimisation. With only the debounce, a form submitted inside the 500 ms window posted the **previous** content: the user's last edits vanished with no error and no validation failure. Drawers that submit over `fetch` hit this constantly. Serialisation is synchronous (BlockNote >= 0.51), so the value is in place before the browser reads the form. Measured on 0.52.1: the hidden input is still empty 3 ms after an edit, and holds the new content the moment a `submit` event is dispatched -- both well inside the 500 ms debounce window.

The `submit` event is what triggers the flush, so a form sent through the legacy `form.submit()` DOM call -- which fires no `submit` event -- still races the debounce. Use `form.requestSubmit()`, or let Turbo/Rails submit the form normally.

Each write raises a bubbling `input` on the hidden input, and **only when the value changed**. A submit with nothing new to write raises none, so a form that saves itself on `input` (`requestSubmit()` after a pause) does not turn every save into the next one. The first write can still raise one on an untouched editor: the editor serialises the document its own way, which need not be byte for byte what the server rendered.

#### Sending the form yourself: `flush()`

A host that sends the form over `fetch`, with no `submit` event, calls the controller's `flush()` before reading the form:

```js
const element = this.element.querySelector('[data-controller~="block-editor"]')
this.application.getControllerForElementAndIdentifier(element, 'block-editor')?.flush()
const body = new FormData(this.element)
```

`flush()` is the same write a submit triggers, and it is public API:

- **Synchronous.** The hidden input holds the editor's content when it returns; read it on the next line.
- It cancels the pending debounced write, so no `input` from it lands later, in the middle of your request.
- It raises `input`, before returning, only when the value changed.
- Before the editor has mounted it does nothing, and the input still carries the content the server rendered.

`Bali::DocumentEditor` saves this way.

### Turbo refreshes by morph

A page refresh by morph (`turbo_refreshes_with method: :morph`, a `broadcast_refresh_to`) or a stream with `method: :morph` leaves the editor as it is, with whatever has not been sent yet. The table of contents and the threads panel stay with it when they are inline, or portaled into containers the server draws under the same `id` every time.

The editor mounts again from what the server drew only when the server drew a **different document** and the editor has **nothing of its own to lose**:

- *A different document* compares only what defines it: `initial_content:`, `html_content:`, `markdown_content:`, `format:`, `editable:`, `input_name:`, and the ids of the containers the table of contents and the threads panel are portaled into. Every other value -- `upload_url:` (a signed GlobalID in it differs on every render), mentions, comment threads, translations, `size:`, plain HTML attributes -- is ignored while the editor is kept, and takes effect the next time it mounts.
- *Nothing of its own to lose* means the focus is not in the editor or its panels, and every edit made in it has come back from the server: a refresh drew the hidden input with the value the editor holds -- the echo of the host's own save. The two are compared as content, not as strings: JSON is parsed, whatever its key order and escapes (Rails' `to_json` writes `&` as `\u0026`, a `jsonb` column reorders keys), and text is read with CRLF line breaks as LF. A server that stores something else -- sanitised HTML, reformatted Markdown, a document with fields added or dropped -- never draws that echo, and neither can an editor without a hidden input (no `input_name:`): once edited, such an editor keeps its content until the page is visited again or the server closes it. Changes in a read-only editor -- a reader's comment marks the document -- are not edits.

What applies when the editor lets go is the server's latest draw, not the one it kept out: the first refresh after the focus leaves and the edits have come back mounts whatever the server draws then. Leaving the editor applies nothing by itself. In a host that saves as the person types, a change someone else made in the meantime does not come back at all: this person's next save, made from what is on their screen, overwrites it on the server before its echo returns. The editor does not merge.

Closing the document is the exception: when the server draws an editable editor `editable: false`, it mounts again at once with the server's content, focus and unsent words included -- what was not sent cannot be sent any more. An editor that was already read-only follows the general rule, so a reply being written in one of its threads is kept.

A host that wants the server's version even while the person is typing renders the editor with an `id` that changes with that version, from the first render on: the morph then replaces the editor instead of updating it. An editor drawn without an `id` is matched to the new one whatever its `id`.

Do not mark the editor `data-turbo-permanent`: Turbo never removes a permanent element, so an editor drawn again under a new `id` stays on the page next to the new one.

An editor moved in the DOM -- Stimulus disconnects and connects its controller again -- mounts again with what was typed since the server drew it, and writes it to the hidden input if the move cancelled that write; moved again before that mount finishes, it carries the same words forward. One nobody typed in mounts again from what the server drew.

`Bali::DocumentEditor` names its panel containers after its `id:`, or else after `document_url:`, so they keep their ids from one render to the next and a refresh by morph keeps the editor and what its table of contents and threads panel hold. An open panel still closes on that refresh. Two editors of the same document on one page need an `id:` each.

### Version compatibility

The peer range is `@blocknote/* >=0.53.0 <0.54.0`. **The floor is the version this component was actually exercised on, not the oldest one that might work**, and the ceiling is the next release nobody has run it on — in `0.x` every minor may break, so 0.54 is a new major. `test/dummy` pins 0.53.0 and the editor is verified against it by hand -- typing, formatting, lists, tables, file upload, undo and the submit flush -- before the bound is allowed to move. A range wider than what anyone has run is a promise the library cannot keep, which is exactly the state this bound was in before: it claimed `>= 0.51.0` while the dummy app ran 0.46.2, so no version in the declared range was under test.

The lower bound is not cosmetic:

- **0.53** is the first release carrying [TypeCellOS/BlockNote#2912](https://github.com/TypeCellOS/BlockNote/pull/2912): on `<= 0.52.1`, a browser extension that rewrites the editor's DOM (Dark Reader, Grammarly, page translators) sends the side menus into a re-render loop -- `Maximum update depth exceeded` in the console, a frozen tab in the worst case (#908). The wrapper cannot fix that from outside; the floor moving past it is the fix.

- **0.51** made the parsers and serialisers **synchronous**. They returned promises before. Code that did `tryParseHTMLToBlocks(...).then(...)` throws on 0.51+ because `.then` is not a function on a plain array; this component no longer chains them. The same applies to `tryParseMarkdownToBlocks`, `blocksToMarkdownLossy` and `blocksToHTMLLossy` -- BlockNote's own documentation still describes some of these as async, and is wrong for current versions. The submit flush depends on this directly: it has to write the hidden input *during* the `submit` event, and it cannot await anything there.
- **0.47** has two table-corruption bugs, fixed in **0.52**: a `|` typed inside a table cell drops a column, and a table without a header row promotes its first data row to the header. On 0.52.1 a cell containing `A|B` survives a Markdown round-trip -- `blocksToMarkdownLossy` emits `A\|B` and the table keeps its three columns.

**Applications still on an older BlockNote.** Nothing in the component reaches for a 0.53-only API, so an app on 0.52.x will most likely keep working -- but it carries the render-loop bug the floor exists to exclude, and sits outside the declared range and outside what is tested. Yarn 1 says nothing about it (it never checks the version of an optional peer), Yarn 4 (measured on 4.18.1) warns with `YN0060`, and npm (measured on 12.0.2) refuses the install with `ERESOLVE`. Apps below 0.51 are a genuine break, not a warning: the synchronous-serialiser assumption behind the submit flush does not hold there. Upgrade the app before adopting v3, and upgrade all `@blocknote/*` packages together.

### File Structure

```
app/components/bali/block_editor/
  component.rb                  # Ruby ViewComponent class
  component.html.erb            # ERB template (incl. the disabled-in-development notice)
  index.js                      # Stimulus controller + export logic + submit flush
  BlockNoteEditorWrapper.jsx    # React component (main editor)
  inlineContent.jsx             # Mention and EntityReference definitions
  useFileUpload.js              # File upload hook
  useContentSync.js             # Hidden input sync hook (debounced 500ms + flush)
  useMentions.js                # @mentions suggestion hook
  useEntityReferences.jsx       # #entity references suggestion + resolution hook
  useComments.js                # Comments extension setup hook
  TableOfContents.jsx           # Table of contents sidebar
  InMemoryThreadStore.js        # In-memory ThreadStore for comments (no persistence)
  RESTThreadStore.js            # REST-backed ThreadStore for persistent comments
  constants.js                  # Supported languages, max upload size
  index.css                     # DaisyUI overrides for BlockNote/Mantine
  preview.rb                    # Lookbook previews
```

The FormBuilder helpers live outside this directory, in `lib/bali/form_builder/rich_text_fields.rb`.

---

## Lookbook Previews

| Preview | URL | Description |
|---------|-----|-------------|
| Default | `/lookbook/inspect/bali/block_editor/default` | Basic editable editor |
| Readonly | `/lookbook/inspect/bali/block_editor/readonly` | Non-editable display |
| With Initial Content | `/lookbook/inspect/bali/block_editor/with_initial_content` | Pre-loaded content |
| With Form Input | `/lookbook/inspect/bali/block_editor/with_form_input` | Form integration |
| Mentions (Static) | `/lookbook/inspect/bali/block_editor/with_mentions` | Static user list |
| Mentions (Remote) | `/lookbook/inspect/bali/block_editor/with_remote_mentions` | Server search |
| Entity References | `/lookbook/inspect/bali/block_editor/with_entity_references` | #references |
| Table of Contents | `/lookbook/inspect/bali/block_editor/with_table_of_contents` | Headings sidebar |
| Full Featured | `/lookbook/inspect/bali/block_editor/full_featured` | All features enabled |
| With Comments (In-Memory) | `/lookbook/inspect/bali/block_editor/with_comments` | Inline comments (session-only) |
| With Comments (Persistent) | `/lookbook/inspect/bali/block_editor/with_persistent_comments` | Inline comments with REST persistence |
| With AI | `/lookbook/inspect/bali/block_editor/with_ai` | AI assistance |

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| The page renders but there is no editor at all, and no error | `block_editor_enabled` is `false`, so the component renders an empty string. `assert_response :success` still passes | Set `config.block_editor_enabled = true`. In `development` you get a red dashed notice instead of silence; a `Rails.logger.warn` is emitted in every environment |
| The editor renders but looks unstyled / broken | The CSS esbuild emitted next to the JS bundle is not linked | Add `stylesheet_link_tag "application"` alongside `javascript_include_tag "application"` -- see [Step 2](#step-2----esbuild-flags) |
| Build fails with `No loader is configured for ".woff2" files` | Missing font loaders | Add the four `file` loaders -- see [Step 2](#step-2----esbuild-flags) |
| The log says `Unable to resolve '/assets/inter-…woff2' for missing asset 'assets/inter-…woff2'`, and the fonts 404 | `publicPath: '/assets'` makes esbuild write the font URLs with Propshaft's mount in them, which Propshaft cannot resolve | Remove `publicPath` -- see [Step 2](#step-2----esbuild-flags) |
| A `*/style.css` subpath fails to resolve at build time | The `style` export condition is not enabled | Add `conditions: ['style']` |
| Console: `Failed to load editor. Ensure @blocknote/react, @blocknote/mantine, react, and react-dom are installed.` | A core package is missing | Run the [Step 1](#step-1----npm-packages) install, including the three `@mantine/*` |
| Console: `` syntax highlighting is on but `shiki` could not be loaded `` | `shiki` not installed while `syntax_highlighting` is `true` | `yarn add shiki@^3`, or pass `syntax_highlighting: false` |
| Console: `Failed to load AI modules` / `PDF export failed` | The XL packages for that feature are not installed | Install them deliberately -- read [BlockNote XL packages](#blocknote-xl-packages-paid-opt-in) first |
| Content saved is one edit behind | The form was submitted through `form.submit()`, which fires no `submit` event, so the flush never ran | Use `form.requestSubmit()` or a normal Turbo/Rails submit |
| Content saved is one edit behind, from a form sent over `fetch` | No `submit` event, so nothing flushed the debounce | Call the controller's `flush()` first -- see [Sending the form yourself](#sending-the-form-yourself-flush) |
| Comments never appear | `comments:` was given something other than a non-empty Hash | See [Comments](#comments) |
| `TypeError: ....then is not a function` while parsing content | BlockNote older than 0.51 (or third-party code chaining `.then` onto a now-synchronous parser) | Upgrade to `>= 0.53.0`, the declared and tested range |
| A menu never opens, or content silently fails to serialise, with no error | `@blocknote/*` packages installed at different versions | Pin them all to the same version -- see [Step 1](#step-1----npm-packages) |
| Console: `Maximum update depth exceeded` while typing, or when closing a drawer/modal that holds the editor -- yet the content saves correctly | A browser extension that rewrites the editor's DOM (Dark Reader, Grammarly, page translators) feeds attribute mutations into ProseMirror's DOM observer, and in BlockNote <= 0.52.1 the node views do not ignore non-content mutations, so the side menus re-render in a loop until React cuts it off ([TypeCellOS/BlockNote#2818](https://github.com/TypeCellOS/BlockNote/issues/2818); fixed by [#2912](https://github.com/TypeCellOS/BlockNote/pull/2912), first released in 0.53.0) | No data is lost -- the hidden input is written outside React. Seeing this means the app is on `<= 0.52.1`: upgrade every `@blocknote/*` package to `>= 0.53.0` (same version, as always -- the declared floor since v3.1) |

---

## Accessibility

- Keyboard accessible -- all block operations available via keyboard shortcuts
- Slash menu navigable with arrow keys and Enter (`preset: :full`)
- Suggestion menus (mentions, references) support keyboard navigation
- Focus management handled by BlockNote core
- Semantic HTML output for screen readers

## See Also

- [BlockNote Documentation](https://www.blocknotejs.org/docs)
- [BlockNote Pricing & XL Licensing](https://www.blocknotejs.org/pricing)
- [BlockNote XL Commercial License Terms](https://www.blocknotejs.org/legal/blocknote-xl-commercial-license)
- [DaisyUI Components](https://daisyui.com/components/)
- [Lookbook Preview](/lookbook/inspect/bali/block_editor)
