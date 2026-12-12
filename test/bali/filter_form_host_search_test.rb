# frozen_string_literal: true

require "test_helper"

# #1684 and #1733: a quick search the host applies with its own rule, word by word or
# accent-insensitive, which Ransack's `_cont` cannot say.
class BaliFilterFormHostSearchTest < ActiveSupport::TestCase
  class HostSearchForm < Bali::FilterForm
    search_fields :name, :genre, ransack: false
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama] ]

    def result(...)
      search_value.present? ? super.where("name LIKE ?", "%#{search_value.split.first}%") : super
    end
  end

  class UndeclaredHostSearchForm < Bali::FilterForm
    search_fields :name, ransack: false
  end

  def setup
    @original_cache = Rails.cache
    Rails.cache = ActiveSupport::Cache::MemoryStore.new
    studio = Tenant.create!(name: "Acme")
    @ana = Movie.create!(name: "Ana", genre: "Drama", studio: studio)
    @bob = Movie.create!(name: "Bob", genre: "Drama", studio: studio)
  end

  def teardown
    Rails.cache = @original_cache
  end

  def form(form_class = HostSearchForm, q = {}, **options)
    form_class.new(Movie.all, ActionController::Parameters.new(q: q), **options)
  end

  test "the box travels under its fields, with no predicate" do
    assert_equal "q[name_or_genre]", form.search_config.then { |config| Bali::SearchConfig.new(**config).param_name }
    assert_equal "Ana zzz", form(HostSearchForm, { "name_or_genre" => "Ana zzz" }).search_value
  end

  test "Ransack never sees it, and the host's rule is what filters" do
    host = form(HostSearchForm, { "name_or_genre" => "Ana zzz" })

    assert_not host.ransack_params.key?("name_or_genre")
    assert_equal [ @ana ], host.result.to_a
  end

  test "a form that declares no attribute keeps it from Ransack too" do
    host = form(UndeclaredHostSearchForm, { "name" => "zzz" })

    assert_not host.ransack_params.key?("name")
    assert_no_match(/zzz/, host.result.to_sql)
  end

  test "it counts and draws as the search always did" do
    host = form(HostSearchForm, { "name_or_genre" => "Ana" })

    assert_equal({ "name_or_genre" => "Ana" }, host.active_filters)
    assert_equal 1, host.active_filters_count
  end

  test "a bookmark from before ransack: false reads as the term" do
    host = form(HostSearchForm, { Bali::RansackParamName.predicate(%i[name genre]) => "Ana" })

    assert_equal "Ana", host.search_value
    assert_equal [ @ana ], host.result.to_a
  end

  test "the filter memory keeps the term and clear_search drops it" do
    form(HostSearchForm, { "name_or_genre" => "Ana" }, storage_id: "movies")

    restored = HostSearchForm.new(Movie.all, ActionController::Parameters.new, storage_id: "movies", persist_enabled: true)
    assert_equal "Ana", restored.search_value

    cleared = HostSearchForm.new(Movie.all, ActionController::Parameters.new(clear_search: "true"),
                                 storage_id: "movies", persist_enabled: true)
    assert_nil cleared.search_value
  end

  test "a saved view carries the term under search_value" do
    assert_equal "Ana", form(HostSearchForm, { "name_or_genre" => "Ana" }).current_view_payload["search_value"]
  end

  test "Ransack's own keys are not a name for the box" do
    error = assert_raises(ArgumentError) { Class.new(Bali::FilterForm) { search_fields :s, ransack: false } }
    assert_match(/q\[s\] is Ransack's own/, error.message)
  end
end
