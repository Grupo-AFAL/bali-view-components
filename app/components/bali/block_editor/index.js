import { ReactIslandController } from '../../../frontend/bali/react-island'
import { EXPORT_COLORS } from './constants'

// BlockNote appends an EMPTY <style> per editor to the head (its rules go in
// through insertRule) and takes it out with `head.removeChild`. Turbo's head
// merge drops all but the first of identical head elements, so every other
// editor's teardown threw NotFoundError half way through `destroyPluginViews`
// (#1212). Naming each style after its editor keeps them distinct; it has to
// happen on insertion, because Turbo reads the head before `turbo:before-render`.
// Delete once BlockNote's Placeholder removes its style with `style.remove()`.
const PLACEHOLDER_SELECTOR = /^\.(placeholder-selector-[\w-]+)/

const namePlaceholderStyle = (node) => {
  if (node.localName !== 'style' || node.dataset.baliPlaceholderStyle) return

  try {
    const owner = node.sheet?.cssRules[0]?.selectorText?.match(PLACEHOLDER_SELECTOR)
    if (owner) node.dataset.baliPlaceholderStyle = owner[1]
  } catch { /* a sheet the page cannot read is not one of these */ }
}

// Observing a node this observer already watches replaces its options rather
// than adding a second registration, so every editor can call `observe`.
const placeholderStyles = new MutationObserver((mutations) => {
  for (const { addedNodes } of mutations) addedNodes.forEach(namePlaceholderStyle)
})

// What a draw says about the document: its content, how it is stored, whether it can be edited,
// the input it is sent in, and the containers its panels are portaled into, which only a remount
// moves them to. Nothing else is compared, and the rest waits for the next remount: an upload URL
// with a signed id differs on every render, and comparing it remounted the editor on every refresh.
const DOCUMENT_VALUES = ['initial-content', 'html-content', 'markdown-content', 'format', 'editable',
  'table-of-contents-container-id', 'comments-container-id']

const outputOf = (element) => element.querySelector('input[data-block-editor-target="output"]')

const documentOf = (element) => [
  ...DOCUMENT_VALUES.map(name => element.getAttribute(`data-block-editor-${name}-value`)),
  outputOf(element)?.getAttribute('name')
].join('\n')

// The server does not draw back the editor's own string: ActiveSupport's `to_json` escapes
// `< > &` as `\u003c \u003e \u0026`, a `jsonb` column reorders keys, and a form sends line
// breaks as CRLF. So JSON is compared parsed, key order aside, and text with LF breaks.
const canonical = (value) => {
  const text = (value ?? '').replace(/\r\n/g, '\n')
  try { return JSON.parse(text) } catch { return text }
}

const sameValue = (a, b) => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false

  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => sameValue(a[key], b[key]))
}

// The block editor is the island the react-island base was extracted FROM
// (#703), so it is also the proof the base carries its weight: everything this
// controller used to spell out — the guard against a stale connect, createRoot over an
// own mount point, `turbo-cache-control`, unmount on disconnect, the error
// fallback — now comes from the base, and what is left below is only what makes
// this island the block editor.
export class BlockEditorController extends ReactIslandController {
  static targets = ['editor', 'output']

  static values = {
    initialContent: { type: String, default: '' },
    htmlContent: { type: String, default: '' },
    markdownContent: { type: String, default: '' },
    format: { type: String, default: 'json' },
    preset: { type: String, default: 'full' },
    locale: { type: String, default: 'en' },
    syntaxHighlighting: { type: Boolean, default: true },
    placeholder: { type: String, default: '' },
    editable: { type: Boolean, default: true },
    uploadUrl: String,
    exportFilename: { type: String, default: 'document' },
    aiUrl: { type: String, default: '' },
    mentionsUrl: { type: String, default: '' },
    mentions: { type: Array, default: [] },
    referencesUrl: { type: String, default: '' },
    referencesResolveUrl: { type: String, default: '' },
    referencesConfig: { type: Object, default: {} },
    multiColumn: { type: Boolean, default: false },
    exportPdf: { type: Boolean, default: false },
    exportDocx: { type: Boolean, default: false },
    tableOfContents: { type: Boolean, default: false },
    tableOfContentsContainerId: { type: String, default: '' },
    comments: { type: Boolean, default: false },
    commentsContainerId: { type: String, default: '' },
    // "interactive" or "read-only". Only the portaled sidebar needs it in JS: the
    // inline one sits under the root, which Rails already flags. See
    // `Config#comments_sidebar`.
    commentsSidebar: { type: String, default: 'interactive' },
    commentsUrl: { type: String, default: '' },
    commentsUser: { type: Object, default: {} },
    commentsUsers: { type: Array, default: [] },
    commentsUsersUrl: { type: String, default: '' },
    commentsThreads: { type: Array, default: [] },
    // 0 turns polling off; -1 means "unset", so RESTThreadStore's own 5000 ms
    // default stays the single place that number is written down.
    commentsPollInterval: { type: Number, default: -1 },
    // Every string the React bundle puts on screen, served by Rails. It is only
    // empty when a host wires this controller up by hand instead of rendering
    // the component; the modules that read it fall back to English there.
    translations: { type: Object, default: {} }
  }

  connect () {
    this._drawn = documentOf(this.element)
    const unsent = this._unsent?.drawn === this._drawn ? this._unsent : null
    this._unsent = null
    this._mountFrom = unsent?.content
    this._edited = !!unsent
    this._redrawing = false
    // Read once: `_keepThroughMorph` compares them with every element a refresh morphs.
    this._editor = this.hasEditorTarget ? this.editorTarget : null
    this._output = this.hasOutputTarget ? this.outputTarget : null
    this._portals = new Set(this._portalIds())
    // On `document`: the portaled table of contents and threads panel are outside the element.
    document.addEventListener('turbo:before-morph-element', this._keepThroughMorph)
    this.element.addEventListener('turbo:morph-element', this._remountAfterMorph)
    return super.connect()
  }

  disconnect () {
    document.removeEventListener('turbo:before-morph-element', this._keepThroughMorph)
    this.element.removeEventListener('turbo:morph-element', this._remountAfterMorph)
    super.disconnect()
  }

  // The server draws the editor target, the portal containers and the hidden input empty or as
  // they were stored, and idiomorph would write that over what React and the person put there,
  // with the controller still connected (#1649). The editor is kept as it is unless the server
  // drew a different document and the editor has nothing of its own to lose: no focus in it, and
  // no edit the server has not drawn back yet. Then the morph goes through and
  // `_remountAfterMorph` mounts what the server drew.
  //
  // A draw the editor keeps out is not taken as seen, so it applies at the first refresh after
  // the editor lets go. A host that saves as the person types is refreshed by its own saves,
  // each one drawing words already behind what is on the screen.
  _keepThroughMorph = (event) => {
    const { target, detail: { newElement } } = event
    if (!newElement) return

    if (target === this.element) {
      this._redrawing = this._redraws(newElement)
      if (!this._redrawing) event.preventDefault()
    } else if (this._reactOwns(target) || (target === this._output && !this._redrawing)) {
      event.preventDefault()
    }
  }

  // The echo is looked for before the draw is compared with the mounted one: an edit undone
  // back to what the server already drew comes back as the same draw.
  _redraws (newElement) {
    if (this._edited && this._holds(newElement)) this._edited = false
    if (documentOf(newElement) === this._drawn) return false
    // The server closed the document: what was not sent cannot be sent any more.
    if (this._closes(newElement)) return true

    return !this._edited && !this._holdsFocus()
  }

  // A cancelled morph skips the attributes, so `editableValue` is still what the editor mounted with.
  _closes (newElement) {
    return this.editableValue && newElement.getAttribute('data-block-editor-editable-value') === 'false'
  }

  // Whether the server drew back what the editor holds: the echo of its own save.
  _holds (newElement) {
    if (!this.hasOutputTarget) return false

    this._flush?.()
    return sameValue(canonical(outputOf(newElement)?.getAttribute('value')), canonical(this.outputTarget.value))
  }

  // Still loading, there is nothing to remount: the connect in flight reads the values after
  // its imports, so it mounts what the morph drew.
  _remountAfterMorph = ({ target }) => {
    if (target !== this.element) return

    this._redrawing = false
    if (!this.root) return

    this.disconnect()
    this.connect()
  }

  _portalIds () {
    return [this.tableOfContentsContainerIdValue, this.commentsContainerIdValue].filter(Boolean)
  }

  _reactOwns (element) {
    return element === this._editor || this._portals.has(element.getAttribute?.('id'))
  }

  _holdsFocus () {
    const focused = document.activeElement
    return this.element.contains(focused) ||
      this._portalIds().some(id => document.getElementById(id)?.contains(focused))
  }

  // The island mounts inside the editor target, not on the controller element:
  // the element also carries the hidden input the surrounding form reads, and
  // replacing its children would take that input with it.
  mountElement () {
    return this.hasEditorTarget ? this.editorTarget : this.element
  }

  errorFallback (_error) {
    return this.translationsValue.load_failed
  }

  async loadComponent () {
    placeholderStyles.observe(document.head, { childList: true })

    const [react, reactDom, { default: Component }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('./BlockNoteEditorWrapper.jsx')
    ])

    // The optional paid modules are resolved HERE, not in componentProps(),
    // because they are async and props are not. Loading them before the base
    // creates the root also means the base's own stale-connect check covers
    // them: an editor torn down mid-import never mounts at all.
    this._optionalProps = {
      ...await this._loadMultiColumn(),
      ...await this._loadAi()
    }

    return { react, reactDom, Component }
  }

  componentProps () {
    return {
      initialContent: this._mountFrom || this.initialContentValue || undefined,
      htmlContent: (!this._mountFrom && this.htmlContentValue) || undefined,
      markdownContent: (!this._mountFrom && this.markdownContentValue) || undefined,
      editable: this.editableValue,
      placeholder: this.placeholderValue || undefined,
      format: this.formatValue,
      preset: this.presetValue,
      locale: this.localeValue,
      syntaxHighlighting: this.syntaxHighlightingValue,
      uploadUrl: this.uploadUrlValue || undefined,
      outputElement: this.hasOutputTarget ? this.outputTarget : null,
      containerElement: this.element,
      onEditorReady: (editor) => { this.blockNoteEditor = editor },
      onSyncReady: (flush) => this._bindSubmitFlush(flush),
      // A reader's comment marks the document too, and a read-only editor has no input to see
      // it echoed in: it would stop following the server for good.
      onEdit: () => { if (this.editableValue) this._edited = true },
      aiUrl: this.aiUrlValue || undefined,
      mentionsUrl: this.mentionsUrlValue || undefined,
      mentions: this.mentionsValue.length > 0 ? this.mentionsValue : undefined,
      referencesUrl: this.referencesUrlValue || undefined,
      referencesResolveUrl: this.referencesResolveUrlValue || undefined,
      referencesConfig: Object.keys(this.referencesConfigValue).length > 0 ? this.referencesConfigValue : undefined,
      tableOfContents: this.tableOfContentsValue,
      tableOfContentsContainerId: this.tableOfContentsContainerIdValue || undefined,
      comments: this.commentsValue,
      commentsContainerId: this.commentsContainerIdValue || undefined,
      commentsSidebar: this.commentsSidebarValue,
      commentsUrl: this.commentsUrlValue || undefined,
      commentsUser: Object.keys(this.commentsUserValue).length > 0 ? this.commentsUserValue : undefined,
      commentsUsers: this.commentsUsersValue.length > 0 ? this.commentsUsersValue : undefined,
      commentsUsersUrl: this.commentsUsersUrlValue || undefined,
      commentsThreads: this.commentsThreadsValue.length > 0 ? this.commentsThreadsValue : undefined,
      commentsPollInterval: this.commentsPollIntervalValue >= 0 ? this.commentsPollIntervalValue : undefined,
      translations: this.translationsValue,
      ...this._optionalProps
    }
  }

  // Dynamically load multi-column module when enabled
  async _loadMultiColumn () {
    if (!this.multiColumnValue) return {}

    try {
      const mc = await import('@blocknote/xl-multi-column')
      return {
        multiColumn: {
          withMultiColumn: mc.withMultiColumn,
          multiColumnDropCursor: mc.multiColumnDropCursor,
          getMultiColumnSlashMenuItems: mc.getMultiColumnSlashMenuItems,
          locales: mc.locales
        }
      }
    } catch (error) {
      console.error('BlockEditor: Failed to load multi-column module:', error)
      return {}
    }
  }

  // Dynamically load AI modules when ai_url is configured.
  // Each import() is awaited on its own line: esbuild only treats a dynamic
  // import as optional when it can attribute the failure to a surrounding
  // try, which it cannot do for imports nested in a Promise.all argument
  // list. Grouping them made these paid packages mandatory AT BUILD TIME
  // for every consuming app, even one that never enables AI.
  async _loadAi () {
    if (!this.aiUrlValue) return {}

    try {
      const xlAi = await import('@blocknote/xl-ai')
      await import('@blocknote/xl-ai/style.css')
      const aiLocales = await import('@blocknote/xl-ai/locales')
      const aiSdk = await import('ai')

      return {
        ai: {
          AIExtension: xlAi.AIExtension,
          AIMenuController: xlAi.AIMenuController,
          AIToolbarButton: xlAi.AIToolbarButton,
          getAISlashMenuItems: xlAi.getAISlashMenuItems,
          aiLocales,
          DefaultChatTransport: aiSdk.DefaultChatTransport
        }
      }
    } catch (error) {
      console.error('BlockEditor: Failed to load AI modules:', error)
      return {}
    }
  }

  // Write pending content to the hidden input the moment the surrounding form
  // is submitted. The content sync is debounced (500 ms), so a form sent before
  // the debounce fires would otherwise post the PREVIOUS content — the user's
  // last edits vanish with no error. Drawers that submit over fetch hit this
  // constantly. BlockNote's serializers are synchronous as of 0.51, so the
  // value is in place before the browser reads the form.
  _bindSubmitFlush (flush) {
    this._flush = flush
    // Mounted again from what the person typed: the write its unmount cancelled is still owed.
    // After this commit's effects, the one that loads ProseMirror JSON included.
    if (this._mountFrom) setTimeout(() => this._flush?.())

    const form = this.element.closest('form')
    if (!form || this._submitFlushBound) return

    this._submitFlushBound = () => { this._flush?.() }
    form.addEventListener('submit', this._submitFlushBound, { capture: true })
    this._boundForm = form
  }

  // Runs while the island's DOM is still attached, right before the base
  // unmounts the React root — which is exactly what the ProseMirror teardown
  // below needs.
  beforeUnmount () {
    // Stimulus disconnects and connects the controller again when the element moves in the DOM,
    // and reuses it. Mounted from its attributes, the editor would show the server's draw, older
    // than what was typed since. As ProseMirror JSON, which keeps the comment marks.
    // Disconnected again before that mount finished, what it was mounting is carried forward.
    const content = this.blockNoteEditor ? this._edited && this.blockNoteEditor._tiptapEditor.getJSON() : this._mountFrom
    this._unsent = content ? { drawn: this._drawn, content } : null

    if (this._boundForm && this._submitFlushBound) {
      this._boundForm.removeEventListener('submit', this._submitFlushBound, { capture: true })
      this._boundForm = null
      this._submitFlushBound = null
    }
    this._flush = null

    // Destroy the tiptap/ProseMirror editor BEFORE React unmount, while the
    // island's DOM is still attached. A failure here reaches the base, which
    // logs it: swallowing it is what hid #1212 for the main editor.
    this.blockNoteEditor?._tiptapEditor?.destroy()
    this.blockNoteEditor = null
  }

  // Public API (docs/api/block-editor.md, "Sending the form yourself"): hosts that send the
  // form over fetch call it and read the input on the next line, so it stays synchronous.
  flush () {
    this._flush?.()
  }

  async exportPdf () {
    if (!this.blockNoteEditor || !this.exportPdfValue) return

    try {
      // Awaited one per line so esbuild keeps these paid packages optional —
      // see the note in connect().
      const { PDFExporter, pdfDefaultSchemaMappings } = await import('@blocknote/xl-pdf-exporter')
      const reactPdf = await import('@react-pdf/renderer')
      const { pdf, Text, View } = reactPdf
      const { createElement } = this._react

      const mappings = {
        ...pdfDefaultSchemaMappings,
        blockMapping: {
          ...pdfDefaultSchemaMappings.blockMapping,
          // Override toggleListItem to avoid upstream SVG bug (fill="undefined" causes Infinity)
          toggleListItem: (block, transformer) => createElement(
            View,
            { style: { flexDirection: 'row', marginBottom: 2 }, key: 'toggle-' + block.id },
            createElement(View, { style: { width: 18, paddingTop: 2 } },
              createElement(Text, { style: { fontSize: 8 } }, '\u25B8')
            ),
            createElement(Text, { style: { flex: 1 } },
              ...transformer.transformInlineContent(block.content)
            )
          )
        },
        inlineContentMapping: {
          ...pdfDefaultSchemaMappings.inlineContentMapping,
          mention: (ic) => createElement(Text, { key: 'mention-' + ic.props.id }, '@' + ic.props.user),
          entityReference: (ic) => createElement(Text, { key: 'ref-' + ic.props.entityId }, '#' + ic.props.entityName)
        }
      }

      const exporter = new PDFExporter(this.blockNoteEditor.schema, mappings, {
        resolveFileUrl: this._resolveFileUrl,
        colors: EXPORT_COLORS
      })
      const pdfDocument = await exporter.toReactPDFDocument(this.blockNoteEditor.document)
      const blob = await pdf(pdfDocument).toBlob()
      this._downloadBlob(blob, `${this.exportFilenameValue}.pdf`)
    } catch (error) {
      console.error('BlockEditor: PDF export failed:', error)
    }
  }

  async exportDocx () {
    if (!this.blockNoteEditor || !this.exportDocxValue) return

    try {
      // Awaited one per line so esbuild keeps these paid packages optional —
      // see the note in connect().
      const { DOCXExporter, docxDefaultSchemaMappings } = await import('@blocknote/xl-docx-exporter')
      const docx = await import('docx')

      const mappings = {
        ...docxDefaultSchemaMappings,
        inlineContentMapping: {
          ...docxDefaultSchemaMappings.inlineContentMapping,
          mention: (ic) => new docx.TextRun({ text: '@' + ic.props.user }),
          entityReference: (ic) => new docx.TextRun({ text: '#' + ic.props.entityName })
        }
      }

      const exporter = new DOCXExporter(this.blockNoteEditor.schema, mappings, {
        resolveFileUrl: this._resolveFileUrl,
        colors: EXPORT_COLORS
      })
      const docxDocument = await exporter.toDocxJsDocument(this.blockNoteEditor.document)
      const blob = await docx.Packer.toBlob(docxDocument)
      this._downloadBlob(blob, `${this.exportFilenameValue}.docx`)
    } catch (error) {
      console.error('BlockEditor: DOCX export failed:', error)
    }
  }

  // --- Private helpers ---

  async _resolveFileUrl (url) {
    if (!url) return url
    // Blob and data URLs work as-is
    if (url.startsWith('blob:') || url.startsWith('data:')) return url
    // Convert relative URLs to absolute (e.g. Rails Active Storage paths)
    const absoluteUrl = url.startsWith('http') ? url : window.location.origin + (url.startsWith('/') ? '' : '/') + url
    return absoluteUrl
  }

  _downloadBlob (blob, filename) {
    const url = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob]))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    setTimeout(() => {
      URL.revokeObjectURL(url)
      document.body.removeChild(a)
    }, 100)
  }
}
