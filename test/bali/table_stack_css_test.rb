# frozen_string_literal: true

require "test_helper"

# `Table(stack_below:)` is a pair of classes on the `<table>` that two sheets answer:
# table/index.css lays the rows out as blocks and bali/utilities.css closes up the cells daisyUI
# pads as columns, while the Tailwind half (`max-sm:block`) turns the `<table>` itself into a
# block. A breakpoint added on one side only renders a table that stacks halfway.
class BaliTableStackCssTest < ActiveSupport::TestCase
  SHEET = Bali::Engine.root.join("app/components/bali/table/index.css")
  UTILITIES = Bali::Engine.root.join("app/assets/stylesheets/bali/utilities.css")
  COMPONENTS_CSS = Bali::Engine.root.join("app/assets/stylesheets/bali/components.css")

  def test_both_sheets_answer_every_breakpoint_the_component_emits
    Bali::Table::Component::STACK_BELOW_CLASSES.each do |breakpoint, classes|
      stack_class, display_class = classes.split

      assert_equal("max-#{breakpoint}:block", display_class)
      assert_match(/^\.#{stack_class} \{\n  @variant max-#{breakpoint} \{/, SHEET.read)
      assert_includes(UTILITIES.read, ":where(.#{stack_class} > :is(thead, tbody, tfoot) > tr > *) {\n" \
                                      "    @variant max-#{breakpoint} { padding-block")
    end
  end

  # The guide promises twenty labelled columns: one rule per position.
  def test_the_sheet_labels_the_first_twenty_positions
    positions = SHEET.read.scan(/:nth-child\((\d+)\) \{ --bali-table-cell-label: var\(--bali-table-label-(\d+)\); \}/)

    assert_equal((1..20).map { |n| [ n.to_s, n.to_s ] }, positions)
  end

  # Unlayered, the `display: block` would beat what hides a cell: a host's `hidden` or
  # `max-sm:hidden` utility.
  def test_the_sheet_is_imported_layered
    assert_includes(COMPONENTS_CSS.read,
                    '@import "../../../components/bali/table/index.css" layer(components);')
  end
end
