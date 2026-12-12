# frozen_string_literal: true

require "test_helper"

# #1671. "Genre is not Drama" left out the movies with no genre: SQL's `!=`, `NOT IN` and
# `NOT LIKE` answer NULL there, on SQLite and on Postgres, and NULL is not true.
class BaliFilterFormNegationsIncludeEmptyTest < ActiveSupport::TestCase
  class SelectFilterForm < Bali::FilterForm
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama], %w[Action Action] ]
    filter_attribute :name, type: :text
    filter_attribute :budget, type: :number
    filter_attribute :created_at, type: :datetime
    filter_attribute :studio_name, type: :text
    filter_attribute :budget_band, type: :select, options: [ %w[Indie indie], %w[Mid mid] ]
    filter_attribute :genre_or_name, type: :text
    filter_attribute :status, type: :select, simple: true, advanced: false, predicate: :not_eq,
                     options: [ %w[Draft draft], %w[Done done] ]
  end

  class TextFilterForm < Bali::FilterForm
    filter_attribute :genre, type: :text
  end

  class NullableFilterForm < Bali::FilterForm
    filter_attribute :genre, type: :select, nullable: true, options: [ %w[Drama Drama] ]
  end

  def setup
    @studio = Tenant.create!(name: "Acme")
    @drama = Movie.create!(name: "Ana", genre: "Drama", budget: 3, studio: @studio)
    @action = Movie.create!(name: "Bob", genre: "Action", budget: 9, studio: @studio)
    @unknown = Movie.create!(name: "Cy", genre: nil, budget: nil, studio: @studio)
    Rails.cache.clear
  end

  def result(form_class, **group)
    form_class.new(Movie.all, ActionController::Parameters.new(q: { g: { "0" => { m: "and", **group } } }))
              .result.order(:name).to_a
  end

  def text(predicate) = Bali::RansackParamName.text_predicate(predicate)

  test "is not keeps the rows with no value" do
    assert_equal [ @action, @unknown ], result(SelectFilterForm, genre_not_eq: "Drama")
  end

  test "is not any of too" do
    assert_equal [ @action, @unknown ], result(SelectFilterForm, genre_not_in: [ "Drama" ])
  end

  test "and the text negations" do
    { "not_cont" => "ram", "not_start" => "Dra", "not_end" => "ama" }.each do |predicate, value|
      assert_equal [ @action, @unknown ], result(TextFilterForm, "genre_#{text(predicate)}": value), predicate
    end
  end

  test "and a number" do
    assert_equal [ @action, @unknown ], result(SelectFilterForm, budget_not_eq: "3")
  end

  test "inside an OR group the rest of the group still widens" do
    assert_equal [ @drama, @action, @unknown ], result(SelectFilterForm, m: "or", genre_not_eq: "Drama", name_eq: "Ana")
  end

  test "the condition it pairs with still narrows" do
    assert_equal [ @unknown ], result(SelectFilterForm, genre_not_eq: "Drama", name_eq: "Cy")
  end

  test "a movie with no studio is not studio Acme" do
    sql = SelectFilterForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", studio_name_not_eq: "Acme" } } }
    )).result.to_sql

    assert_match(/"tenants"\."name" != 'Acme' OR "tenants"\."name" IS NULL/, sql)
  end

  # budget_band is a CASE with an ELSE, never NULL: the rows cannot tell, the SQL can.
  test "a ransacker takes its IS NULL too" do
    sql = SelectFilterForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", budget_band_not_eq: "mid" } } }
    )).result.to_sql

    assert_match(/!= 'mid' OR CASE .* END IS NULL/, sql)
  end

  test "a negation with no value is no condition, and no IS NULL" do
    assert_equal [ @drama, @action, @unknown ], result(SelectFilterForm, genre_not_eq: "")
    assert_equal [ @drama, @action, @unknown ], result(SelectFilterForm, genre_not_in: [ "" ])
    assert_empty SelectFilterForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", genre_not_eq: "" } } }
    )).filter_groups
  end

  # The browser's half of this contract is condition_controller.js#selectedValues, covered in
  # filters-condition-controller.cy.js.
  test "a value of only spaces is no value either" do
    assert_equal [ @drama, @action, @unknown ], result(SelectFilterForm, genre_not_eq: "  ")
    assert_empty SelectFilterForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", "name_#{text('cont')}": "  " } } }
    )).filter_groups
  end

  test "an _or_ attribute keeps SQL's reading" do
    assert_equal [ @drama, @action ], result(SelectFilterForm, "genre_or_name_#{text('not_cont')}": "Cy")
  end

  test "a timestamp's whole-day is not keeps its own OR, now with the empty rows" do
    sql = SelectFilterForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", created_at_not_eq: Date.current.to_s } } }
    )).result.to_sql

    assert_match(/"movies"\."created_at" < .* OR "movies"\."created_at" > .* OR "movies"\."created_at" IS NULL/, sql)
  end

  test "is not empty is no negation of a value, and asks for the rows that have one" do
    assert_equal [ @drama, @action ], result(NullableFilterForm, genre_not_null: "1")
  end

  test "a simple filter's negation keeps SQL's reading" do
    form = SelectFilterForm.new(Movie.all, ActionController::Parameters.new(q: { status_not_eq: "done" }))

    assert_no_match(/IS NULL/, form.result.to_sql)
  end

  test "the pills, the payload and the URL keep the condition as it was written" do
    form = SelectFilterForm.new(Movie.all, ActionController::Parameters.new(q: { g: { "0" => { m: "and", genre_not_eq: "Drama" } } }))

    assert_equal({ "0" => { "genre_not_eq" => "Drama", "m" => "and" } }, form.ransack_params[:g])
    assert_equal [ { attribute: "genre", operator: "not_eq", value: "Drama" } ], form.filter_groups.first[:conditions]
  end
end
