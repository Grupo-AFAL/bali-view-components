# frozen_string_literal: true

require "test_helper"

# #1684: a panel condition the host applies, on something Ransack cannot express.
class BaliFilterFormHostConditionsTest < ActiveSupport::TestCase
  class HostConditionForm < Bali::FilterForm
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama], %w[Action Action] ]
    filter_attribute :pending_for, type: :select, ransack: false, operators: %i[eq], options: [ %w[Ana 7], %w[Bob 9] ]
    filter_attribute :mentions, type: :text, ransack: false

    def result(...)
      host_conditions.reduce(super) do |relation, condition|
        condition[:attribute] == "pending_for" ? relation.where(budget: condition[:value].to_i) : relation
      end
    end
  end

  class FlatHostForm < Bali::FilterForm
    attribute :pending_for_eq, :string
    filter_attribute :genre, type: :select, options: [ %w[Drama Drama] ]
    filter_attribute :pending_for, type: :select, ransack: false, options: [ %w[Ana 7] ]
  end

  class TypedHostForm < Bali::FilterForm
    filter_attribute :reviewed_on, type: :date, ransack: false
    filter_attribute :score, type: :number, ransack: false
    filter_attribute :flagged, type: :boolean, ransack: false
  end

  def setup
    studio = Tenant.create!(name: "Acme")
    @seven = Movie.create!(name: "Ana", genre: "Drama", budget: 7, studio: studio)
    @nine = Movie.create!(name: "Bob", genre: "Action", budget: 9, studio: studio)
  end

  def form(groups, m: nil)
    q = { g: groups.each_with_index.to_h { |group, index| [ index.to_s, group ] } }
    q[:m] = m if m
    HostConditionForm.new(Movie.all, ActionController::Parameters.new(q: q))
  end

  test "the host gets the condition and Ransack does not" do
    host = form([ { m: "and", genre_eq: "Drama", pending_for_eq: "7" } ])

    assert_equal [ { attribute: "pending_for", operator: "eq", value: "7" } ], host.host_conditions
    assert_equal({ "0" => { "genre_eq" => "Drama", "m" => "and" } }, host.ransack_params[:g])
    assert_equal [ @seven ], host.result.to_a
  end

  test "it draws, counts and saves as any condition" do
    host = form([ { m: "and", pending_for_eq: "7" } ])

    assert_equal [ { attribute: "pending_for", operator: "eq", value: "7" } ], host.filter_groups.first[:conditions]
    assert_equal 1, host.active_filters_count
    assert_equal({ "0" => { "pending_for_eq" => "7", "m" => "and" } }, host.current_view_payload["groupings"])
  end

  test "a group left with only host conditions does not reach Ransack" do
    host = form([ { m: "and", "mentions_#{Bali::RansackParamName.text_predicate('cont')}": "budget" } ])

    assert_nil host.ransack_params[:g]
    assert_equal [ @seven, @nine ], host.result.order(:name).to_a
  end

  test "beside a host condition every or is an and" do
    host = form([ { m: "or", genre_eq: "Drama", pending_for_eq: "9" }, { m: "and", genre_eq: "Action" } ], m: "or")

    assert_equal "and", host.applied_combinator
    assert_equal %w[and and], host.filter_groups.map { |group| group[:combinator] }
    assert_equal "and", host.ransack_params[:m]
  end

  test "with no host condition the or stays" do
    host = form([ { m: "or", genre_eq: "Drama", genre_not_eq: "Action" } ], m: "or")

    assert_equal "or", host.applied_combinator
    assert_equal "or", host.filter_groups.first[:combinator]
  end

  test "a select value outside its options is no condition" do
    host = form([ { m: "and", pending_for_eq: "1 OR 1=1" } ])

    assert_empty host.host_conditions
    assert_equal 0, host.active_filters_count
  end

  test "the panel marks the attribute the host applies" do
    marked = HostConditionForm.new(Movie.all, ActionController::Parameters.new).available_attributes.select { |attribute| attribute[:host] }

    assert_equal %i[pending_for mentions], marked.pluck(:key)
  end

  test "a flat key on a declared attribute goes to the host, not to Ransack" do
    host = FlatHostForm.new(Movie.all, ActionController::Parameters.new(
      q: { pending_for_eq: "7", g: { "0" => { m: "or", genre_eq: "Drama", genre_not_eq: "Drama" } } }
    ))

    assert_equal [ { attribute: "pending_for", operator: "eq", value: "7" } ], host.host_conditions
    assert_not host.ransack_params.key?("pending_for_eq")
    assert_equal "and", host.filter_groups.first[:combinator]
  end

  test "a date between, a number and a boolean reach the host without touching a column" do
    host = TypedHostForm.new(Movie.all, ActionController::Parameters.new(q: { g: { "0" => {
      m: "and", reviewed_on_gteq: "2026-01-01", reviewed_on_lteq: "2026-01-31", score_gt: "3", flagged_eq: "true"
    } } }))

    assert_equal [ %w[reviewed_on between], %w[score gt], %w[flagged eq] ], host.host_conditions.map { |c| c.values_at(:attribute, :operator) }
    assert_equal 3, host.filter_groups.first[:conditions].size
    assert_equal 3, host.active_filter_details.size
    assert_nil host.ransack_params[:g]
    assert_no_match(/reviewed_on|score|flagged/, host.result.to_sql)
    assert_nothing_raised do
      ApplicationController.render(Bali::Filters::Component.new(url: "/movies", filter_form: host,
                                                                 available_attributes: host.available_attributes), layout: false)
    end
  end

  # The guide's example: its `result` reads no operator, so the attribute offers only "is".
  test "an operator the rule does not read is no condition" do
    assert_empty form([ { m: "and", pending_for_not_eq: "7" } ]).host_conditions
  end

  class CostlyOptionsForm < Bali::FilterForm
    filter_attribute :genre, type: :select, options: -> { raise "options resolved" }
    filter_attribute :pending_for, type: :select, ransack: false, options: -> { raise "options resolved" }
  end

  test "a listing with no condition resolves no options: lambda" do
    costly = CostlyOptionsForm.new(Movie.all, ActionController::Parameters.new(q: { m: "or" }))

    assert_nothing_raised do
      costly.ransack_params
      costly.result.to_a
    end
  end

  class RebuiltAttributesForm < HostConditionForm
    def available_attributes = super.map { |attribute| attribute.except(:host) }
  end

  test "a form that rebuilds available_attributes without host: still keeps it from Ransack" do
    rebuilt = RebuiltAttributesForm.new(Movie.all, ActionController::Parameters.new(
      q: { g: { "0" => { m: "and", pending_for_eq: "7" } } }
    ))

    assert_nil rebuilt.ransack_params[:g]
  end

  test "a simple filter cannot be the host's" do
    error = assert_raises(ArgumentError) do
      Class.new(Bali::FilterForm) { filter_attribute :pending_for, type: :select, simple: true, ransack: false }
    end
    assert_match(/ransack: false` is for the panel/, error.message)
  end
end
