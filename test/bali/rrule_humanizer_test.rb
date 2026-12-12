# frozen_string_literal: true

require "test_helper"

class RruleHumanizerTest < ActiveSupport::TestCase
  # The same string recurrent_event_rule_form/index.js opens on that day in any browser zone.
  def test_a_date_alone_until_is_that_day
    rule = RRule::Rule.new("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270630")

    assert_includes rule.humanize(:es), "hasta el 30 de junio de 2027"
    assert_includes rule.humanize(:en), "until June 30, 2027"
  end

  def test_a_day_of_the_year_in_spanish
    assert_equal "cada año el 12 de agosto", RRule::Rule.new("FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=12").humanize(:es)
  end
end
