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
end
