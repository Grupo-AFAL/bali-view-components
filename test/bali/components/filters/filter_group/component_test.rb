# frozen_string_literal: true

require "test_helper"

class BaliFiltersFilterGroupComponentTest < ComponentTestCase
  def setup
    @available_attributes = [
      { key: :name, label: "Name", type: :text },
      { key: :status, label: "Status", type: :select,
        options: [ %w[Active active], %w[Inactive inactive] ] }
    ]
    @default_group = {
      combinator: "or",
      conditions: [ { attribute: "", operator: nil, value: "" } ]
    }
    @group_with_conditions = {
      combinator: "and",
      conditions: [
        { attribute: "name", operator: "cont", value: "John" },
        { attribute: "status", operator: "eq", value: "active" }
      ]
    }
  end

  def test_rendering_renders_the_filter_group_container
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @default_group, index: 0, available_attributes: @available_attributes
    ))
    assert_selector(".filter-group")
    assert_selector('[data-controller="filter-group"]')
  end

  def test_rendering_renders_the_combinator_hidden_input
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @default_group, index: 0, available_attributes: @available_attributes
    ))
    assert_selector('input[type="hidden"][name="q[g][0][m]"]', visible: :hidden)
  end

  def test_rendering_renders_conditions
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @default_group, index: 0, available_attributes: @available_attributes
    ))
    assert_selector(".condition")
    assert_selector('[data-controller="condition"]')
  end

  def test_rendering_renders_add_condition_button
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @default_group, index: 0, available_attributes: @available_attributes
    ))
    assert_button("Add condition")
  end

  def test_with_multiple_conditions_renders_all_conditions
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @group_with_conditions, index: 0, available_attributes: @available_attributes
    ))
    assert_selector(".condition", count: 2)
  end

  def test_with_multiple_conditions_renders_combinator_toggle_for_subsequent_conditions
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @group_with_conditions, index: 0, available_attributes: @available_attributes
    ))
    assert_text("Where")
    assert_button("AND")
    assert_button("OR")
  end

  def test_with_multiple_conditions_highlights_the_active_combinator
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @group_with_conditions, index: 0, available_attributes: @available_attributes
    ))
    assert_selector("button.btn-primary", text: "AND")
    assert_selector("button.btn-outline", text: "OR")
  end

  # The active state travels in aria-pressed too, and the group has a name: a screen reader cannot
  # tell btn-primary from btn-outline (#1028).
  def test_the_combinator_toggle_announces_its_state
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: @group_with_conditions, index: 0, available_attributes: @available_attributes
    ))
    assert_selector("[role='group'][aria-label='#{I18n.t('bali_view.filters.combinator_toggle')}']")
    assert_selector("button[aria-pressed='true']", text: "AND")
    assert_selector("button[aria-pressed='false']", text: "OR")
  end

  # Adding a condition to a group narrows the listing, which is what a user means by
  # "add a filter". The seed used to be OR, so the second condition widened the result
  # instead — 5 rows, then 23 (#1121). A group that chose OR keeps it: see below.
  def test_combinator_defaults_to_and
    component = Bali::Filters::FilterGroup::Component.new(
      group: { conditions: [ { attribute: "", operator: nil, value: "" } ] },
      index: 0,
      available_attributes: @available_attributes
    )
    assert_equal("and", component.combinator)
  end

  def test_a_nil_group_is_seeded_with_and
    component = Bali::Filters::FilterGroup::Component.new(
      group: nil, index: 0, available_attributes: @available_attributes
    )
    assert_equal("and", component.combinator)
  end

  def test_combinator_uses_the_group_combinator_value
    component = Bali::Filters::FilterGroup::Component.new(
      group: { combinator: "and", conditions: [] },
      index: 0,
      available_attributes: @available_attributes
    )
    assert_equal("and", component.combinator)
  end

  # filter_group_controller.js#holdRangeCombinator and the CSS hide key on the chosen operator's
  # `data-range` (#1764).
  def test_a_row_with_between_chosen_carries_the_mark_the_or_lock_keys_on
    render_inline(Bali::Filters::FilterGroup::Component.new(
      group: { combinator: "and", conditions: [ { attribute: "created_at", operator: "between",
                                                  value: { start: "2026-01-01", end: "2026-01-31" } },
                                                { attribute: "name", operator: "cont", value: "John" } ] },
      index: 0, available_attributes: @available_attributes + [ { key: :created_at, label: "Created", type: :date } ]
    ))

    assert_selector(".filter-group[data-action~='change->filter-group#holdRangeCombinator'] option[data-range=true][selected]", visible: :all)
    assert_includes page.find("button[data-combinator=or]")[:class], Bali::Filters::FilterGroup::Component::RANGE_LOCKED_OR
    reason = page.find("p", visible: :all, text: I18n.t("bali_view.filters.between_and_only"))
    assert_includes reason[:class], Bali::Filters::FilterGroup::Component::RANGE_LOCKED_REASON
  end

  def test_group_field_prefix_builds_the_correct_ransack_field_prefix
    component = Bali::Filters::FilterGroup::Component.new(
      group: @default_group, index: 2, available_attributes: @available_attributes
    )
    assert_equal("q[g][2]", component.group_field_prefix)
  end
end
