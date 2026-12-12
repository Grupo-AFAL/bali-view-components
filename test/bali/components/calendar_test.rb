# frozen_string_literal: true

require "test_helper"

class BaliCalendarComponentTest < ComponentTestCase
  def setup
    @options = {}
  end

  private

  def component
    Bali::Calendar::Component.new(**@options)
  end

  def monday
    Date.current.prev_occurring(:monday)
  end

  def friday
    Date.current.prev_occurring(:friday)
  end

  def day_header(start_date, weekdays_only: false)
    Bali::Calendar::Header::Component.new(start_date: start_date, period: :day, weekdays_only: weekdays_only)
  end

  public

  def test_renders_calendar_component_with_the_full_week
    @options.merge!(start_date: "2020-01-01", weekdays_only: false)
    render_inline(component) do |c|
      c.with_header(period: c.period, start_date: "2020-01-01")
    end

    assert_selector(".calendar-component")

    assert_selector(".month-view")
    assert_selector("tr > th.text-center", text: "Monday")
    assert_selector("tr > th.text-center", text: "Friday")
    assert_selector("tr > th.text-center", text: "Saturday")
    assert_selector("tr > th.text-center", text: "Sunday")
    assert_selector(".header h3.text-2xl", text: "January 2020")
  end

  def test_renders_calendar_component_from_monday_to_friday
    @options.merge!(start_date: "2020-01-01", weekdays_only: true)
    render_inline(component)

    assert_selector(".calendar-component")

    assert_selector("tr > th.text-center", text: "Monday")
    assert_selector("tr > th.text-center", text: "Tuesday")
    assert_selector("tr > th.text-center", text: "Wednesday")
    assert_selector("tr > th.text-center", text: "Thursday")
    assert_selector("tr > th.text-center", text: "Friday")
    assert_no_selector("tr > th.text-center", text: "Saturday")
    assert_no_selector("tr > th.text-center", text: "Sunday")
  end

  def test_renders_the_calendar_component_hiding_the_calendar_view_options
    @options.merge!(start_date: "2020-01-01")
    render_inline(component) do |c|
      c.with_header(period: c.period, start_date: "2020-01-01", period_switch: false)
    end

    assert_selector(".calendar-component")

    assert_selector(".header h3.text-2xl", text: "January 2020")
    assert_no_selector(".header a.btn", text: "Week")
    assert_no_selector(".header a.btn", text: "Month")
  end

  def test_renders_the_calendar_component_with_week_view
    @options.merge!(start_date: "2020-01-01", period: :week)
    render_inline(component)

    assert_selector(".calendar-component")

    assert_selector(".week-view")
    assert_selector("tr > th.text-center", text: "Monday")
    assert_selector("tr > th.text-center", text: "Tuesday")
    assert_selector("tr > th.text-center", text: "Wednesday")
    assert_selector("tr > th.text-center", text: "Thursday")
    assert_selector("tr > th.text-center", text: "Friday")
    assert_selector("tr > th.text-center", text: "Saturday")
    assert_selector("tr > th.text-center", text: "Sunday")
  end

  # The week is the period, so a day of it in another month is not outside it: from Monday
  # November 30, 2026 the week drew December 1 to 6 faded, and from Wednesday December 2 it drew
  # November 30 faded.
  def test_the_week_view_fades_no_day_of_its_week
    %w[2026-11-30 2026-12-02].each do |start_date|
      @options.merge!(start_date: start_date, period: :week)
      render_inline(component)

      assert_selector(".week-view td.day", count: 7)
      assert_no_selector(".week-view td.prev-month")
      assert_no_selector(".week-view td.next-month")
    end
  end

  # November 2026 starts on a Sunday and ends on a Monday: its grid runs October 26 to December 6.
  def test_the_month_view_still_fades_the_days_of_other_months
    @options.merge!(start_date: "2026-11-01", period: :month)
    render_inline(component)

    assert_selector(".month-view td.prev-month", count: 6)
    assert_selector(".month-view td.next-month", count: 6)
  end

  # Every keyword was accepted and dropped, so `slot_urls:` for `slot_url:` drew the week without
  # its links and said nothing.
  def test_an_unknown_keyword_raises
    error = assert_raises(ArgumentError) { Bali::Calendar::Component.new(period: :week, slot_urls: ->(_) { }) }

    assert_match(/slot_urls/, error.message)
  end
  # #prev_day, #next_day

  def test_prev_day_with_weekends_returns_the_previous_day
    assert_equal(monday - 1.day, day_header(monday).prev_day)
  end

  def test_prev_day_weekdays_only_returns_the_previous_friday
    assert_equal(monday - 3.days, day_header(monday, weekdays_only: true).prev_day)
  end

  def test_prev_day_not_monday_returns_the_previous_day
    assert_equal(friday - 1.day, day_header(friday, weekdays_only: true).prev_day)
  end

  def test_next_day_with_weekends_returns_the_next_day
    assert_equal(friday + 1.day, day_header(friday).next_day)
  end

  def test_next_day_weekdays_only_returns_the_next_monday
    assert_equal(friday + 3.days, day_header(friday, weekdays_only: true).next_day)
  end

  def test_next_day_not_friday_returns_the_next_day
    assert_equal(monday + 1.day, day_header(monday, weekdays_only: true).next_day)
  end

  def test_weekdays_only_takes_a_weekend_day_to_the_next_monday_and_back_to_the_friday
    saturday = Date.parse("2020-03-07")

    assert_equal(Date.parse("2020-03-09"), day_header(saturday, weekdays_only: true).next_day)
    assert_equal(Date.parse("2020-03-06"), day_header(saturday + 1.day, weekdays_only: true).prev_day)
  end

  # #prev_start_date

  def test_prev_start_date_month_returns_first_date_of_last_month
    prev_date = Date.current
    render_inline(component) do |c|
      prev_date = c.with_header(start_date: "2020-03-03").prev_start_date
    end
    assert_equal(Date.parse("2020-02-01"), prev_date)
  end

  def test_prev_start_date_week_returns_first_date_of_previous_week
    prev_date = Date.current
    render_inline(component) do |c|
      prev_date = c.with_header(start_date: "2020-03-03", period: :week).prev_start_date
    end
    assert_equal(Date.parse("2020-02-24"), prev_date)
  end
  # #next_start_date

  def test_next_start_date_month_returns_first_date_of_next_month
    next_date = Date.current
    render_inline(component) do |c|
      next_date = c.with_header(start_date: "2020-03-03").next_start_date
    end
    assert_equal(Date.parse("2020-04-01"), next_date)
  end

  def test_next_start_date_week_returns_first_date_of_next_week
    next_date = Date.current
    render_inline(component) do |c|
      next_date = c.with_header(start_date: "2020-03-03", period: :week).next_start_date
    end
    assert_equal(Date.parse("2020-03-09"), next_date)
  end
  def test_day_header_arrows_step_one_day
    @options.merge!(start_date: "2020-03-05", period: :day)
    render_inline(component) { |c| c.with_header(route_path: "/events") }

    assert_selector(".header a[aria-label='Previous'][href='/events?period=day&start_time=2020-03-04']")
    assert_selector(".header a[aria-label='Next'][href='/events?period=day&start_time=2020-03-06']")
  end

  def test_day_header_disables_the_previous_arrow_on_min_date
    @options.merge!(start_date: "2020-03-05", period: :day)
    render_inline(component) { |c| c.with_header(route_path: "/events", min_date: "2020-03-05") }

    assert_selector(".header a[aria-label='Previous'][aria-disabled='true']")
  end

  def test_day_header_arrows_skip_the_weekend_under_weekdays_only
    @options.merge!(start_date: "2020-03-09", period: :day, weekdays_only: true)
    render_inline(component) { |c| c.with_header(route_path: "/events") }

    assert_selector(".header a[aria-label='Previous'][href='/events?period=day&start_time=2020-03-06']")
  end
  # #extra_params

  def test_extra_params_returns_params_for_going_back
    params = {}
    render_inline(component) do |c|
      params = c.with_header(start_date: "2020-02-02").extra_params(:prev)
    end
    assert_equal({ start_time: Date.parse("2020-01-01"), period: :month }, params)
  end

  def test_extra_params_returns_params_for_going_forward
    params = {}
    render_inline(component) do |c|
      params = c.with_header(start_date: "2020-02-02").extra_params(:next)
    end
    assert_equal({ start_time: Date.parse("2020-03-01"), period: :month }, params)
  end

  def test_extra_params_returns_params_for_month_view
    params = {}
    render_inline(component) do |c|
      params = c.with_header(start_date: "2020-02-02").extra_params(:month)
    end
    assert_equal({ start_time: Date.parse("2020-02-02"), period: :month }, params)
  end

  def test_extra_params_returns_params_for_week_view
    params = {}
    render_inline(component) do |c|
      params = c.with_header(start_date: "2020-02-02").extra_params(:week)
    end
    assert_equal({ start_time: Date.parse("2020-02-02"), period: :week }, params)
  end
  # #sorted_events

  def test_sorted_events_returns_events_sorted_and_grouped_by_start_time
    key1 = Struct.new(:start_time)
    key2 = Struct.new(:start_time)
    value1 = key1.new(Date.parse("2020-02-02"))
    value2 = key2.new(Date.parse("2020-02-01"))

    events = [ value1, value2 ]
    @options.merge!(events: events)

    assert_equal([ Date.parse("2020-02-01"), Date.parse("2020-02-02") ], component.sorted_events.keys)
  end
  # start_date parameter

  def test_start_date_accepts_a_date_object_directly
    date = Date.parse("2020-05-15")
    @options.merge!(start_date: date)
    assert_equal(date, component.start_date)
  end

  def test_start_date_accepts_a_string_and_parses_it
    @options.merge!(start_date: "2020-05-15")
    assert_equal(Date.parse("2020-05-15"), component.start_date)
  end

  def test_start_date_defaults_to_current_date_when_nil
    assert_equal(Date.current, component.start_date)
  end

  def test_start_date_defaults_to_current_date_when_blank
    @options.merge!(start_date: "")
    assert_equal(Date.current, component.start_date)
  end
  # start_date is reachable from the query string, so none of these may raise

  def test_start_date_falls_back_to_today_when_unparseable
    @options.merge!(start_date: "zzz")
    assert_equal(Date.current, component.start_date)
  end

  def test_start_date_falls_back_to_today_when_the_date_does_not_exist
    @options.merge!(start_date: "2026-13-45")
    assert_equal(Date.current, component.start_date)
  end

  def test_start_date_falls_back_to_today_when_given_an_array
    @options.merge!(start_date: [ "1" ])
    assert_equal(Date.current, component.start_date)
  end

  def test_start_date_falls_back_to_today_when_given_a_hash
    @options.merge!(start_date: { "year" => "1" })
    assert_equal(Date.current, component.start_date)
  end

  def test_renders_with_an_unparseable_start_date_instead_of_raising
    @options.merge!(start_date: "zzz")
    render_inline(component)

    assert_selector(".calendar-component")
  end

  # The header parsed its own start_date, and it took the raw value without #to_s,
  # so an Array reached Date.parse as a TypeError rather than an ArgumentError.
  def test_header_falls_back_to_today_when_given_an_array
    header = Bali::Calendar::Header::Component.new(start_date: [ "1" ])
    assert_equal(Date.current, header.start_date)
  end

  def test_header_falls_back_to_today_when_unparseable
    header = Bali::Calendar::Header::Component.new(start_date: "zzz")
    assert_equal(Date.current, header.start_date)
  end

  # period comes off the same query string, and #to_sym is not total either
  def test_period_falls_back_to_month_when_unknown
    @options.merge!(period: "zzz")
    assert_equal(:month, component.period)
  end

  def test_period_falls_back_to_month_when_given_an_array
    @options.merge!(period: [ "1" ])
    assert_equal(:month, component.period)
  end

  def test_period_accepts_the_string_a_query_string_produces
    @options.merge!(period: "week")
    assert_equal(:week, component.period)
  end

  def test_header_period_falls_back_to_month_when_given_an_array
    header = Bali::Calendar::Header::Component.new(start_date: "2020-01-01", period: [ "1" ])
    assert_equal(:month, header.period)
  end
  # weekdays_only parameter

  def test_weekdays_only_true_hides_weekends
    @options.merge!(start_date: "2020-01-01", weekdays_only: true)
    render_inline(component)

    assert_selector("tr > th.text-center", text: "Monday")

    assert_selector("tr > th.text-center", text: "Friday")
    assert_no_selector("tr > th.text-center", text: "Saturday")
    assert_no_selector("tr > th.text-center", text: "Sunday")
  end

  # v2's `all_week: false` hid the weekend; a call site left unmigrated raises instead of quietly
  # drawing seven columns.
  def test_all_week_raises
    @options.merge!(start_date: "2020-01-01", all_week: false)

    error = assert_raises(ArgumentError) { component }

    assert_match(/all_week/, error.message)
  end

  def test_all_week_reader_is_gone
    refute_respond_to(component, :all_week)
  end
  # helper methods

  def test_month_view_returns_true_for_month_period
    @options.merge!(period: :month)
    assert(component.month_view?)
    refute(component.week_view?)
  end

  def test_week_view_returns_true_for_week_period
    @options.merge!(period: :week)
    refute(component.month_view?)
    assert(component.week_view?)
  end

  def test_show_weekends_returns_inverse_of_weekdays_only
    @options.merge!(weekdays_only: true)
    refute(component.show_weekends?)
    assert(component.weekdays_only?)
  end

  def test_weekdays_only_defaults_to_false_rather_than_nil
    assert_equal(false, component.weekdays_only?)
    assert_equal(true, component.show_weekends?)
  end
  # markup

  def test_frames_the_grid_with_the_card_component
    @options.merge!(start_date: "2020-01-01")
    render_inline(component)

    assert_selector(".calendar-component > .card.month-view > .card-body > .overflow-x-auto")
  end

  def test_week_view_marks_the_card_instead_of_the_month
    @options.merge!(start_date: "2020-01-01", period: :week)
    render_inline(component)

    assert_selector(".calendar-component > .card.week-view")
    assert_no_selector(".month-view")
  end

  def test_weekly_title_class_is_an_explicit_parameter
    @options.merge!(start_date: "2020-01-01", period: :week, weekly_title_class: "text-error")
    render_inline(component)

    assert_selector("td.day > div.text-error")
  end
  # year view
  #
  # normalize_period degrades an unknown period to :month without raising, so every
  # assertion below names something only twelve months can produce.

  def test_year_is_a_period_rather_than_falling_back_to_month
    @options.merge!(period: "year")
    assert_equal(:year, component.period)
    assert(component.year_view?)
    refute(component.month_view?)
  end

  def test_year_view_renders_twelve_months
    @options.merge!(start_date: "2020-06-15", period: :year)
    render_inline(component)

    assert_selector(".year-view")
    assert_selector(".year-month", count: 12)
    assert_no_selector("table")
  end

  def test_year_view_names_every_month
    @options.merge!(start_date: "2020-06-15", period: :year)
    render_inline(component)

    %w[January February March April May June
       July August September October November December].each do |month|
      assert_selector(".year-month h4", text: month)
    end
  end

  def test_year_view_draws_every_day_of_the_year
    @options.merge!(start_date: "2020-06-15", period: :year)
    render_inline(component)

    assert_selector(".year-day", count: 366)
  end

  def test_year_view_keeps_seven_columns_when_weekdays_only_is_set
    @options.merge!(start_date: "2020-06-15", period: :year, weekdays_only: true)
    render_inline(component)

    assert_selector(".year-weekday", count: 84) # 12 months x 7 columns
    assert_selector(".year-day", count: 366)
  end

  def test_year_view_labels_the_weekdays_from_the_first_day_of_the_week
    @options.merge!(start_date: "2020-06-15", period: :year)
    render_inline(component)

    initials = page.all(".year-weekday").first(7).map(&:text)
    assert_equal(%w[Mon Tue Wed Thu Fri Sat Sun], initials)
  end

  def test_year_view_dims_days_without_events
    @options.merge!(start_date: "2020-06-15", period: :year)
    render_inline(component)

    assert_selector(".year-day.text-base-content\\/70", count: 366)
  end

  def test_year_view_highlights_days_with_events
    @options.merge!(start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ])
    render_inline(component)

    assert_selector(".year-day.bg-base-content\\/20", count: 1)
  end

  def test_year_view_paints_the_day_with_the_variant_the_host_returns
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      day_variant: ->(_day, _events) { :success }
    )
    render_inline(component)

    assert_selector(".year-day.bg-success\\/20.text-base-content", count: 1)
    assert_selector(".year-day.hover\\:bg-success.hover\\:text-success-content", count: 1)
    assert_no_selector(".year-day.bg-success")
  end

  def test_year_view_paints_a_neutral_variant_like_the_default_highlight
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      day_variant: ->(_day, _events) { :neutral }
    )
    render_inline(component)

    assert_selector(".year-day.bg-base-content\\/20", count: 1)
    assert_no_selector(".year-day.bg-neutral\\/20")
  end

  def test_year_view_rejects_a_variant_that_is_not_a_bali_colour
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      day_variant: ->(_day, _events) { :chartreuse }
    )

    error = assert_raises(ArgumentError) { render_inline(component) }
    assert_match(/day_variant/, error.message)
  end

  def test_year_view_marks_a_day_holding_more_than_one_event
    @options.merge!(
      start_date: "2020-01-01", period: :year,
      events: [ year_event("2020-03-05"), year_event("2020-03-05"), year_event("2020-04-02") ]
    )
    render_inline(component)

    assert_selector(".year-day.has-multiple", count: 1)
  end

  def test_year_view_does_not_link_a_day_without_a_day_url
    @options.merge!(start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ])
    render_inline(component)

    assert_no_selector(".year-month a")
    assert_selector("time.year-day", count: 366)
  end

  def test_year_view_links_the_days_the_day_url_names
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      day_url: ->(day, events) { "/days/#{day}" if events.any? }
    )
    render_inline(component)

    assert_selector("a.year-day[href='/days/2020-03-05']", count: 1)
    assert_selector("a.year-day", count: 1)
    assert_selector("a.year-day[aria-label='March 05, 2020']", count: 1)
  end

  def test_year_view_carries_the_machine_readable_date_on_every_unlinked_day
    @options.merge!(start_date: "2020-01-01", period: :year)
    render_inline(component)

    assert_selector("time.year-day[datetime='2020-03-05']", count: 1)
    assert_selector("time.year-day", count: 366)
  end

  def test_month_summary_receives_the_month_and_its_own_events
    seen = []
    @options.merge!(
      start_date: "2020-01-01", period: :year,
      events: [ year_event("2020-03-05"), year_event("2020-03-19") ],
      month_summary: lambda { |month, events|
        seen << [ month, events.size ]
        "#{events.size} on"
      }
    )
    render_inline(component)

    assert_selector(".year-month", text: "2 on", count: 1)
    assert_equal(12, seen.size)
    assert_equal([ Date.parse("2020-03-01"), 2 ], seen[2])
  end

  def test_month_summary_is_omitted_when_the_host_returns_nothing
    @options.merge!(
      start_date: "2020-01-01", period: :year, month_summary: ->(_month, _events) { nil }
    )
    render_inline(component)

    assert_no_selector(".year-month .badge")
  end

  def test_year_view_mounts_a_hover_card_only_on_days_with_events
    @options.merge!(
      start_date: "2020-01-01", period: :year,
      events: [ year_event("2020-03-05"), year_event("2020-08-11") ],
      template: "calendar_fixtures/day"
    )
    render_inline(component)

    assert_selector(".year-month .hover-card-component", count: 2)
  end

  # The card opens on `focusin`; an unlinked `<time>` takes no focus by itself.
  def test_year_view_gives_a_tab_stop_to_the_unlinked_days_that_carry_a_hover_card
    @options.merge!(
      start_date: "2020-01-01", period: :year,
      events: [ year_event("2020-03-05"), year_event("2020-08-11") ],
      template: "calendar_fixtures/day"
    )
    render_inline(component)

    assert_selector("time.year-day[tabindex='0']", count: 2)
    assert_selector("time.year-day[tabindex='0'][aria-label='March 05, 2020']", count: 1)
  end

  def test_year_view_gives_no_tab_stop_without_a_template
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ]
    )
    render_inline(component)

    assert_no_selector("time.year-day[tabindex]")
  end

  def test_year_view_gives_no_tab_stop_to_a_linked_day
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      template: "calendar_fixtures/day", day_url: ->(day, _events) { "/days/#{day}" }
    )
    render_inline(component)

    assert_selector("a.year-day[aria-label='March 05, 2020']", count: 1)
    assert_no_selector("time.year-day[tabindex]")
  end

  def test_year_view_renders_no_hover_card_without_a_template
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ]
    )
    render_inline(component)

    assert_no_selector(".hover-card-component")
  end

  # #1638: what the page computed once for every day reaches each render of the template.

  def test_template_locals_reach_every_day_of_the_week_grid
    @options.merge!(start_date: "2020-03-05", period: :week, template: "calendar_fixtures/day_with_grid",
                    template_locals: { grid: "8-18" })
    render_inline(component)

    assert_selector(".calendar-fixture-grid", text: "8-18", count: 7)
  end

  def test_template_locals_reach_the_phone_day_view
    @options.merge!(start_date: "2020-03-05", period: :week, template: "calendar_fixtures/day_with_grid",
                    template_locals: { grid: "8-18" })
    with_variant(:mobile) { render_inline(component) }

    assert_selector(".day-view .calendar-fixture-grid", text: "8-18", count: 1)
  end

  def test_template_locals_reach_the_year_view_hover_card
    @options.merge!(start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
                    template: "calendar_fixtures/day_with_grid", template_locals: { grid: "8-18" })
    # A <template>'s content is not in Capybara's tree; the fragment render_inline returns keeps it.
    fragment = render_inline(component)
    grids = fragment.css(".hover-card-component template .calendar-fixture-grid")

    assert_equal(%w[8-18], grids.map(&:text))
  end

  def test_template_locals_may_not_name_the_three_the_calendar_passes
    error = assert_raises(ArgumentError) do
      Bali::Calendar::Component.new(template_locals: { grid: 1, "period" => :page_week })
    end

    assert_match(/template_locals cannot name period;/, error.message)
  end

  # #1636: the header's own bar, «Today» and the week's days in its title.

  def test_a_block_given_to_the_header_replaces_its_bar_inside_the_card_before_the_grid
    @options.merge!(start_date: "2026-11-23", period: :week, weekdays_only: true)
    render_inline(component) do |c|
      c.with_header(route_path: "/c") { "Own bar" }
    end

    assert_selector(".card .card-body > .header:first-child", exact_text: "Own bar")
    assert_selector(".card-body > .header + .overflow-x-auto > table")
    assert_no_selector(".header h3")
    assert_no_selector(".header a")
  end

  def test_the_phone_day_view_keeps_the_header_arrows_when_the_header_is_a_block
    @options.merge!(start_date: "2020-03-05", period: :week)
    with_variant(:mobile) do
      render_inline(component) do |c|
        c.with_header(route_path: "/events", min_date: "2020-03-05") { "Own bar" }
      end
    end

    assert_selector(".day-view a[aria-label='Next'][href='/events?period=week&start_time=2020-03-06']")
    assert_selector(".day-view a[aria-label='Previous'][aria-disabled='true']:not([href])")
    assert_no_text("Own bar")
  end

  def test_today_is_not_drawn_unless_asked_for
    render_inline(component) { |c| c.with_header(route_path: "/c") }

    assert_no_selector(".header a", text: "Today")
  end

  def test_today_links_to_the_current_date_in_the_same_period_keeping_the_route_query
    @options.merge!(start_date: "2026-11-16", period: :week)
    travel_to(Date.new(2026, 12, 11)) do
      render_inline(component) { |c| c.with_header(route_path: "/c?view=x", today: true) }
    end

    assert_selector(".header a.btn.btn-outline[href='/c?period=week&start_time=2026-12-11&view=x']",
                    exact_text: "Today", normalize_ws: true)
  end

  def test_today_is_disabled_when_the_bounds_leave_its_period_out
    travel_to(Date.new(2026, 12, 11)) do
      render_inline(component) do |c|
        c.with_header(route_path: "/c", today: true, min_date: "2020-01-01", max_date: "2020-12-01")
      end
    end

    assert_selector(".header a.btn-disabled[aria-disabled='true']:not([href])", text: "Today")
  end

  def test_today_is_live_when_its_period_is_the_last_one_the_bounds_allow
    travel_to(Date.new(2026, 12, 11)) do
      render_inline(component) do |c|
        c.with_header(route_path: "/c", today: true, min_date: "2026-01-01", max_date: "2026-12-01")
      end
    end

    assert_selector(".header a[href='/c?period=month&start_time=2026-12-11']", text: "Today")
  end

  def test_today_is_hoy_in_spanish
    I18n.with_locale(:es) do
      render_inline(component) { |c| c.with_header(route_path: "/c", today: true) }
    end

    assert_selector(".header a.btn", exact_text: "Hoy", normalize_ws: true)
  end

  def test_week_title_stays_the_month_unless_week_range_is_asked_for
    @options.merge!(start_date: "2026-11-30", period: :week, weekdays_only: true)
    render_inline(component) { |c| c.with_header(route_path: "/c") }

    assert_selector(".header h3", exact_text: "November 2026", normalize_ws: true)
  end

  def test_week_range_names_the_days_the_grid_shows_across_two_months
    @options.merge!(start_date: "2026-11-30", period: :week, weekdays_only: true)
    with_rails_i18n_dates do
      render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }
    end

    assert_selector(".header h3", exact_text: "30 de noviembre – 4 de diciembre de 2026", normalize_ws: true)
    assert_equal(%w[30 1 2 3 4], page.all("td.day > div:first-child").map { it.text.strip })
  end

  def test_week_range_names_the_month_once_within_one_month
    @options.merge!(start_date: "2026-11-18", period: :week, weekdays_only: true)
    with_rails_i18n_dates do
      render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }
    end

    assert_selector(".header h3", exact_text: "16 – 20 de noviembre de 2026", normalize_ws: true)
  end

  def test_week_range_counts_the_weekend_when_the_grid_draws_it
    @options.merge!(start_date: "2026-11-18", period: :week)
    with_rails_i18n_dates do
      render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }
    end

    assert_selector(".header h3", exact_text: "16 – 22 de noviembre de 2026", normalize_ws: true)
    assert_equal(%w[16 22], page.all("td.day > div:first-child").map { it.text.strip }.values_at(0, -1))
  end

  def test_week_range_names_both_years_across_new_year
    @options.merge!(start_date: "2026-12-30", period: :week)
    with_rails_i18n_dates do
      render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }
    end

    assert_selector(".header h3", exact_text: "28 de diciembre de 2026 – 3 de enero de 2027", normalize_ws: true)
  end

  def test_week_range_in_english
    @options.merge!(start_date: "2026-11-30", period: :week)
    render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }

    assert_selector(".header h3", exact_text: "November 30 – December 6, 2026", normalize_ws: true)
  end

  def test_week_range_leaves_the_month_view_title_alone
    @options.merge!(start_date: "2026-11-30", period: :month)
    render_inline(component) { |c| c.with_header(route_path: "/c", week_range: true) }

    assert_selector(".header h3", exact_text: "November 2026", normalize_ws: true)
  end

  # #1636: `hours:` on a week.

  def test_hours_draws_an_hour_column_from_the_first_to_the_last_hour
    render_hours

    assert_selector("th.calendar-hour-column", count: 1)
    assert_equal(%w[08:00 09:00 10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00],
                 page.all(".calendar-hour-label").map(&:text))
    assert_selector("td.day .calendar-hours[style='--hours:10']", count: 7)
  end

  def test_hours_place_an_event_at_its_time_and_of_its_length
    render_hours(events: [ timed_event(0, 10, 0, 11, 30, "Planning") ])

    block = page.find("td[data-day='2026-11-16'] .calendar-event")

    assert_equal("--start:2.0;--length:1.5;--lane:0;--lanes:1", block[:style])
    assert_selector("td[data-day='2026-11-16'] .calendar-event time[datetime='2026-11-16T10:00:00-08:00']",
                    text: "10:00 – 11:30")
    assert_no_selector(".is-compact")
  end

  def test_hours_draw_an_event_that_ends_at_midnight_once_in_its_own_column
    render_hours(events: [ timed_event(1, 22, 0, nil, nil, "Late", ends: Time.zone.local(2026, 11, 18)) ])

    assert_selector(".calendar-event", count: 1)
    assert_selector("td[data-day='2026-11-17'] .calendar-event[style^='--start:14.0;--length:2.0;']")
    assert_equal("23:00", page.all(".calendar-hour-label").last.text)
  end

  def test_hours_put_a_midnight_to_midnight_event_in_the_all_day_row_of_its_one_day
    render_hours(events: [ timed_event(0, 0, 0, nil, nil, "Outlook all day", ends: Time.zone.local(2026, 11, 17)) ],
                 template: "calendar_fixtures/day")

    assert_no_selector(".calendar-event")
    assert_equal(%w[1 0 0 0 0 0 0], page.all("tr.calendar-all-day td.day").map { it.text.strip.presence || "0" })
    assert_equal("08:00", page.all(".calendar-hour-label").first.text)
  end

  def test_hours_put_overlapping_events_side_by_side_and_reuse_a_free_lane
    render_hours(events: [ timed_event(0, 9, 0, 10, 30, "A"), timed_event(0, 10, 0, 11, 0, "B"),
                           timed_event(0, 10, 30, 12, 0, "C"), timed_event(0, 14, 0, 15, 0, "D") ])

    styles = page.all("td[data-day='2026-11-16'] .calendar-event").to_h { [ it.find("time").text[0, 5], it[:style] ] }

    assert_match(/--lane:0;--lanes:2\z/, styles["09:00"])
    assert_match(/--lane:1;--lanes:2\z/, styles["10:00"])
    assert_match(/--lane:0;--lanes:2\z/, styles["10:30"])
    assert_match(/--lane:0;--lanes:1\z/, styles["14:00"])
  end

  def test_hours_widen_to_an_event_before_or_after_them
    render_hours(events: [ timed_event(1, 7, 30, 8, 15, "Early"), timed_event(3, 17, 30, 19, 0, "Late") ])

    assert_equal("07:00", page.all(".calendar-hour-label").first.text)
    assert_equal("18:00", page.all(".calendar-hour-label").last.text)
    assert_selector("td.day .calendar-hours[style='--hours:12']", count: 7)
  end

  def test_hours_draw_a_short_or_endless_event_half_an_hour_long_and_on_one_line
    render_hours(events: [ timed_event(2, 12, 0, 12, 15, "Sync"), timed_event(2, 15, 0, nil, nil, "Reminder") ])

    blocks = page.all("td[data-day='2026-11-18'] .calendar-event.is-compact")

    assert_equal([ "--start:4.0;--length:0.5;--lane:0;--lanes:1", "--start:7.0;--length:0.5;--lane:0;--lanes:1" ],
                 blocks.map { it[:style] })
    assert_equal("15:00", blocks.last.find("time").text)
  end

  def test_hours_put_dates_and_multi_day_events_in_the_all_day_row
    holiday = Struct.new(:start_time, :end_time, :name).new(Date.new(2026, 11, 20), nil, "Holiday")
    render_hours(events: [ holiday, timed_event(1, 9, 0, nil, nil, "Off-site", ends: Time.zone.local(2026, 11, 19, 12)) ],
                 template: "calendar_fixtures/day")

    assert_equal([ 0, 1, 1, 1, 1, 0, 0 ], page.all("tr.calendar-all-day td.day").map { it.all(".calendar-all-day-event").size })
    assert_no_selector(".calendar-event")
  end

  def test_hours_render_the_all_day_row_once_per_event_with_the_span_of_a_timed_one
    holiday = Struct.new(:start_time, :end_time, :name).new(Date.new(2026, 11, 18), nil, "Holiday")
    render_hours(events: [ holiday, timed_event(1, 22, 0, nil, nil, "Night", ends: Time.zone.local(2026, 11, 18, 1)),
                           timed_event(0, 9, 0, nil, nil, "Off-site", ends: Time.zone.local(2026, 11, 18, 12)),
                           timed_event(1, 9, 0, nil, nil, "Two days", ends: Time.zone.local(2026, 11, 18, 17)) ],
                 template: "calendar_fixtures/day")

    wednesday = page.all("tr.calendar-all-day td[class~='day']")[2].all(".calendar-all-day-event")

    assert_equal(%w[1 1 1 1], wednesday.map { it.find(".calendar-fixture-day").text.strip })
    assert_equal([ "22:00 → 01:00", "Mon 09:00 → Wed 12:00", "Tue 09:00 → Wed 17:00", "no time" ],
                 wednesday.map { it.first("time", minimum: 0)&.text || "no time" }.sort)
  end

  def test_hours_without_a_template_put_only_spans_in_the_all_day_row
    holiday = Struct.new(:start_time, :end_time, :name).new(Date.new(2026, 11, 20), nil, "Holiday")
    render_hours(events: [ holiday ])

    assert_no_selector("tr.calendar-all-day")

    render_hours(events: [ holiday, timed_event(1, 22, 0, nil, nil, "Night", ends: Time.zone.local(2026, 11, 18, 1)) ])

    assert_equal([ 0, 1, 1, 0, 0, 0, 0 ], page.all("tr.calendar-all-day td.day").map { it.all(".calendar-all-day-event").size })
    assert_selector(".calendar-all-day-event time", text: "22:00 → 01:00", count: 2)
  end

  def test_hours_render_the_template_once_per_event_with_the_template_locals
    render_hours(events: [ timed_event(0, 9, 0, 10, 0, "A"), timed_event(0, 9, 30, 10, 0, "B") ],
                 template: "calendar_fixtures/day_with_grid", template_locals: { grid: "8-18" })

    assert_selector(".calendar-event .calendar-fixture-grid[data-period='week'][data-day='2026-11-16']",
                    text: "8-18", count: 2)
    assert_no_selector("tr.calendar-all-day")
  end

  def test_hours_link_each_half_hour_slot_with_a_name_that_says_when
    render_hours(slot_url: ->(time) { "/events/new?at=#{time.strftime('%FT%R')}" unless time.hour == 12 })

    slots = page.all("td[data-day='2026-11-16'] .calendar-slot a")

    assert_equal(18, slots.size)
    assert_equal("/events/new?at=2026-11-16T09:30", slots[3][:href])
    assert_equal("Create at 09:30, Monday 16", slots[3]["aria-label"])
    assert_equal("--at:1.5", slots[3].find(:xpath, "..")[:style])
  end

  def test_hours_keep_the_slots_out_of_the_tab_order_and_after_the_events
    render_hours(events: [ timed_event(0, 10, 0, 11, 0, "Planning") ], slot_url: ->(_time) { "/e" })

    assert_selector("td[data-day='2026-11-16'] .calendar-slot a[tabindex='-1']", count: 18)
    assert_no_selector("td[data-day='2026-11-16'] .calendar-slot ~ .calendar-event")
  end

  # Tijuana goes back from 02:00 to 01:00 on Sunday 1 November 2026.
  def test_hours_follow_the_wall_clock_on_the_day_it_goes_back
    @options.merge!(start_date: "2026-10-28", period: :week, hours: 0..24, slot_url: ->(time) { "/e?at=#{time.iso8601}" },
                    events: [ Struct.new(:start_time, :end_time).new(Time.zone.local(2026, 11, 1, 0, 30),
                                                                     Time.zone.local(2026, 11, 1, 3)) ])
    render_inline(component)

    sunday = "td[data-day='2026-11-01']"

    assert_selector("#{sunday} .calendar-event[style^='--start:0.5;--length:2.5;']")
    assert_selector("#{sunday} .calendar-slot[style='--at:10.0'] a[aria-label='Create at 10:00, Sunday 1']")
    assert_selector("#{sunday} .calendar-slot[style='--at:10.0'] a[href='/e?at=2026-11-01T10:00:00-08:00']")
  end

  def test_hours_leave_no_slot_under_an_event
    render_hours(events: [ timed_event(0, 10, 0, 11, 30, "Planning") ], slot_url: ->(_time) { "/e" })

    labels = page.all("td[data-day='2026-11-16'] .calendar-slot a").map { it["aria-label"][/\d\d:\d\d/] }

    assert_equal(17, labels.size)
    assert_includes(labels, "09:30")
    assert_includes(labels, "11:30")
    assert_empty(labels & %w[10:00 10:30 11:00])
  end

  def test_hours_without_slot_url_draw_no_slots
    render_hours

    assert_no_selector(".calendar-slot")
  end

  def test_hours_name_the_slot_in_spanish
    with_rails_i18n_dates { render_hours(slot_url: ->(_time) { "/e" }) }

    assert_selector("td[data-day='2026-11-16'] .calendar-slot a[aria-label='Crear a las 09:30, lunes 16']")
  end

  def test_hours_follow_weekdays_only
    render_hours(weekdays_only: true)

    assert_equal(5, page.all("tr.calendar-hours-row td.day").size)
  end

  def test_hours_draw_the_line_of_now_on_todays_column_only
    travel_to(Time.zone.local(2026, 11, 17, 10, 15)) { render_hours }

    assert_selector(".calendar-now", count: 1)
    assert_selector("td[data-day='2026-11-17'] .calendar-now[style='--at:2.25']")
  end

  def test_hours_are_ignored_by_the_month_view
    @options.merge!(start_date: "2026-11-16", period: :month, hours: 8..18)
    render_inline(component)

    assert_no_selector(".calendar-hours")
  end

  def test_hours_reject_a_range_that_is_not_whole_hours_of_a_day
    [ 8..25, 18..8, "8..18", 8.5..18 ].each do |hours|
      error = assert_raises(ArgumentError) { Bali::Calendar::Component.new(hours: hours) }

      assert_match(/hours must be a range of whole hours within 0..24/, error.message)
    end
  end

  def test_year_view_renders_with_all_three_lambdas_nil
    @options.merge!(start_date: "2020-01-01", period: :year)
    render_inline(component)

    assert_selector(".year-month", count: 12)
  end

  # month_size — the level names the MONTH, not the view

  def test_month_size_defaults_to_md
    @options.merge!(start_date: "2020-01-01", period: :year)
    render_inline(component)

    assert_includes(year_grid_classes,
                    Bali::Calendar::YearGrid::Component::MONTH_SIZES.fetch(:md))
  end

  def test_every_month_size_emits_its_own_track_minimum
    Bali::Calendar::YearGrid::Component::MONTH_SIZES.each do |size, css|
      @options.merge!(start_date: "2020-01-01", period: :year, month_size: size)
      render_inline(component)

      assert_includes(year_grid_classes, css, "month_size: #{size.inspect}")
    end
  end

  def test_month_size_accepts_the_string_form_too
    @options.merge!(start_date: "2020-01-01", period: :year, month_size: "lg")
    render_inline(component)

    assert_includes(year_grid_classes,
                    Bali::Calendar::YearGrid::Component::MONTH_SIZES.fetch(:lg))
  end

  def test_month_size_rejects_a_level_that_is_not_on_the_scale
    @options.merge!(start_date: "2020-01-01", period: :year, month_size: :enormous)

    error = assert_raises(ArgumentError) { render_inline(component) }
    assert_match(/month_size/, error.message)
    assert_match(/:xs, :sm, :md, :lg, :xl/, error.message)
  end

  # A breakpoint ramp measures the viewport; MONTH_SIZES has the 400px-drawer numbers.
  def test_year_grid_emits_no_breakpoint_column_classes
    @options.merge!(start_date: "2020-01-01", period: :year)
    render_inline(component)

    refute_match(/(sm|md|lg|xl):grid-cols-/, year_grid_classes)
  end

  def test_year_view_names_the_months_and_weekdays_in_spanish
    @options.merge!(start_date: "2020-06-15", period: :year)
    I18n.with_locale(:es) { render_inline(component) }

    assert_selector(".year-month h4", text: "Enero")
    assert_selector(".year-month h4", text: "Diciembre")
    assert_equal(%w[Lun Mar Mié Jue Vie Sáb Dom],
                 page.all(".year-weekday").first(7).map(&:text))
  end

  def test_year_view_header_shows_the_year_in_spanish_too
    @options.merge!(start_date: "2020-03-03", period: :year)
    I18n.with_locale(:es) do
      render_inline(component) do |c|
        c.with_header(start_date: "2020-03-03", period: :year, route_path: "/c",
                      period_switch: %i[month year])
      end
    end

    assert_selector(".header h3.text-2xl", text: "2020")
    assert_selector(".header a.btn", text: "Año")
    assert_selector(".header a.btn", text: "Mes")
  end

  def test_month_header_capitalises_a_lowercase_month_name
    with_rails_i18n_dates do
      render_inline(component) do |c|
        c.with_header(start_date: "2026-10-01", period: :month)
      end
    end

    assert_selector(".header h3", text: "Octubre 2026")
  end

  def test_year_view_capitalises_lowercase_month_headings_but_not_the_day_labels
    @options.merge!(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      day_url: ->(day, events) { "/days/#{day}" if events.any? }
    )
    with_rails_i18n_dates { render_inline(component) }

    assert_equal(%w[Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre
                    Noviembre Diciembre], page.all(".year-month h4").map(&:text))
    assert_selector("a.year-day[aria-label='5 de marzo de 2020']", count: 1)
  end

  def test_year_view_is_drawn_on_mobile_too
    @options.merge!(start_date: "2020-01-01", period: :year)
    with_variant(:mobile) { render_inline(component) }

    assert_selector(".year-view")
    assert_selector(".year-month", count: 12)
    assert_no_selector(".day-view")
  end

  def test_mobile_day_view_titles_the_day_with_its_weekday_and_long_date
    render_mobile_day_view

    assert_equal("Thursday, March 05, 2020", mobile_day_title)
  end

  def test_mobile_day_view_writes_the_weekday_as_the_locale_does
    with_rails_i18n_dates { render_mobile_day_view }

    assert_equal("jueves, 5 de marzo de 2020", mobile_day_title)
  end

  # rails-i18n's es-MX `:long`, and one that abbreviates the weekday as its `ja` does.
  def test_mobile_day_view_does_not_repeat_a_weekday_the_long_format_already_names
    { "%A, %d de %B de %Y" => "jueves, 05 de marzo de 2020",
      "%-d de %B de %Y (%a)" => "5 de marzo de 2020 (jue)" }.each do |long, title|
      with_rails_i18n_dates(long: long) { render_mobile_day_view }

      assert_equal(title, mobile_day_title, long)
    end
  end

  def test_mobile_day_view_raises_like_the_year_view_without_a_long_format
    previous = I18n.t("date.formats.long", locale: :en)
    I18n.backend.store_translations(:en, date: { formats: { long: nil } })

    assert_raises(I18n::MissingTranslationData) { render_mobile_day_view }
  ensure
    I18n.backend.store_translations(:en, date: { formats: { long: previous } })
  end

  def test_mobile_day_view_renders_without_a_template_as_the_desktop_one_does
    render_mobile_day_view(template: nil)

    assert_equal("Thursday, March 05, 2020", mobile_day_title)
  end

  def test_mobile_day_arrows_keep_the_header_route_and_stop_at_its_bounds
    @options.merge!(start_date: "2020-03-05", period: :day)
    with_request_url("/admin/movies?category=7") do
      with_variant(:mobile) do
        render_inline(component) { |c| c.with_header(route_path: "/events?category=3", min_date: "2020-03-05") }
      end
    end

    assert_selector(".day-view a[aria-label='Next'][href='/events?category=3&period=day&start_time=2020-03-06']")
    assert_selector(".day-view a[aria-label='Previous'][aria-disabled='true']:not([href])")
  end

  def test_mobile_day_arrows_step_one_day_whatever_the_period
    @options.merge!(start_date: "2020-03-05", period: :month)
    with_variant(:mobile) { render_inline(component) { |c| c.with_header(route_path: "/events") } }

    assert_selector(".day-view a[aria-label='Next'][href='/events?period=month&start_time=2020-03-06']")
  end

  def test_mobile_day_view_draws_arrows_only_with_a_route_as_the_desktop_one
    @options.merge!(start_date: "2020-03-05", period: :day)
    [ "", nil ].each do |route_path|
      with_variant(:mobile) { render_inline(component) { |c| c.with_header(route_path: route_path) } }

      assert_no_selector(".day-view a")
    end
  end

  def test_year_view_marks_the_card_with_year_view
    @options.merge!(start_date: "2020-01-01", period: :year)
    render_inline(component)

    assert_selector(".calendar-component > .card.year-view")
    assert_no_selector(".month-view")
    assert_no_selector(".week-view")
  end
  # header — year navigation

  def test_prev_start_date_year_returns_first_date_of_last_year
    prev_date = Date.current
    render_inline(component) do |c|
      prev_date = c.with_header(start_date: "2020-03-03", period: :year).prev_start_date
    end
    assert_equal(Date.parse("2019-01-01"), prev_date)
  end

  def test_next_start_date_year_returns_first_date_of_next_year
    next_date = Date.current
    render_inline(component) do |c|
      next_date = c.with_header(start_date: "2020-03-03", period: :year).next_start_date
    end
    assert_equal(Date.parse("2021-01-01"), next_date)
  end

  def test_extra_params_returns_params_for_year_view
    params = {}
    render_inline(component) do |c|
      params = c.with_header(start_date: "2020-02-02").extra_params(:year)
    end
    assert_equal({ start_time: Date.parse("2020-02-02"), period: :year }, params)
  end

  def test_route_for_the_year_button_carries_the_period_and_the_date
    href = ""
    render_inline(component) do |c|
      header = c.with_header(start_date: "2020-02-02", route_path: "/calendar?q=x")
      href = header.route(header.extra_params(:year))
    end

    assert_equal("/calendar?period=year&q=x&start_time=2020-02-02", href)
  end

  def test_header_shows_only_the_year_in_the_year_view
    @options.merge!(start_date: "2020-03-03", period: :year)
    render_inline(component) do |c|
      c.with_header(start_date: "2020-03-03", period: :year)
    end

    assert_selector(".header h3.text-2xl", text: "2020")
    assert_no_selector(".header h3.text-2xl", text: "March")
  end
  # header — period_switch takes an array as well as a boolean

  def test_period_switch_true_still_renders_exactly_week_and_month
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar", period_switch: true)
    end

    assert_selector(".header a.btn", text: "Week")
    assert_selector(".header a.btn", text: "Month")
    assert_no_selector(".header a.btn", text: "Year")
    assert_no_selector(".header a.btn", text: "Day")
  end

  def test_period_switch_false_renders_no_switch_at_all
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar", period_switch: false)
    end

    assert_no_selector(".header a.btn", text: "Week")
    assert_no_selector(".header a.btn", text: "Month")
    assert_no_selector(".header a.btn", text: "Year")
  end

  def test_period_switch_accepts_an_array_of_periods
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar",
                    period: :year, period_switch: %i[month year])
    end

    assert_selector(".header a.btn", text: "Month")
    assert_selector(".header a.btn", text: "Year")
    assert_no_selector(".header a.btn", text: "Week")
  end

  def test_period_switch_outlines_every_period_but_the_current_one
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar",
                    period: :year, period_switch: %i[month year])
    end

    assert_selector(".header a.btn-outline", text: "Month")
    assert_no_selector(".header a.btn-outline", text: "Year")
  end

  def test_period_switch_drops_a_value_that_is_not_a_period
    header = Bali::Calendar::Header::Component.new(
      start_date: "2020-01-01", route_path: "/calendar", period_switch: %i[month decade]
    )

    assert_equal([ :month ], header.switch_periods)
  end
  # header — min_date / max_date

  def test_arrows_are_live_links_when_no_bound_is_set
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar", period: :year)
    end

    assert_selector(".header a[href][aria-label='Previous']:not([aria-disabled])")
    assert_selector(".header a[href][aria-label='Next']:not([aria-disabled])")
  end

  def test_previous_arrow_is_disabled_once_the_period_before_falls_under_min_date
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar", period: :year,
                    min_date: "2020-06-15")
    end

    assert_selector(".header a.btn-disabled[aria-disabled='true'][aria-label='Previous']:not([href])")
    assert_selector(".header a[href][aria-label='Next']:not([aria-disabled])")
  end

  def test_next_arrow_is_disabled_once_the_period_after_passes_max_date
    render_inline(component) do |c|
      c.with_header(start_date: "2020-01-01", route_path: "/calendar", period: :year,
                    max_date: "2020-06-15")
    end

    assert_selector(".header a.btn-disabled[aria-disabled='true'][aria-label='Next']:not([href])")
    assert_selector(".header a[href][aria-label='Previous']:not([aria-disabled])")
  end

  # The bound sits inside the destination period, so the arrow still goes there.
  def test_a_bound_inside_the_neighbouring_period_keeps_the_arrow_live
    header = Bali::Calendar::Header::Component.new(
      start_date: "2020-03-01", period: :month, min_date: "2020-02-20", max_date: "2020-04-03"
    )

    assert_predicate(header, :prev_in_range?)
    assert_predicate(header, :next_in_range?)
  end

  def test_a_bound_outside_the_neighbouring_period_disables_the_arrow
    header = Bali::Calendar::Header::Component.new(
      start_date: "2020-03-01", period: :month, min_date: "2020-03-01", max_date: "2020-03-31"
    )

    assert_not_predicate(header, :prev_in_range?)
    assert_not_predicate(header, :next_in_range?)
  end
  # header — drop_params

  def test_the_links_carry_route_path_query_string_by_default
    href = ""
    render_inline(component) do |c|
      header = c.with_header(start_date: "2026-03-03", period: :year, start_attribute: :date,
                             route_path: "/calendar?year=2026&q=x")
      href = header.route(header.extra_params(:next))
    end

    assert_equal("/calendar?date=2027-01-01&period=year&q=x&year=2026", href)
  end

  def test_drop_params_leaves_the_named_host_keys_out_of_every_link
    href = ""
    render_inline(component) do |c|
      header = c.with_header(start_date: "2026-03-03", period: :year, start_attribute: :date,
                             route_path: "/calendar?year=2026&q=x", drop_params: %i[year])
      href = header.route(header.extra_params(:next))
    end

    assert_equal("/calendar?date=2027-01-01&period=year&q=x", href)
  end
  # year view — the lambdas run inside the component

  # Pins the `@virtual_path` behaviour documented at YearGrid#month_summary_for.
  def test_lazy_translation_inside_a_lambda_resolves_against_the_component_scope
    view = vc_test_controller.view_context
    view.instance_variable_set(:@virtual_path, "events/index")

    html = view.render(Bali::Calendar::Component.new(
      start_date: "2020-01-01", period: :year, events: [ year_event("2020-03-05") ],
      month_summary: ->(_month, _events) { view.t(".count") }
    ))

    assert_includes(html, "translation missing: en.bali_view.calendar.year_grid.count")
    assert_not_includes(html, "events.index.count")
  end

  private

  def year_grid_classes
    page.find(".year-grid")[:class]
  end

  def year_event(date)
    Struct.new(:start_time).new(Date.parse(date))
  end

  def render_hours(events: [], weekdays_only: false, **options)
    @options.merge!(start_date: "2026-11-18", period: :week, hours: 8..18, events: events,
                    weekdays_only: weekdays_only, **options)
    render_inline(component)
  end

  # Days counted from Monday 16 November 2026, in Time.zone as a host's records arrive.
  def timed_event(day, hour, minute, end_hour, end_minute, name, ends: nil)
    starts = Time.zone.local(2026, 11, 16 + day, hour, minute)
    ends ||= Time.zone.local(2026, 11, 16 + day, end_hour, end_minute) if end_hour
    Struct.new(:start_time, :end_time, :name).new(starts, ends, name)
  end

  def render_mobile_day_view(template: "calendar_fixtures/day")
    @options.merge!(start_date: "2020-03-05", period: :day, template: template)
    with_variant(:mobile) { render_inline(component) }
  end

  def mobile_day_title
    page.find(".day-view span.text-lg").text.squish
  end

  # rails-i18n 8.1's `es.date`: names in lowercase, because `%A` and `%B` write them inside
  # a date, and a `:long` that does not pad the day as the dummy's does. The dummy's es.yml
  # capitalises the names, so a test of their case rendering plain `:es` passes without the fix.
  def with_rails_i18n_dates(long: "%-d de %B de %Y", &block)
    previous = I18n.t("date", locale: :es).slice(:month_names, :day_names, :abbr_day_names, :formats)
    I18n.backend.store_translations(:es, date: {
      month_names: [ nil ] + %w[enero febrero marzo abril mayo junio julio agosto septiembre
                               octubre noviembre diciembre],
      day_names: %w[domingo lunes martes miércoles jueves viernes sábado],
      abbr_day_names: %w[dom lun mar mié jue vie sáb],
      formats: { long: long }
    })
    I18n.with_locale(:es, &block)
  ensure
    I18n.backend.store_translations(:es, date: previous) if previous
  end
end

class BaliCalendarEventGrouperTest < ActiveSupport::TestCase
  def setup
    # Ensure the Component file is loaded so EventGrouper (defined in same file) is available
    Bali::Calendar::Component
  end

  def event_class
    Struct.new(:start_time, :end_time)
  end

  def test_groups_single_day_events_by_date
    events = [
      event_class.new(Date.parse("2020-02-01"), nil),
      event_class.new(Date.parse("2020-02-01"), nil)
    ]

    grouper = Bali::Calendar::EventGrouper.new(events)
    assert_equal(2, grouper.by_date[Date.parse("2020-02-01")].size)
  end

  def test_spreads_multi_day_events_across_all_dates
    events = [
      event_class.new(Date.parse("2020-02-01"), Date.parse("2020-02-03"))
    ]

    grouper = Bali::Calendar::EventGrouper.new(events)
    expected = [ Date.parse("2020-02-01"), Date.parse("2020-02-02"), Date.parse("2020-02-03") ]
    assert_equal(expected.sort, grouper.by_date.keys.sort)
  end

  def test_filters_out_events_with_nil_start_time
    events = [
      event_class.new(nil, nil),
      event_class.new(Date.parse("2020-02-01"), nil)
    ]

    grouper = Bali::Calendar::EventGrouper.new(events)
    assert_equal(1, grouper.by_date.values.flatten.size)
  end

  def test_handles_custom_attribute_methods
    custom_class = Struct.new(:begins_at, :ends_at)
    events = [ custom_class.new(Date.parse("2020-02-01"), nil) ]

    grouper = Bali::Calendar::EventGrouper.new(events, start_method: :begins_at, end_method: :ends_at)
    assert_equal(1, grouper.by_date[Date.parse("2020-02-01")].size)
  end
end
