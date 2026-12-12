# frozen_string_literal: true

require "test_helper"

class BaliInboxItemTest < ActiveSupport::TestCase
  def item(due_at) = Bali::Inbox::Item.new(kind: :task, record: Object.new, title: "Review", due_at:)

  test "a date and a time at the end of its day are all day" do
    assert_predicate item(Date.new(2026, 11, 11)), :all_day?
    assert_predicate item(Time.zone.local(2026, 11, 11).end_of_day), :all_day?
    assert_predicate item(Time.zone.local(2026, 11, 11, 23, 59, 59)), :all_day?, "as a column without fractions keeps it"
  end

  test "a time inside its day, or no due date, is not all day" do
    assert_not_predicate item(Time.zone.local(2026, 11, 11, 18)), :all_day?
    assert_not_predicate item(nil), :all_day?
  end
end
