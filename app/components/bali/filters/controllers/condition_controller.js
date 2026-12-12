import { Controller } from '@hotwired/stimulus'

/**
 * Controller for individual filter conditions.
 * Handles attribute selection, operator changes, and dynamic value input rendering.
 */
export class ConditionController extends Controller {
  static targets = [
    'attribute',
    'operator',
    'valueContainer',
    'value',
    'rangeStart',
    'rangeEnd',
    'rangeInput',
    'attributeHidden',
    'operatorHidden',
    'hint'
  ]

  static values = {
    groupIndex: Number,
    index: Number,
    locale: { type: String, default: 'en' },
    translations: { type: Object, default: {} }
  }

  // Whether this row owes the user an explanation. A half-filled row says nothing while it
  // is still being filled in — only once it has lost a value, been checked by Apply, or
  // arrived incomplete from the server.
  flagged = false

  // Whether a value was ever chosen for the attribute currently selected.
  everHadValue = false

  get t () {
    return this.translationsValue
  }

  connect () {
    // Value widgets are watched in the capture phase, on the condition root, rather than
    // with a data-action per input: SlimSelect reports a user's pick with a `change` event
    // that does NOT bubble, so a listener on an ancestor would never see it. Capture runs
    // on the way down to the target and is dispatched for non-bubbling events too.
    this.boundValueChanged = () => this.valueChanged()
    this.element.addEventListener('change', this.boundValueChanged, true)
    this.element.addEventListener('input', this.boundValueChanged, true)

    // A condition that ARRIVED incomplete came from a URL that no longer filters anything
    // (a bookmark written before #652, or a hand-edited query string). Say so straight
    // away — that one is not work in progress.
    this.everHadValue = this.hasChosenValue()
    this.flagged = this.incomplete()
    this.refreshHint()
  }

  disconnect () {
    this.element.removeEventListener('change', this.boundValueChanged, true)
    this.element.removeEventListener('input', this.boundValueChanged, true)
  }

  /**
   * Any edit to the value widget. A row that HAD a value and no longer does now filters
   * nothing, and the list would come back wider than the user asked for without saying
   * why — so it starts explaining itself before Apply, while it can still be fixed.
   */
  valueChanged () {
    if (this.hasChosenValue()) {
      this.everHadValue = true
    } else if (this.everHadValue) {
      this.flagged = true
    }

    this.refreshHint()
  }

  /**
   * Handle attribute selection change
   * Updates operators and value input based on the selected attribute type
   */
  attributeChanged (event) {
    const select = event.target
    const selectedOption = select.options[select.selectedIndex]
    const attributeKey = select.value
    const type = selectedOption?.dataset?.type || 'text'
    const options = this.parseOptions(selectedOption?.dataset?.options)
    const operators = this.parseOptions(selectedOption?.dataset?.operators)

    // Update hidden field
    if (this.hasAttributeHiddenTarget) {
      this.attributeHiddenTarget.value = attributeKey
    }

    // Update operators for this type (from the data attribute or the translations)
    this.updateOperators(type, operators, selectedOption?.dataset?.defaultOperator)

    // The operator may have changed with the list
    const isMultiple = this.operatorFlag('multiple')
    const isRange = this.operatorFlag('range')
    const isValueless = this.operatorFlag('valueless')

    // Update value input for this type
    this.renderValueInput(type, attributeKey, options, isMultiple, isRange, isValueless)

    // A different attribute is a fresh start: its option list is a different one, so
    // losing the previous value is correct and there is nothing to explain yet.
    this.everHadValue = false
    this.flagged = false

    // Update the field name
    this.updateFieldName()
    this.refreshHint()
  }

  /**
   * Handle operator selection change
   */
  operatorChanged (event) {
    const operator = event.target.value
    const isMultiple = this.operatorFlag('multiple')
    const isRange = this.operatorFlag('range')
    const isValueless = this.operatorFlag('valueless')

    // Update hidden field
    if (this.hasOperatorHiddenTarget) {
      this.operatorHiddenTarget.value = operator
    }

    // Get current attribute info
    const attributeKey = this.hasAttributeTarget ? this.attributeTarget.value : ''
    const attributeOption = this.hasAttributeTarget
      ? this.attributeTarget.options[this.attributeTarget.selectedIndex]
      : null
    const type = attributeOption?.dataset?.type || 'text'
    const options = this.parseOptions(attributeOption?.dataset?.options)

    // Only rebuild the value input when the operator changes the WIDGET: single vs
    // multiple for a select, single vs range for a number or a date. "is" -> "is not" keeps the same
    // widget over the same option list, so rebuilding it only threw the user's choice
    // away — and the empty condition then travelled as a blank Ransack predicate, which
    // the server discards without a word (#652).
    if (this.needsWidgetSwap(type, isMultiple, isRange, isValueless)) {
      // The hidden `1` of "is empty" is not a choice the user made, so leaving it loses nothing.
      const wasValueless = this.rendersValueless()
      const hadValue = !wasValueless && this.hasValue()
      const previous = this.selectedValues()
      this.renderValueInput(type, attributeKey, options, isMultiple, isRange, isValueless)
      // Nothing to restore into the hidden `1`, and choosing "is empty" gave the value up on purpose.
      const kept = isValueless || this.restoreSelectedValues(previous, isMultiple)
      // Entering or leaving "is empty" is a fresh start, like picking another attribute.
      if (isValueless || wasValueless) {
        this.everHadValue = false
        this.flagged = false
      }
      // The swap dropped something the user had chosen. That IS the silent loss this
      // component was reported for, so the row owes an explanation from here on.
      if (hadValue && !kept) this.flagged = true
    }

    // Update the field name
    this.updateFieldName()
    this.refreshHint()
  }

  /**
   * Whether the new operator needs a different value widget than the one on screen.
   * The answer comes from the rendered DOM rather than from the previous operator, so a
   * server-rendered row and a JS-rendered one are read the same way.
   */
  needsWidgetSwap (type, isMultiple, isRange, isValueless) {
    if (isValueless !== this.rendersValueless()) return true
    if (isValueless) return false
    if (type === 'select') return isMultiple !== this.rendersMultiSelect()
    if (type === 'date' || type === 'datetime' || type === 'number') return isRange !== this.rendersRange()
    return false
  }

  rendersMultiSelect () {
    return (
      this.hasValueContainerTarget &&
      !!this.valueContainerTarget.querySelector('[data-controller~="multi-select"]')
    )
  }

  rendersRange () {
    return this.hasRangeStartTarget
  }

  // "Is empty" / "is not empty": a hidden input stands where the widget was
  // (#buildValuelessInput, and condition/component.html.erb on the server).
  rendersValueless () {
    return (
      this.hasValueContainerTarget &&
      !!this.valueContainerTarget.querySelector('[data-valueless="true"]')
    )
  }

  /**
   * The values chosen in this condition, as an array of strings: one entry for a single
   * widget, one per checked box for a multi-select. A range widget reports nothing —
   * a single value and an interval are different kinds of value, so moving between
   * them starts over on purpose — and neither does "is empty", whose `1` is no choice.
   */
  selectedValues () {
    if (!this.hasValueContainerTarget || this.rendersRange() || this.rendersValueless()) return []

    const checkboxes = this.valueContainerTarget.querySelectorAll('input[type="checkbox"]')
    if (checkboxes.length > 0) {
      return Array.from(checkboxes).filter((box) => box.checked).map((box) => box.value)
    }

    // Only spaces is no value, as `PanelConditions#blank_condition_value?` reads it on the
    // server: the row stays flagged as unfinished instead of vanishing on the way back (#652).
    const input = this.valueContainerTarget.querySelector('select, input')
    return input && input.value.trim() !== '' ? [input.value] : []
  }

  /**
   * Re-apply values that survived a widget swap, and report whether they all made it.
   * Only a one-to-one mapping carries over: the single choice becomes the one checked
   * box and vice versa. Several checked boxes collapsing into a single select would
   * drop all but one, so they are dropped as a whole and the row is flagged instead.
   */
  restoreSelectedValues (values, isMultiple) {
    if (values.length === 0 || !this.hasValueContainerTarget || this.rendersRange()) {
      return false
    }

    if (isMultiple) {
      const checkboxes = this.valueContainerTarget.querySelectorAll('input[type="checkbox"]')
      if (checkboxes.length === 0) return false
      checkboxes.forEach((box) => { box.checked = values.includes(box.value) })
      return true
    }

    if (values.length > 1) return false

    const input = this.valueContainerTarget.querySelector('select, input')
    if (!input) return false
    input.value = values[0]
    // A select silently refuses a value it has no option for; report what actually stuck.
    return input.value === values[0]
  }

  /**
   * Remove this condition
   */
  remove (event) {
    event.preventDefault()
    event.stopPropagation() // Prevent dropdown from closing

    // Find the parent filter-group controller
    const filterGroupElement = this.element.closest('[data-controller~="filter-group"]')
    if (filterGroupElement) {
      const controller = this.application.getControllerForElementAndIdentifier(
        filterGroupElement,
        'filter-group'
      )
      controller?.removeCondition(this.element)
    }
  }

  /**
   * Reset this condition to default state
   */
  reset () {
    // The first text operator, the same rule Condition::Component#operator paints a blank row
    // with on the server.
    const blank = this.getOperatorsForType('text')[0]?.value || ''

    if (this.hasAttributeTarget) {
      this.attributeTarget.value = ''
    }
    if (this.hasOperatorTarget) {
      this.operatorTarget.value = blank
    }
    if (this.hasValueTarget) {
      this.valueTarget.value = ''
    }
    if (this.hasAttributeHiddenTarget) {
      this.attributeHiddenTarget.value = ''
    }
    if (this.hasOperatorHiddenTarget) {
      this.operatorHiddenTarget.value = blank
    }

    // Reset to text input
    this.renderValueInput('text', '', [], false)
    this.updateOperators('text')

    this.everHadValue = false
    this.flagged = false
    this.refreshHint()
  }

  /**
   * Check this row and let it explain itself from now on. Called when the user presses
   * Apply, which is the moment a condition that filters nothing becomes confusing.
   */
  validate () {
    this.flagged = true
    this.refreshHint()
  }

  /**
   * The named inputs that must be kept out of the submission. A condition with no
   * attribute names the `__ATTR__` placeholder, and one with no value serializes as a
   * blank Ransack predicate; both are discarded server-side without a word, and the
   * list comes back unfiltered with nothing on screen to explain it (#652).
   */
  unsubmittableInputs () {
    if (!this.hasValueContainerTarget || this.submittable()) return []

    return Array.from(this.valueContainerTarget.querySelectorAll('[name]'))
  }

  submittable () {
    return this.selectedAttribute() !== '' && this.hasValue()
  }

  /**
   * An attribute with no value: the row the user meant to fill and didn't. A row with no
   * attribute at all is not incomplete, it is simply empty, and saying so would nag.
   */
  incomplete () {
    return this.selectedAttribute() !== '' && !this.hasValue()
  }

  // A value the user chose: the hidden `1` of "is empty" is not one.
  hasChosenValue () {
    return !this.rendersValueless() && this.hasValue()
  }

  hasValue () {
    // The operator is the whole question: nothing is left to fill in.
    if (this.rendersValueless()) return true

    if (this.rendersRange()) {
      // Either end: half a `between` travels as that end alone, `_gteq` or `_lteq`, which the
      // server applies and draws back with that end's own operator (Operators.predicates_for,
      // Condition::Component#operators_for_current_type). Dropped here, it filtered nothing and
      // the row vanished with the reload.
      return !!this.rangeStartTarget.value || (this.hasRangeEndTarget && !!this.rangeEndTarget.value)
    }

    return this.selectedValues().length > 0
  }

  selectedAttribute () {
    return this.hasAttributeTarget ? this.attributeTarget.value : ''
  }

  refreshHint () {
    if (!this.hasHintTarget) return

    this.hintTarget.classList.toggle('is-shown', this.flagged && this.incomplete())
  }

  /**
   * Sync the Flatpickr range dates to hidden fields for form submission.
   * Flatpickr range mode writes both dates into one input value, joined by the
   * locale's rangeSeparator, but we need separate _gteq and _lteq params for Ransack.
   */
  syncRangeDates (event) {
    const flatpickr = event.target._flatpickr

    // The hidden pair holds the picker's two dates, or nothing. A lone first click is the one
    // change that leaves a single date, and flatpickr throws it away when it closes
    // (`clear(false)`, no change event): kept until a second date, the pair the server painted
    // travelled under an empty row.
    if (flatpickr && this.hasRangeStartTarget && this.hasRangeEndTarget) {
      // Bare dates: Bali::FilterForm::WholeDayCasting::BARE_DATE reads the top end as the end
      // of that day. Change both.
      const formatDate = (date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      }
      const [start, end] = flatpickr.selectedDates.length === 2 ? flatpickr.selectedDates.map(formatDate) : ['', '']

      this.rangeStartTarget.value = start
      this.rangeEndTarget.value = end
    }

    // The capture-phase watcher already ran for this same event, before this action, so
    // it read the hidden fields as they were BEFORE the two lines above.
    this.refreshHint()
  }

  // `range`, `multiple` or `valueless`, as Bali::Filters::Operators.for_type marks the chosen operator: its
  // <option> carries the mark, from condition/component.html.erb or #updateOperators. The
  // template draws its own widget from the same mark (Condition::Component#range_operator?,
  // #valueless_operator?).
  operatorFlag (flag) {
    const option = this.hasOperatorTarget ? this.operatorTarget.selectedOptions[0] : null
    return option?.dataset[flag] === 'true'
  }

  /**
   * Update the operator dropdown based on attribute type
   * @param {string} type - The attribute type
   * @param {Array} operatorsFromData - The attribute option's data-operators, if it has them
   * @param {string} defaultOperator - The attribute option's data-default-operator
   *   (Bali::Filters::Operators.default_for): empty when the attribute declares neither
   *   `operators:` nor `default_operator:`, and then the row keeps the operator it had if the
   *   list offers it.
   */
  updateOperators (type, operatorsFromData = null, defaultOperator = '') {
    if (!this.hasOperatorTarget) return

    // The blank "Select field" option carries no data-operators: it gets its type's from the
    // translations, which come from the same Operators.for_type.
    const operators = operatorsFromData?.length > 0
      ? operatorsFromData
      : this.getOperatorsForType(type)
    const offers = (value) => operators.some((op) => op.value === value)
    const currentValue = this.operatorTarget.value
    const selected = [defaultOperator, currentValue].find(offers) || operators[0]?.value || 'eq'

    this.operatorTarget.innerHTML = operators
      .map(
        (op) =>
          `<option value="${this.escapeHtml(op.value)}" data-multiple="${op.multiple || false}" data-range="${op.range || false}" data-valueless="${op.valueless || false}" ${op.value === selected ? 'selected' : ''}>${this.escapeHtml(op.label)}</option>`
      )
      .join('')

    this.operatorTarget.value = selected
    // Condition::Component#fixed_operator? renders the same rule: only an attribute that
    // declares `operators:` or `default_operator:`, so a boolean's lone "is" stays a select.
    this.operatorTarget.disabled = Boolean(defaultOperator) && operators.length === 1
    if (this.hasOperatorHiddenTarget) {
      this.operatorHiddenTarget.value = selected
    }
  }

  /**
   * Render the appropriate value input based on type
   */
  renderValueInput (type, attributeKey, options, isMultiple = false, isRange = false, isValueless = false) {
    if (!this.hasValueContainerTarget) return

    const fieldName = this.buildFieldName(attributeKey)
    const rangeFieldNames = this.buildRangeFieldNames(attributeKey)
    let html = ''

    if (isValueless) {
      this.valueContainerTarget.innerHTML = this.buildValuelessInput(fieldName)
      return
    }

    switch (type) {
      case 'select':
        html = isMultiple
          ? this.buildMultiSelectInput(fieldName, options)
          : this.buildSelectInput(fieldName, options)
        break
      case 'boolean':
        html = this.buildBooleanInput(fieldName)
        break
      case 'date':
        html = isRange
          ? this.buildDateRangeInput(rangeFieldNames)
          : this.buildDateInput(fieldName)
        break
      case 'datetime':
        // Whole days, as condition/component.html.erb says.
        html = isRange
          ? this.buildDateRangeInput(rangeFieldNames)
          : this.buildDatetimeInput(fieldName)
        break
      case 'number':
        html = isRange
          ? this.buildNumberRangeInput(rangeFieldNames)
          : this.buildNumberInput(fieldName)
        break
      default:
        html = this.buildTextInput(fieldName)
    }

    this.valueContainerTarget.innerHTML = html

    // Initialize any Stimulus controllers in the new content
    this.initializeControllers()
  }

  /**
   * Initialize Stimulus controllers in dynamically added content.
   *
   * When HTML is inserted via innerHTML, Stimulus's MutationObserver detects
   * the new elements and connects controllers automatically. This method is
   * a placeholder for any additional initialization that may be needed.
   */
  initializeControllers () {
    // Stimulus's MutationObserver handles controller connection automatically.
    // No manual intervention needed - controllers connect when elements are
    // added to the DOM via innerHTML.
  }

  /**
   * Update the field name based on current attribute and operator
   */
  updateFieldName () {
    if (!this.hasValueContainerTarget) return

    const attribute = this.hasAttributeTarget ? this.attributeTarget.value : ''
    const operator = this.hasOperatorTarget ? this.operatorTarget.value : 'eq'
    const isMultiple = this.operatorFlag('multiple')
    const isRange = this.operatorFlag('range')

    if (!attribute) return

    // For range operators (between), use gteq/lteq suffixes for start/end inputs
    if (isRange) {
      const rangeFieldNames = this.buildRangeFieldNames(attribute)
      if (this.hasRangeStartTarget) {
        this.rangeStartTarget.name = rangeFieldNames.start
      }
      if (this.hasRangeEndTarget) {
        this.rangeEndTarget.name = rangeFieldNames.end
      }
    } else {
      const fieldName = `q[g][${this.groupIndexValue}][${attribute}_${operator}]${isMultiple ? '[]' : ''}`

      // Update all value inputs
      this.valueContainerTarget.querySelectorAll('[name]').forEach((input) => {
        if (input.name.includes('q[g]')) {
          input.name = fieldName
        }
      })
    }
  }

  /**
   * Build the field name for the value input
   */
  buildFieldName (attributeKey) {
    const operator = this.hasOperatorTarget ? this.operatorTarget.value : 'eq'
    const isMultiple = this.operatorFlag('multiple')

    if (attributeKey) {
      return `q[g][${this.groupIndexValue}][${attributeKey}_${operator}]${isMultiple ? '[]' : ''}`
    }
    return `q[g][${this.groupIndexValue}][__ATTR___${operator}]`
  }

  /**
   * Build field names for range inputs (between operator)
   * Returns { start: "..._gteq", end: "..._lteq" }
   */
  buildRangeFieldNames (attributeKey) {
    if (!attributeKey) {
      return {
        start: `q[g][${this.groupIndexValue}][__ATTR___gteq]`,
        end: `q[g][${this.groupIndexValue}][__ATTR___lteq]`
      }
    }
    return {
      start: `q[g][${this.groupIndexValue}][${attributeKey}_gteq]`,
      end: `q[g][${this.groupIndexValue}][${attributeKey}_lteq]`
    }
  }

  // Bali::Filters::Operators.for_type, sent per type in component.rb's translations_json. An
  // unknown type gets the text operators, as `for_type` gives it.
  getOperatorsForType (type) {
    return this.t.operators?.[type] || this.t.operators?.text || []
  }

  /**
   * Escape HTML to prevent XSS when inserting user-provided content
   */
  escapeHtml (text) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
    return String(text).replace(/[&<>"']/g, ch => map[ch])
  }

  /**
   * Parse options from data attribute
   */
  parseOptions (optionsString) {
    if (!optionsString) return []
    try {
      return JSON.parse(optionsString)
    } catch {
      return []
    }
  }

  // Input builders

  // The name condition/component.html.erb gives the widgets it paints, sent here as
  // `value_aria_label` in component.rb's translations_json. The ERB says why it is an
  // aria-label.
  get valueAriaLabel () {
    return this.t.value_aria_label
  }

  // The hidden `1` condition/component.html.erb writes for "is empty" and "is not empty": change
  // both. Ransack reads it as true.
  buildValuelessInput (fieldName) {
    return `<input type="hidden" name="${fieldName}" value="1" data-condition-target="value" data-valueless="true">`
  }

  buildTextInput (fieldName) {
    const placeholder = this.t.placeholders.enter_value
    return `
      <input type="text"
             class="input input-sm w-full"
             name="${fieldName}"
             placeholder="${this.escapeHtml(placeholder)}"
             aria-label="${this.escapeHtml(this.valueAriaLabel)}"
             data-condition-target="value">
    `
  }

  buildNumberInput (fieldName) {
    const placeholder = this.t.placeholders.number
    return `
      <input type="number"
             class="input input-sm w-full"
             name="${fieldName}"
             step="any"
             placeholder="${this.escapeHtml(placeholder)}"
             aria-label="${this.escapeHtml(this.valueAriaLabel)}"
             data-condition-target="value">
    `
  }

  // "Between" over numbers: the two inputs condition/component.html.erb draws, attribute for
  // attribute: change both. They are the range targets hasValue reads.
  buildNumberRangeInput (rangeFieldNames) {
    const placeholder = this.escapeHtml(this.t.placeholders.number)
    const { from, to } = this.t.range_aria_labels
    return `
      <div class="filters-number-range flex w-full items-center gap-2" data-condition-target="value">
        <input type="number"
               class="input input-sm w-full min-w-0"
               name="${rangeFieldNames.start}"
               step="any"
               placeholder="${placeholder}"
               aria-label="${this.escapeHtml(from)}"
               data-condition-target="rangeStart">
        <span aria-hidden="true">&ndash;</span>
        <input type="number"
               class="input input-sm w-full min-w-0"
               name="${rangeFieldNames.end}"
               step="any"
               placeholder="${placeholder}"
               aria-label="${this.escapeHtml(to)}"
               data-condition-target="rangeEnd">
      </div>
    `
  }

  /**
   * Get concise date format based on locale
   * English: "M j, Y" → "Nov 1, 2025"
   * Spanish: "j M Y" → "1 nov 2025"
   */
  shortDateFormat () {
    return this.localeValue === 'es' ? 'j M Y' : 'M j, Y'
  }

  /**
   * Get concise datetime format based on locale
   * English: "M j, Y H:i" → "Nov 1, 2025 14:30"
   * Spanish: "j M Y H:i" → "1 nov 2025 14:30"
   */
  shortDatetimeFormat () {
    return this.localeValue === 'es' ? 'j M Y H:i' : 'M j, Y H:i'
  }

  buildDateInput (fieldName) {
    const placeholder = this.t.placeholders.select_date
    return `
      <input type="text"
             class="input input-sm w-full"
             name="${fieldName}"
             placeholder="${this.escapeHtml(placeholder)}"
             aria-label="${this.escapeHtml(this.valueAriaLabel)}"
             data-controller="datepicker"
             data-datepicker-locale-value="${this.localeValue}"
             data-datepicker-mode-value="single"
             data-datepicker-alt-format-value="${this.shortDateFormat()}"
             data-datepicker-alt-input-class-value="input input-sm w-full"
             data-condition-target="value">
    `
  }

  buildDatetimeInput (fieldName) {
    const placeholder = this.t.placeholders.select_datetime
    return `
      <input type="text"
             class="input input-sm w-full"
             name="${fieldName}"
             placeholder="${this.escapeHtml(placeholder)}"
             aria-label="${this.escapeHtml(this.valueAriaLabel)}"
             data-controller="datepicker"
             data-datepicker-locale-value="${this.localeValue}"
             data-datepicker-mode-value="single"
             data-datepicker-enable-time-value="true"
             data-datepicker-alt-format-value="${this.shortDatetimeFormat()}"
             data-datepicker-alt-input-class-value="input input-sm w-full"
             data-condition-target="value">
    `
  }

  buildDateRangeInput (rangeFieldNames) {
    const placeholder = this.t.placeholders.select_date_range
    return `
      <div class="w-full" data-condition-target="value">
        <input type="text"
               class="input input-sm w-full"
               placeholder="${this.escapeHtml(placeholder)}"
               aria-label="${this.escapeHtml(this.valueAriaLabel)}"
               data-controller="datepicker"
               data-datepicker-locale-value="${this.localeValue}"
               data-datepicker-mode-value="range"
               data-datepicker-alt-format-value="${this.shortDateFormat()}"
               data-datepicker-alt-input-class-value="input input-sm w-full"
               data-action="change->condition#syncRangeDates"
               data-condition-target="rangeInput">
        <input type="hidden" name="${rangeFieldNames.start}" data-condition-target="rangeStart">
        <input type="hidden" name="${rangeFieldNames.end}" data-condition-target="rangeEnd">
      </div>
    `
  }

  buildBooleanInput (fieldName) {
    const { any, yes, no } = this.t.boolean
    return `
      <select class="select select-bordered select-sm w-full"
              name="${fieldName}"
              aria-label="${this.escapeHtml(this.valueAriaLabel)}"
              data-condition-target="value">
        <option value="">${this.escapeHtml(any)}</option>
        <option value="true">${this.escapeHtml(yes)}</option>
        <option value="false">${this.escapeHtml(no)}</option>
      </select>
    `
  }

  // The searchable select filters/condition/component.html.erb draws, attribute for attribute:
  // change both.
  buildSelectInput (fieldName, options) {
    const placeholder = this.escapeHtml(this.t.placeholders.select)
    const { deselect, remove, results_count: resultsCount } = this.t.slim_select
    const optionsHtml = options
      .map((opt) => {
        const [label, value] = Array.isArray(opt) ? opt : [opt, opt]
        return `<option value="${this.escapeHtml(value)}">${this.escapeHtml(label)}</option>`
      })
      .join('')

    return `
      <div class="w-full slim-select-sm" data-controller="slim-select"
           data-slim-select-allow-deselect-option-value="true"
           data-slim-select-placeholder-value="${placeholder}"
           data-slim-select-search-placeholder-value="${this.escapeHtml(this.t.search)}"
           data-slim-select-no-results-text-value="${this.escapeHtml(this.t.no_results)}"
           data-slim-select-deselect-text-value="${this.escapeHtml(deselect)}"
           data-slim-select-remove-text-value="${this.escapeHtml(remove)}"
           data-slim-select-results-count-text-value="${this.escapeHtml(resultsCount)}">
        <select class="select select-bordered select-sm w-full"
                name="${fieldName}"
                aria-label="${this.escapeHtml(this.valueAriaLabel)}"
                data-slim-select-target="select"
                data-condition-target="value">
          <option value="" data-placeholder="true">${placeholder}</option>
          ${optionsHtml}
        </select>
      </div>
    `
  }

  // The multi-select filters/condition/component.html.erb draws, attribute for attribute: change
  // both. Tailwind never scans this package's JavaScript, so a class here is generated only
  // because that template writes it too.
  buildMultiSelectInput (fieldName, options) {
    const selectValuesLabel = this.t.placeholders.select_values
    const selectedCountTemplate = this.t.selected_count
    const optionsHtml = options
      .map((opt) => {
        const [label, value] = Array.isArray(opt) ? opt : [opt, opt]
        const escapedLabel = this.escapeHtml(label)
        const escapedValue = this.escapeHtml(value)
        return `
          <label class="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-base-content/8 cursor-pointer">
            <input type="checkbox"
                   class="checkbox checkbox-sm checkbox-primary"
                   name="${fieldName}"
                   value="${escapedValue}"
                   data-label="${escapedLabel}"
                   data-action="multi-select#updateSelection">
            <span class="text-sm">${escapedLabel}</span>
          </label>
        `
      })
      .join('')

    return `
      <div class="relative w-full"
           data-controller="multi-select"
           data-multi-select-translations-value="${this.escapeHtml(JSON.stringify({
             select_values: selectValuesLabel,
             selected_count: selectedCountTemplate
           }))}"
           data-condition-target="value">
        <div tabindex="0"
             role="button"
             aria-expanded="false"
             class="select select-bordered select-sm w-full flex items-center cursor-pointer"
             data-action="click->multi-select#toggle keydown.enter->multi-select#toggle:prevent keydown.space->multi-select#toggle:prevent"
             data-multi-select-target="trigger">
          <span class="flex-1 truncate text-left" data-multi-select-target="label">
            ${this.escapeHtml(selectValuesLabel)}
          </span>
        </div>
        <div class="absolute left-0 top-full hidden z-[var(--bali-z-dropdown)] mt-1 p-2 shadow-lg bg-base-100 border border-base-content/20 rounded-lg w-full max-h-60 overflow-y-auto"
             data-multi-select-target="dropdown">
          ${optionsHtml}
        </div>
      </div>
    `
  }
}
