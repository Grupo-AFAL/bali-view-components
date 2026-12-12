# frozen_string_literal: true

require "test_helper"

# State written under keys the form has since stopped declaring: the filter memory, a saved view
# and a bookmark outlive every rename and every retirement in the host's form.
class BaliFilterFormRetiredKeysTest < ActiveSupport::TestCase
  # Before: the flat attribute a bare link (`?q[indie_only]=1`) filtered by.
  class BeforeFilterForm < Bali::FilterForm
    attribute :indie_only
    attribute :name_cont
  end

  # After: the same listing, `indie_only` retired.
  class AfterFilterForm < Bali::FilterForm
    attribute :name_cont
  end

  View = Struct.new(:id, :name, :payload)

  Store = Struct.new(:view) do
    def list = [ view ]
    def find(_id) = view
  end

  def setup
    studio = Tenant.create!(name: "Acme")
    @ana = Movie.create!(name: "Ana", genre: "Drama", studio: studio)
    @bob = Movie.create!(name: "Bob", genre: "Action", studio: studio)
    @original_cache = Rails.cache
    Rails.cache = ActiveSupport::Cache::MemoryStore.new
  end

  def teardown
    Rails.cache = @original_cache
  end

  def params(hash = {}) = ActionController::Parameters.new(hash)

  # #1701: written by the form that declared it, restored by the one that no longer does.
  test "a remembered flat attribute the form no longer declares is no filter" do
    BeforeFilterForm.new(Movie.all, params(q: { indie_only: "1", name_cont: "An" }), storage_id: "movies")
    Rails.cache.write(AfterFilterForm.new(Movie.all, params, storage_id: "movies").cache_key,
                      Rails.cache.read(BeforeFilterForm.new(Movie.all, params, storage_id: "movies").cache_key))

    restored = nil
    assert_nothing_raised { restored = AfterFilterForm.new(Movie.all, params, storage_id: "movies", persist_enabled: true) }
    assert_equal({ "name_cont" => "An" }, restored.active_filters)
    assert_equal [ @ana ], restored.result.to_a
  end

  # The search box's clear button restores the memory through its own branch.
  test "clearing the search restores the memory without the retired attribute" do
    Rails.cache.write(AfterFilterForm.new(Movie.all, params, storage_id: "movies").cache_key,
                      { attributes: { "indie_only" => "1", "name_cont" => "Bo" }, search_value: "x" })

    restored = nil
    assert_nothing_raised do
      restored = AfterFilterForm.new(Movie.all, params(clear_search: "1"), storage_id: "movies", persist_enabled: true)
    end
    assert_equal [ @bob ], restored.result.to_a
  end

  # #1608: `genre` was offered under `category` and `name` was filtered as `title`.
  class RenamedFilterForm < Bali::FilterForm
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama], %w[Action Action] ], formerly: :category
    filter_attribute :name, type: :select, simple: true, advanced: false,
                            options: [ %w[Ana Ana], %w[Bob Bob] ], formerly: %i[title]
  end

  # The same rename declared where afal-apps' TDFlow::InitiativesFilterForm declares its panel.
  class RenamedOverrideFilterForm < Bali::FilterForm
    def available_attributes
      [ { key: :genre, type: :select, options: [ %w[Drama Drama] ], formerly: %i[category] } ]
    end
  end

  OLD_PANEL = { "0" => { "category_eq" => "Drama" } }.freeze
  OLD_SIMPLE = { "title_eq" => "Ana" }.freeze

  def renamed(params = {}, **options) = RenamedFilterForm.new(Movie.all, params(params), **options)

  def assert_narrowed_by_the_current_keys(form)
    assert_equal [ @ana ], form.result.to_a
    assert_equal [ "genre" ], form.filter_groups.flat_map { |group| group[:conditions].pluck(:attribute) }
    assert_equal({ "name_eq" => "Ana" }, form.active_simple_filters)
  end

  test "a bookmark on the keys a filter was declared under before still narrows the listing" do
    assert_narrowed_by_the_current_keys renamed({ q: OLD_SIMPLE.merge("g" => OLD_PANEL) })
  end

  test "a saved view on them applies, and reads as unmodified" do
    view = View.new(1, "Dramas", { "groupings" => OLD_PANEL, "simple_filters" => OLD_SIMPLE })
    form = renamed({ saved_view: "1" }, saved_views_store: Store.new(view))

    assert_narrowed_by_the_current_keys form
    assert form.view_matches_current_state?(view)
    assert_not form.saved_view_dirty?
  end

  test "the filter memory written under them is restored under the current ones" do
    form = renamed(storage_id: "movies")
    Rails.cache.write(form.cache_key, { attributes: {}, groupings: OLD_PANEL, simple_filters: OLD_SIMPLE })

    assert_narrowed_by_the_current_keys renamed(storage_id: "movies", persist_enabled: true)
  end

  test "a rename declared in an available_attributes override applies too" do
    form = RenamedOverrideFilterForm.new(Movie.all, params(q: { g: OLD_PANEL }))

    assert_equal [ @ana ], form.result.to_a
  end

  test "the current key wins over a former one in the same request" do
    form = renamed({ q: { "name_eq" => "Ana", "title_eq" => "Bob" } })

    assert_equal({ "name_eq" => "Ana" }, form.active_simple_filters)
  end
end
