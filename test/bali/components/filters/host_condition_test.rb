# frozen_string_literal: true

require "test_helper"

# #1684: the panel marks the attribute the host applies, and paints AND where a URL said OR.
class BaliFiltersHostConditionTest < ComponentTestCase
  class HostConditionForm < Bali::FilterForm
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama] ]
    filter_attribute :pending_for, type: :select, ransack: false, options: [ %w[Ana 7] ]
  end

  def render_panel(q)
    form = HostConditionForm.new(Movie.all, ActionController::Parameters.new(q: q))
    render_inline(Bali::Filters::Component.new(url: "/movies", available_attributes: form.available_attributes,
                                               filter_form: form, popover: false))
  end

  test "the option of a host attribute carries the mark the panel locks on" do
    render_panel({})

    assert_selector "option[value=pending_for][data-host]", visible: :all
    assert_no_selector "option[value=genre][data-host]", visible: :all
  end

  test "an applied host condition paints every combinator as AND" do
    render_panel(m: "or", g: { "0" => { m: "or", genre_eq: "Drama", pending_for_eq: "7" },
                               "1" => { m: "and", genre_eq: "Drama" } })

    assert_selector "input[name='q[m]'][value=and]", visible: :all
    assert_no_selector "[data-combinator=or][aria-pressed=true]"
  end
end
