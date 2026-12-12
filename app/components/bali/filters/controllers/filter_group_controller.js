import { Controller } from '@hotwired/stimulus'

/**
 * Controller for individual filter groups.
 * Handles adding/removing conditions within a group and changing the combinator.
 */
export class FilterGroupController extends Controller {
  static targets = [
    'conditionsContainer',
    'conditionTemplate',
    'condition',
    'conditionRow',
    'combinator',
    'combinatorToggle'
  ]

  // The seed is written once, in Ruby — `Bali::Filters::FilterGroup::Component::
  // DEFAULT_COMBINATOR` — and every group the server renders carries it as
  // `data-filter-group-combinator-value`, so this default only matters for a group
  // element rendered without the attribute. It is repeated here rather than read from
  // the DOM so `reset()` has something to return to. AND, not OR: adding a condition
  // narrows the listing (#1121).
  static DEFAULT_COMBINATOR = 'and'

  static values = {
    index: Number,
    combinator: { type: String, default: FilterGroupController.DEFAULT_COMBINATOR }
  }

  conditionIndex = 0

  connect () {
    // Initialize condition index based on existing conditions
    this.conditionIndex = this.conditionTargets.length
  }

  /**
   * Add a new condition to this group
   */
  addCondition (event) {
    event.preventDefault()

    // Clone the template (includes the row wrapper with toggle)
    const template = this.conditionTemplateTarget.content.cloneNode(true)

    // Update indices
    const newIndex = this.conditionIndex++
    this.updateConditionIndices(template, '__CONDITION_INDEX__', newIndex)

    // Update toggle buttons to reflect current combinator
    this.updateToggleButtons(template)

    // Append the new condition row
    this.conditionsContainerTarget.appendChild(template)

    // Focus the attribute selector in the new condition
    const newCondition = this.conditionTargets[this.conditionTargets.length - 1]
    newCondition?.querySelector('select')?.focus()
  }

  /**
   * Remove a condition from this group.
   * If this is the last condition:
   *   - If multiple groups exist, remove the entire group
   *   - If only one group exists, close the dropdown panel
   */
  removeCondition (conditionElement) {
    // Find the row containing this condition
    const row = conditionElement.closest('[data-filter-group-target="conditionRow"]')

    // Check if this is the last condition in the group
    const isLastCondition = this.conditionTargets.length === 1

    if (isLastCondition) {
      // Get the parent filters controller
      const filtersElement = this.element.closest('[data-controller~="filters"]')
      if (filtersElement) {
        const controller = this.application.getControllerForElementAndIdentifier(
          filtersElement,
          'filters'
        )

        if (controller) {
          const groupCount = controller.groupTargets.length

          if (groupCount > 1) {
            // Multiple groups: remove this entire group
            controller.removeGroup(this.element)
          } else {
            // Only one group: close panel and apply (clear filters)
            controller.clearFiltersAndClose()
          }
        }
      }
      return
    }

    // Not the last condition: just remove the row
    if (row) {
      row.remove()
    } else {
      conditionElement.remove()
    }

    // Keep focus inside dropdown to prevent it from closing
    this.refocusDropdown()
  }

  /**
   * Refocus dropdown to keep it open after DOM changes
   */
  refocusDropdown () {
    const dropdown = this.element.closest('.dropdown-content')
    if (dropdown) {
      // Focus the dropdown content itself or the first focusable element
      const focusable = dropdown.querySelector('button, select, input')
      if (focusable) {
        focusable.focus()
      } else {
        dropdown.focus()
      }
    }
  }

  /**
   * Remove this entire group
   */
  removeGroup (event) {
    event.preventDefault()

    // Find the parent filters controller and call removeGroup
    const filtersElement = this.element.closest('[data-controller~="filters"]')
    if (filtersElement) {
      const controller = this.application.getControllerForElementAndIdentifier(
        filtersElement,
        'filters'
      )
      controller?.removeGroup(this.element)
    }
  }

  /**
   * Set the combinator to a specific value (AND or OR)
   */
  setCombinator (event) {
    event.preventDefault()
    event.stopPropagation()

    this.applyCombinator(event.currentTarget.dataset.combinator)
  }

  // A "between" travels as its `_gteq` and `_lteq` side by side in this group, which under "or"
  // read "≥ a or ≤ b". Choosing one holds the group on "and", hidden `m` included, which a group
  // of one row has with no toggle to press; its "or" buttons hide by CSS
  // (FilterGroup::Component::RANGE_LOCKED_OR). The server folds the pair back into one row only
  // under "and" (FilterGroupParser#parse_filter_group).
  holdRangeCombinator () {
    if (this.element.querySelector('option[data-range="true"]:checked')) this.applyCombinator('and')
  }

  applyCombinator (combinator) {
    this.combinatorValue = combinator
    if (this.hasCombinatorTarget) {
      this.combinatorTarget.value = combinator
    }
    this.updateAllToggleButtons()
  }

  /**
   * Update toggle button states to reflect current combinator
   */
  updateAllToggleButtons () {
    this.combinatorToggleTargets.forEach((toggle) => {
      this.updateToggleButtons(toggle)
    })
  }

  /**
   * Update toggle buttons within a container to reflect current combinator
   */
  updateToggleButtons (container) {
    const combinator = this.combinatorValue || FilterGroupController.DEFAULT_COMBINATOR
    const buttons = container.querySelectorAll('[data-combinator]')

    buttons.forEach((btn) => {
      const btnCombinator = btn.dataset.combinator
      // aria-pressed mirrors the visual state for screen readers (#1028).
      btn.setAttribute('aria-pressed', String(btnCombinator === combinator))
      if (btnCombinator === combinator) {
        btn.classList.remove('btn-outline')
        btn.classList.add('btn-primary')
      } else {
        btn.classList.remove('btn-primary')
        btn.classList.add('btn-outline')
      }
    })
  }

  /**
   * Reset this group to default state
   */
  reset () {
    // Remove all condition rows except the first
    // Note: Must re-query targets each iteration since Stimulus returns new arrays
    while (this.conditionRowTargets.length > 1) {
      this.conditionRowTargets[this.conditionRowTargets.length - 1].remove()
    }

    // Reset the remaining condition
    const firstCondition = this.conditionTargets[0]
    if (firstCondition) {
      const controller = this.application.getControllerForElementAndIdentifier(
        firstCondition,
        'condition'
      )
      controller?.reset()
    }

    // Reset combinator
    this.combinatorValue = FilterGroupController.DEFAULT_COMBINATOR
    if (this.hasCombinatorTarget) {
      this.combinatorTarget.value = FilterGroupController.DEFAULT_COMBINATOR
    }
    this.updateAllToggleButtons()
  }

  /**
   * Update indices in the condition template
   */
  updateConditionIndices (template, placeholder, newIndex) {
    template.querySelectorAll('[name]').forEach((el) => {
      el.name = el.name.replace(new RegExp(placeholder, 'g'), newIndex)
    })

    template.querySelectorAll('[data-condition-index-value]').forEach((el) => {
      el.dataset.conditionIndexValue = newIndex
    })
  }
}
