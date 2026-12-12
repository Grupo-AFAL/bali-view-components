# frozen_string_literal: true

require "test_helper"

# #1611 — a due date with no hour is a day on the calendar, and is late by days of it: a pending
# due on the 11th and read on the 13th at 00:05 is two days late, not the one day that has passed
# since the 11th ended. The dummy's zone is Tijuana, west of UTC.
class BaliInboxHelperTest < ActionView::TestCase
  include Bali::InboxHelper

  Record = Struct.new(:id) { def to_gid_param = "gid-#{id}" }

  def due(due_at) = Bali::Inbox::Item.new(kind: :task, record: Record.new(1), title: "Interview", due_at: due_at)

  def test_a_date_is_late_by_calendar_days
    travel_to Time.zone.local(2026, 11, 13, 0, 5) do
      assert_equal "due 2 days ago", inbox_due_text(due(Date.new(2026, 11, 11)))
      assert_equal "due 12 days ago", inbox_due_text(due(Date.new(2026, 11, 1)))
    end
  end

  def test_the_day_before_reads_yesterday
    travel_to Time.zone.local(2026, 11, 13, 0, 5) do
      assert_equal "due yesterday", inbox_due_text(due(Date.new(2026, 11, 12)))
    end
  end

  # `due_on.end_of_day` is how afal-apps' providers pass a date; a datetime column keeps six digits
  # of its fraction.
  def test_the_end_of_a_day_is_a_date_too
    travel_to Time.zone.local(2026, 11, 13, 0, 5) do
      assert_equal "due 2 days ago", inbox_due_text(due(Date.new(2026, 11, 11).end_of_day))
      assert_equal "due 2 days ago", inbox_due_text(due(Date.new(2026, 11, 11).end_of_day.change(usec: 999_999)))
    end
  end

  def test_the_days_are_counted_in_the_apps_zone_not_in_utc
    # 20:00 on the 12th in Tijuana is already the 13th in UTC.
    travel_to Time.zone.local(2026, 11, 12, 20) do
      assert_equal "due yesterday", inbox_due_text(due(Date.new(2026, 11, 11)))
    end

    # 00:05 on the 13th in Tokyo is still the 12th in UTC.
    Time.use_zone("Asia/Tokyo") do
      travel_to Time.zone.local(2026, 11, 13, 0, 5) do
        assert_equal "due 2 days ago", inbox_due_text(due(Date.new(2026, 11, 11)))
      end
    end
  end

  def test_a_due_time_is_still_late_by_the_time_since_it
    travel_to Time.zone.local(2026, 11, 13, 15) do
      assert_equal "due about 6 hours ago", inbox_due_text(due(Time.zone.local(2026, 11, 13, 9)))
    end
  end

  # Without travel_to: the clock is weeks past `now`, and the time since the due time is counted
  # up to the `now` the caller passes, not up to the clock.
  def test_a_due_time_is_late_by_the_now_it_is_given
    now = Time.zone.local(2026, 11, 13, 15)

    assert_equal "due about 6 hours ago", inbox_due_text(due(Time.zone.local(2026, 11, 13, 9)), now)
  end

  def test_the_spanish_copy
    I18n.with_locale(:es) do
      travel_to Time.zone.local(2026, 11, 13, 0, 5) do
        assert_equal "venció hace 2 días", inbox_due_text(due(Date.new(2026, 11, 11)))
        assert_equal "venció ayer", inbox_due_text(due(Date.new(2026, 11, 12)))
      end
    end
  end

  # Rails ships `datetime.distance_in_words` in English only, and an app without rails-i18n read
  # «venció hace 1 day».
  def test_the_spanish_copy_of_a_due_time
    I18n.with_locale(:es) do
      now = Time.zone.local(2026, 11, 13, 15)

      assert_equal "venció hace 1 día", inbox_due_text(due(Time.zone.local(2026, 11, 12, 9)), now)
      assert_equal "venció hace alrededor de 6 horas", inbox_due_text(due(Time.zone.local(2026, 11, 13, 9)), now)
    end
  end
end
