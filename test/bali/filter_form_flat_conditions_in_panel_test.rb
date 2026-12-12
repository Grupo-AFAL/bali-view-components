# frozen_string_literal: true

require "test_helper"

# #1699. A link with a flat condition (`?q[genre_eq]=Drama`) filters through the simple filter
# that permits the key, but a listing that paints the panel drew an empty row over it, its badge
# said nothing, and Apply sent that empty row: the listing came back whole.
class BaliFilterFormFlatConditionsInPanelTest < ViewComponent::TestCase
  # afal-apps' Finance::Terminals::RestaurantsFilterForm: every attribute `simple: true` so its
  # flat key is permitted, painted with the panel only.
  class LinkedFilterForm < Bali::FilterForm
    filter_attribute :genre, type: :select, simple: true, options: [ %w[Drama Drama], %w[Action Action] ]
    filter_attribute :budget, type: :number, simple: true
    filter_attribute :name, type: :text
    filter_attribute :status, type: :select, simple: true, advanced: false,
                     options: [ %w[Draft draft], %w[Done done] ]
  end

  def setup
    studio = Tenant.create!(name: "Acme")
    @drama = Movie.create!(name: "Ana", genre: "Drama", status: :done, budget: 3, studio: studio)
    @action = Movie.create!(name: "Bob", genre: "Action", status: :draft, budget: 9, studio: studio)
    Rails.cache.clear
  end

  def form(q = {})
    LinkedFilterForm.new(Movie.all, ActionController::Parameters.new(q: q))
  end

  # `i_cont` under ransack 6, `cont` under 5: Bali writes and reads only the one it runs on.
  def contains = Bali::RansackParamName.text_predicate("cont")

  def panel(form, **options)
    render_inline(Bali::DataTable::Component.new(url: "/movies", filter_form: form)) do |table|
      table.with_filters_panel(**options)
    end
  end

  test "the panel draws a flat condition it can write, as one more AND group" do
    assert_equal [ { combinator: "and", conditions: [ { attribute: "genre", operator: "eq", value: "Drama" } ] } ],
                 form(genre_eq: "Drama").panel_filter_groups
  end

  test "it is drawn, not applied twice nor counted twice" do
    linked = form(genre_eq: "Drama")

    assert_empty linked.filter_groups
    assert_equal 1, linked.active_filters_count
    assert_equal [ @drama ], linked.result.to_a
  end

  test "a range of a number filter folds into its between" do
    assert_equal [ { attribute: "budget", operator: "between", value: { start: "1", end: "5" } } ],
                 form(budget_gteq: "1", budget_lteq: "5").panel_filter_groups.last[:conditions]
  end

  test "after the panel's own groups, which stay first" do
    groups = form(genre_eq: "Drama", g: { "0" => { m: "and", "name_#{contains}": "a" } }).panel_filter_groups

    assert_equal [ [ "name", contains ], %w[genre eq] ], groups.map { |g| g[:conditions].first.values_at(:attribute, :operator) }
  end

  test "under an OR between groups nothing folds: it would change the query" do
    linked = form(genre_eq: "Drama", m: "or", g: { "0" => { m: "and", "name_#{contains}": "a" } })

    assert_equal 1, linked.panel_filter_groups.size
    assert_equal({ "genre_eq" => "Drama" }, linked.flat_filters_outside_panel)
  end

  test "what the panel cannot draw is left for the panel to re-emit" do
    linked = form(genre_eq: "Drama", status_eq: "done")

    assert_equal({ "status_eq" => "done" }, linked.flat_filters_outside_panel)
  end

  test "the panel paints the condition and counts it" do
    panel(form(genre_eq: "Drama"))

    assert_selector "[data-filters-target='dropdown'] > button .badge", text: "1"
    assert_selector "[data-filters-target='form'] select[data-condition-target='attribute'] option[selected][value='genre']"
    assert_selector "[data-filters-target='form'] select[name='q[g][0][genre_eq]'] option[selected][value='Drama']"
  end

  test "Apply sends what the panel does not draw along" do
    panel(form(genre_eq: "Drama", status_eq: "done"))

    assert_selector "[data-filters-target='form'] input[type='hidden'][name='q[status_eq]'][value='done']", visible: :all
    assert_no_selector "[data-filters-target='form'] input[name='q[genre_eq]']", visible: :all
  end

  # gobierno-corporativo's AiAccessPoliciesFilterForm paints the simple row too, and hands the
  # panel what that row draws through `preserved_params:`.
  test "a flat filter the host already hands the panel stays as it is" do
    panel(form(genre_eq: "Drama"), preserved_params: { "q[genre_eq]" => "Drama" })

    assert_no_selector "[data-filters-target='dropdown'] > button .badge"
    assert_selector "[data-filters-target='form'] input[type='hidden'][name='q[genre_eq]']", count: 1, visible: :all
  end

  # A boolean `attribute` hands the fold Ruby's `false`, not the "false" the panel writes.
  class BooleanLinkedFilterForm < Bali::FilterForm
    search_fields :name
    filter_attribute :indie, type: :boolean
    attribute :indie_eq, :boolean
  end

  test "a boolean's false folded into the panel is counted and travels with the search" do
    panel(BooleanLinkedFilterForm.new(Movie.all, ActionController::Parameters.new(q: { indie_eq: "false" })))

    assert_selector "[data-filters-target='form'] select[name='q[g][0][indie_eq]'] option[selected][value='false']"
    assert_selector "[data-filters-target='dropdown'] > button .badge", text: "1"
    assert_selector "[data-filters-target='searchForm'] input[type='hidden'][name='q[g][0][indie_eq]'][value='false']",
                    visible: :all
  end

  # Outside DataTable the keys are known when the panel is built.
  test "drawn_elsewhere also takes the keys themselves" do
    render_inline(Bali::Filters::Component.new(url: "/movies", available_attributes: LinkedFilterForm.new(Movie.all).available_attributes,
                                               filter_form: form(genre_eq: "Drama"), drawn_elsewhere: %w[genre_eq]))

    assert_no_selector "[data-filters-target='form'] select[data-condition-target='attribute'] option[selected][value='genre']"
    assert_selector "[data-filters-target='form'] input[type='hidden'][name='q[genre_eq]'][value='Drama']", visible: :all
  end

  # A page that paints the simple row too: that row draws the condition, so the panel neither
  # draws it nor counts it, and re-emits it hidden so Apply keeps it flat for the row.
  [ %i[simple_filters filters_panel], %i[filters_panel simple_filters] ].each do |order|
    test "with the simple row painted, #{order.join(' then ')}, the row draws it and the panel keeps it hidden" do
      render_inline(Bali::DataTable::Component.new(url: "/movies", filter_form: form(genre_eq: "Drama"))) do |table|
        order.each { |slot| table.public_send(:"with_#{slot}") }
      end

      assert_no_selector "[data-filters-target='form'] select[data-condition-target='attribute'] option[selected][value='genre']"
      assert_no_selector "[data-filters-target='dropdown'] > button .badge"
      assert_selector "[data-filters-target='form'] input[type='hidden'][name='q[genre_eq]'][value='Drama']", visible: :all
    end
  end
end
