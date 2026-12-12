# frozen_string_literal: true

require "test_helper"

# #1733: what a host's suggestions need on the search box, on both surfaces that draw it.
class BaliSearchInputHtmlTest < ComponentTestCase
  HOST_SEARCH = {
    fields: [ :name ], value: "Ana", ransack: false,
    html: {
      role: "combobox", "aria-autocomplete": "list", class: "host-box",
      name: "hijack", id: "hijack", type: "search", value: "hijack",
      data: { controller: "suggest", action: "keydown->suggest#move", suggest_target: "input" }
    }
  }.freeze

  def simple_filters
    render_inline(Bali::DataTable::SimpleFilters::Component.new(url: "/movies", search: HOST_SEARCH))
    page.find("input[role=combobox]")
  end

  def filters_panel
    render_inline(Bali::Filters::Component.new(url: "/movies", available_attributes: [], search: HOST_SEARCH))
    page.find("input[role=combobox]")
  end

  test "SimpleFilters joins the host's attributes to its own and keeps the box's" do
    input = simple_filters

    assert_equal "q[name]", input[:name]
    assert_equal "text", input[:type]
    assert_equal "Ana", input[:value]
    assert_not_equal "hijack", input[:id]
    assert_equal "list", input[:"aria-autocomplete"]
    assert_equal "suggest", input[:"data-controller"]
    assert_equal "keydown->suggest#move", input[:"data-action"]
    assert_equal "", input[:"data-1p-ignore"]
    assert_includes input[:class].split, "input"
    assert_includes input[:class].split, "host-box"
  end

  test "the Filters search keeps its own action before the host's" do
    input = filters_panel

    assert_equal "q[name]", input[:name]
    assert_equal "text", input[:type]
    assert_equal "input->filters#toggleSearchClear keydown->suggest#move", input[:"data-action"]
    assert_equal "searchInput", input[:"data-filters-target"]
    assert_equal "input", input[:"data-suggest-target"]
    assert_includes input[:class].split, "host-box"
  end
end
