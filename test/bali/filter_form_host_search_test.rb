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

  # The old predicate, declared as an attribute: what a form that searched through Ransack carries.
  class DeclaredPredicateForm < HostSearchForm
    attribute Bali::RansackParamName.predicate(%i[name genre]).to_sym
  end

  test "a declared old predicate reads as the term and reaches Ransack through no other door" do
    predicate = Bali::RansackParamName.predicate(%i[name genre])
    host = form(DeclaredPredicateForm, { predicate => "Ana zzz" })

    assert_equal "Ana zzz", host.search_value
    assert_nil host.ransack_params[predicate]
    assert_equal [ @ana ], host.result.to_a
    assert_equal({ "name_or_genre" => "Ana zzz" }, host.active_filters)
    assert_nil host.current_view_payload["attributes"]&.dig(predicate)
  end

  View = Struct.new(:id, :name, :payload)

  Store = Struct.new(:view) do
    def list = [ view ]
    def find(_id) = view
  end

  # What `current_view_payload` saved while the box still went through Ransack: the old predicate
  # among the attributes, beside the term.
  test "a view saved before ransack: false reads as applied, not modified" do
    predicate = Bali::RansackParamName.predicate(%i[name genre])
    view = View.new(1, "Ana", { "attributes" => { predicate => "Ana" }, "search_value" => "Ana" })
    ransack_form = Class.new(Bali::FilterForm) do
      search_fields :name, :genre
      attribute predicate.to_sym
    end

    missed = {
      "the predicate undeclared" => HostSearchForm,
      "the predicate declared" => DeclaredPredicateForm
    }.reject do |_label, form_class|
      form_class.new(Movie.all, ActionController::Parameters.new(saved_view: "1"), saved_views_store: Store.new(view))
                .view_matches_current_state?(view)
    end

    assert_empty missed.keys
    assert form(ransack_form, { predicate => "Ana" }).view_matches_current_state?(view), "a form that still searches through Ransack"
    refute form(ransack_form, { predicate => "Bob" }).view_matches_current_state?(view), "another term"
  end

  test "a box named like a key the form reads raises, declared in either order" do
    shapes = {
      "date range after" => proc do
        search_fields :created_at, ransack: false
        filter_attribute :created_at, type: :date, input: :date_range, simple: true, advanced: false
      end,
      "date range before" => proc do
        filter_attribute :created_at, type: :date, input: :date_range, simple: true, advanced: false
        search_fields :created_at, ransack: false
      end,
      "attribute" => proc do
        search_fields :name, ransack: false
        attribute :name
      end,
      "simple filter" => proc do
        filter_attribute :genre, type: :select, simple: true, advanced: false, options: [ %w[Drama Drama] ]
        search_fields :genre_eq, ransack: false
      end,
      "simple filter under the old predicate" => proc do
        search_fields :name, :genre, ransack: false
        filter_attribute :name_or_genre, type: :select, simple: true, advanced: false, options: [ %w[Ana Ana] ],
                                         predicate: Bali::RansackParamName.text_predicate("cont").to_sym
      end
    }

    assert_empty box_collisions_missed(shapes.transform_values { |body| -> { form(Class.new(Bali::FilterForm, &body)) } })
  end

  # `s`, `g` and `m` are only reachable here through the instance's `search_fields:`: the class
  # DSL refuses them first, with its own message.
  test "a box named like a key raises from the instance options and a subclass too" do
    host_box = Class.new(Bali::FilterForm) { search_fields :term, ransack: false }
    inherited = Class.new(Class.new(Bali::FilterForm) { attribute :name }) { search_fields :name, ransack: false }

    assert_empty box_collisions_missed(
      "instance" => -> { form(host_box, {}, search_fields: %i[created_at], simple_filters: [ { attribute: :created_at, type: :date_range } ]) },
      "Ransack's sort, s" => -> { form(host_box, {}, search_fields: %i[s]) },
      "Ransack's groupings, g" => -> { form(host_box, {}, search_fields: %i[g]) },
      "Ransack's combinator, m" => -> { form(host_box, {}, search_fields: %i[m]) },
      "subclass" => -> { form(inherited) }
    )
    assert_nothing_raised { form(host_box, { "term" => "Ana" }) }
  end

  private

  # The labels whose form was built without the collision error, every case run.
  def box_collisions_missed(cases)
    cases.filter_map do |label, build|
      build.call
      label
    rescue ArgumentError => e
      label unless e.message.match?(/search box's q\[\w+\] is also a key the form reads/)
    end
  end
end
