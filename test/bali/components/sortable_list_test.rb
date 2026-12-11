# frozen_string_literal: true

require "test_helper"

class BaliSortableListComponentTest < ComponentTestCase
  def test_base_classes_constant_is_frozen
    assert(Bali::SortableList::Component::BASE_CLASSES.frozen?)
  end

  def test_base_classes_constant_contains_expected_classes
    assert_includes(Bali::SortableList::Component::BASE_CLASSES, "sortable-list-component")
    assert_includes(Bali::SortableList::Component::BASE_CLASSES, "p-0")
  end

  def test_defaults_constant_is_frozen
    assert(Bali::SortableList::Component::DEFAULTS.frozen?)
  end

  def test_defaults_constant_contains_default_values
    assert_equal("position", Bali::SortableList::Component::DEFAULTS[:position_param_name])
    assert_equal("list_id", Bali::SortableList::Component::DEFAULTS[:list_param_name])
    assert_equal(:html, Bali::SortableList::Component::DEFAULTS[:response_kind])
    assert_equal(false, Bali::SortableList::Component::DEFAULTS[:disabled])
    assert_equal(150, Bali::SortableList::Component::DEFAULTS[:animation])
  end

  def test_rendering_renders_a_sortable_component_with_base_classes
    render_inline(Bali::SortableList::Component.new)
    assert_selector("div.sortable-list-component")
    assert_selector('div[data-controller="sortable-list"]')
    assert_selector('div[data-sortable-list-disabled-value="false"]')
  end

  def test_rendering_renders_with_content_block
    render_inline(Bali::SortableList::Component.new) { "Custom content" }
    assert_text("Custom content")
  end

  def test_disabled_option_renders_disabled_sortable_component
    render_inline(Bali::SortableList::Component.new(disabled: true))
    assert_selector('div[data-sortable-list-disabled-value="true"]')
  end

  def test_disabled_option_renders_enabled_by_default
    render_inline(Bali::SortableList::Component.new)
    assert_selector('div[data-sortable-list-disabled-value="false"]')
  end

  def test_items_slot_renders_sortable_component_with_items
    render_inline(Bali::SortableList::Component.new) do |c|
      c.with_item(update_url: "/items/1") { "Item 1" }
      c.with_item(update_url: "/items/2") { "Item 2" }
      c.with_item(update_url: "/items/3", item_pull: false) { "Item 3" }
    end
    assert_selector("div.sortable-item", count: 3)
    assert_selector('div.sortable-item[data-sortable-update-url="/items/1"]')
    assert_selector('div.sortable-item[data-sortable-update-url="/items/2"]')
    assert_selector('div.sortable-item[data-sortable-update-url="/items/3"]')
    assert_selector('div.sortable-item[data-sortable-item-pull="true"]', count: 2)
    assert_selector('div.sortable-item[data-sortable-item-pull="false"]', count: 1)
  end

  def test_all_stimulus_values_passes_all_values_to_stimulus_controller
    options = {
      animation: 200,
      disabled: true,
      group_name: "group_test_name",
      handle: ".handle",
      list_id: 10,
      list_param_name: "custom_list_id",
      resource_name: "tasks",
      response_kind: :turbo_stream,
      position_param_name: "custom_position"
    }
    render_inline(Bali::SortableList::Component.new(**options))
    assert_selector('div[data-sortable-list-animation-value="200"]')
    assert_selector('div[data-sortable-list-disabled-value="true"]')
    assert_selector('div[data-sortable-list-group-name-value="group_test_name"]')
    assert_selector('div[data-sortable-list-handle-value=".handle"]')
    assert_selector('div[data-sortable-list-list-id-value="10"]')
    assert_selector('div[data-sortable-list-list-param-name-value="custom_list_id"]')
    assert_selector('div[data-sortable-list-resource-name-value="tasks"]')
    assert_selector('div[data-sortable-list-response-kind-value="turbo-stream"]')
    assert_selector('div[data-sortable-list-position-param-name-value="custom_position"]')
  end

  # @rails/request.js only switches its Accept header on 'turbo-stream'; the
  # underscored spelling falls through to `*/*` and Rails answers with HTML (#1730).
  def test_turbo_stream_response_kind_is_written_the_way_request_js_reads_it
    render_inline(Bali::SortableList::Component.new(response_kind: :turbo_stream))
    assert_selector('div[data-sortable-list-response-kind-value="turbo-stream"]')
  end

  def test_turbo_stream_response_kind_as_a_string_is_left_alone
    render_inline(Bali::SortableList::Component.new(response_kind: "turbo-stream"))
    assert_selector('div[data-sortable-list-response-kind-value="turbo-stream"]')
  end

  def test_html_response_kind_is_written_as_html
    render_inline(Bali::SortableList::Component.new(response_kind: :html))
    assert_selector('div[data-sortable-list-response-kind-value="html"]')
  end

  def test_response_kind_defaults_to_html
    render_inline(Bali::SortableList::Component.new)
    assert_selector('div[data-sortable-list-response-kind-value="html"]')
  end

  # The controller clones it into #toast-notifications when the server rejects a move without a
  # stream of its own. Inside the list it would be one more child for SortableJS to drag, for
  # `:not(:has(*))` to see and for a column to count.
  def test_renders_the_failure_toast_as_a_template_next_to_the_list
    I18n.with_locale(:es) do
      render_inline(Bali::SortableList::Component.new) do |c|
        c.with_item(update_url: "/items/1") { "Item 1" }
      end
    end

    assert_selector("template[data-sortable-list-failure-toast] + .sortable-list-component", visible: :all)
    assert_no_selector(".sortable-list-component template", visible: :all)
    # The parsed page drops a template's content, so it is read from the markup.
    toast = rendered_content[%r{<template data-sortable-list-failure-toast="">(.*?)</template>}m, 1]
    assert_includes(toast, "No se pudo guardar el movimiento")
    assert_includes(toast, "alert-error")
  end

  def test_options_passthrough_accepts_custom_classes
    render_inline(Bali::SortableList::Component.new(class: "custom-class"))
    assert_selector("div.sortable-list-component.custom-class")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::SortableList::Component.new(data: { testid: "sortable-test" }))
    assert_selector('div[data-testid="sortable-test"]')
  end

  def test_options_passthrough_accepts_id_attribute
    render_inline(Bali::SortableList::Component.new(id: "my-sortable"))
    assert_selector("div#my-sortable")
  end

  # The grab cursor lives in index.css, which reads these two values off the list: the items of a
  # list with no handle and not disabled take it. The list carries no cursor class of its own, so a
  # host's `cursor-*` on an item beats the sheet.
  def test_cursor_a_list_without_a_handle_writes_no_handle_value_and_no_cursor_class
    render_inline(Bali::SortableList::Component.new) do |c|
      c.with_item(update_url: "/items/1") { "Item 1" }
    end

    list = page.find(".sortable-list-component")
    assert_nil(list["data-sortable-list-handle-value"])
    assert_equal("false", list["data-sortable-list-disabled-value"])
    refute_match(/cursor/, list[:class])
  end

  def test_cursor_a_list_with_a_handle_writes_its_selector
    render_inline(Bali::SortableList::Component.new(handle: ".handle")) do |c|
      c.with_item(update_url: "/items/1") { "Item 1" }
    end

    assert_selector('.sortable-list-component[data-sortable-list-handle-value=".handle"]')
  end

  def test_cursor_a_disabled_list_writes_disabled_true
    render_inline(Bali::SortableList::Component.new(disabled: true)) do |c|
      c.with_item(update_url: "/items/1") { "Item 1" }
    end

    assert_selector('.sortable-list-component[data-sortable-list-disabled-value="true"]')
  end
end

class BaliSortableListItemComponentTest < ComponentTestCase
  def test_base_classes_constant_is_frozen
    assert(Bali::SortableList::Item::Component::BASE_CLASSES.frozen?)
  end

  def test_base_classes_constant_contains_expected_classes
    assert_includes(Bali::SortableList::Item::Component::BASE_CLASSES, "sortable-item")
    assert_includes(Bali::SortableList::Item::Component::BASE_CLASSES, "bg-base-100")
    assert_includes(Bali::SortableList::Item::Component::BASE_CLASSES, "border")
  end

  def test_rendering_renders_an_item_with_update_url
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1")) { "Item content" }
    assert_selector("div.sortable-item")
    assert_selector('div[data-sortable-update-url="/items/1"]')
    assert_text("Item content")
  end

  def test_rendering_sets_item_pull_to_true_by_default
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1"))
    assert_selector('div[data-sortable-item-pull="true"]')
  end

  # The ids of its neighbours travel with a drop (`after_id`, `before_id`): placement.js reads them
  # off this attribute.
  def test_rendering_record_id_carries_the_sortable_item_id
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1", record_id: 7))
    assert_selector('div.sortable-item[data-sortable-item-id="7"]')
  end

  def test_rendering_without_record_id_carries_no_sortable_item_id
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1"))
    assert_no_selector("[data-sortable-item-id]")
  end

  def test_rendering_allows_disabling_item_pull
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1", item_pull: false))
    assert_selector('div[data-sortable-item-pull="false"]')
  end

  def test_nested_list_slot_renders_with_nested_sortable_list
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1")) do |item|
    item.with_list(list_id: "nested") do |nested|
      nested.with_item(update_url: "/items/nested/1") { "Nested item" }
    end
      "Parent item"
    end
    assert_selector("div.sortable-item div.sortable-list-component")
    assert_text("Parent item")
    assert_text("Nested item")
  end

  def test_options_passthrough_accepts_custom_classes
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1", class: "custom-item"))
    assert_selector("div.sortable-item.custom-item")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::SortableList::Item::Component.new(update_url: "/items/1", data: { testid: "item-test" }))
    assert_selector('div[data-testid="item-test"]')
  end
end
