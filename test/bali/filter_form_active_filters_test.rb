# frozen_string_literal: true

require "test_helper"

class BaliFilterFormActiveFiltersTest < ActiveSupport::TestCase
  class FlagFilterForm < Bali::FilterForm
    attribute :indie_eq, :boolean
    filter_attribute :name, type: :text
  end

  def form(q) = FlagFilterForm.new(Movie.all, ActionController::Parameters.new(q: q))

  test "a boolean false is a filter: counted, and kept for the panel to resend" do
    flagged = form(indie_eq: "false")

    assert_equal({ "indie_eq" => false }, flagged.active_filters)
    assert_equal 1, flagged.active_filters_count
    assert_equal({ "indie_eq" => false }, flagged.flat_filters_outside_panel)
  end

  test "an attribute nobody set is no filter" do
    assert_empty form({}).active_filters
  end

  test "it is computed once" do
    flagged = form(indie_eq: "true")

    assert_same flagged.active_filters, flagged.active_filters
  end
end
