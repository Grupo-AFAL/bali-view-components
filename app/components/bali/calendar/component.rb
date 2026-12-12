# frozen_string_literal: true

module Bali
  module Calendar
    class Component < ApplicationViewComponent
      include Normalization

      PERIODS = %i[month week day year].freeze

      # The days the calendar draws for the week of `date`, which its header titles too.
      def self.week_days(date, weekdays_only)
        days = date.all_week.to_a
        weekdays_only ? days.select(&:on_weekday?) : days
      end

      # The locals every render of `template` gets from the calendar itself.
      TEMPLATE_LOCALS = %w[events period day].freeze

      # Public readers for template access
      attr_reader :start_date, :period, :start_attribute, :show_date, :template, :template_locals

      renders_one :footer
      renders_one :header, ->(route_path: nil, period_switch: true, **options) do
        Header::Component.new(
          start_date: @start_date.to_s,
          period: @period,
          route_path: route_path,
          period_switch: period_switch,
          start_attribute: @start_attribute,
          weekdays_only: @weekdays_only,
          **options
        )
      end

      # @param template [String] Path to an HTML template with the content of each day.
      # @param template_locals [Hash] More locals for every render of `template`, beside
      #   `events:`, `period:` and `day:`. Naming one of those three raises ArgumentError.
      # @param start_date [Date, String] The date to start the calendar from.
      # @param period [Symbol] The period of the calendar: :month, :week, :day or :year.
      # @param events [Array] Events to display, must respond to `start_attribute`.
      # @param start_attribute [Symbol] Method to call on each event for the start date.
      # @param end_attribute [Symbol] Method to call on each event for the end date.
      # @param weekdays_only [Boolean] Show only Monday-Friday (default: false).
      #   Ignored by `period: :year`: a year map that drops two columns hides every
      #   Saturday event with nothing on screen saying so.
      # @param show_date [Boolean] Display the date number or not.
      # @param weekly_title_class [String] Extra classes for the day number in week view.
      # @param day_url [Proc, nil] Year view only. `->(day, events) { url }`; nil, or a
      #   nil return, leaves that day unlinked.
      # @param day_variant [Proc, nil] Year view only. `->(day, events) { :success }`,
      #   a name from Bali::Color::NAMES. One colour per day; the host picks it.
      # @param month_summary [Proc, nil] Year view only. `->(month, events) { "11" }`,
      #   drawn beside the month name. Receives the first day of the month and that
      #   month's events. Inside any of the three lambdas `t('.x')` resolves against
      #   the year grid's i18n scope, not the host view's: write the full key.
      # @param hours [Range, nil] Week view only. `8..18` draws an hour column and every timed
      #   event at its time, from 8:00 to 18:00 at least — an earlier or later event widens it.
      #   `template` is then rendered once per event, with `events: [event]`. nil (default)
      #   keeps the week of day cells.
      # @param slot_url [Proc, nil] With `hours:` only. `->(time) { url }` turns each empty half
      #   hour into a link to create an event there; nil, or a nil return, leaves it plain.
      # @param month_size [Symbol] Year view only. Size of one miniature month: :xs,
      #   :sm, :md (default), :lg, :xl — :xs fits many per row, :xl few. The container
      #   decides the count. An unknown level raises ArgumentError.
      # rubocop:disable Metrics/ParameterLists
      def initialize(template: nil,
                     template_locals: {},
                     start_date: nil,
                     period: :month,
                     events: [],
                     start_attribute: :start_time,
                     end_attribute: :end_time,
                     weekdays_only: false,
                     show_date: true,
                     weekly_title_class: nil,
                     day_url: nil,
                     day_variant: nil,
                     month_summary: nil,
                     month_size: :md,
                     hours: nil,
                     slot_url: nil)
        # rubocop:enable Metrics/ParameterLists
        @template = template
        @template_locals = template_locals!(template_locals)
        @start_date = normalize_date(start_date)
        @period = normalize_period(period)
        @events = events
        @start_attribute = start_attribute
        @end_attribute = end_attribute
        @weekdays_only = weekdays_only
        @show_date = show_date
        @weekly_title_class = weekly_title_class
        @day_url = day_url
        @day_variant = day_variant
        @month_summary = month_summary
        @month_size = month_size
        @hours = hours!(hours)
        @slot_url = slot_url
      end

      # @return [Array<Date>] All dates to display in the calendar
      def date_range
        @date_range ||= case period
        when :month then month_date_range
        when :week then start_date.all_week.to_a
        when :year then (start_date.beginning_of_year..start_date.end_of_year).to_a
        else [ start_date ]
        end
      end

      # @return [String] CSS classes for a week row
      def tr_classes_for(week)
        class_names(
          "week",
          'current-week': week.include?(Date.current)
        )
      end

      # @return [String] CSS classes for a day cell
      # `p-2 align-top` are utilities and not only index.css's `.table td` rule:
      # daisyUI styles `.table` cells (`padding: .75rem 1rem`, `vertical-align`)
      # from @layer utilities, which beats the component sheet.
      def td_classes_for(day)
        class_names(
          "day", "p-2", "align-top",
          today: today?(day),
          'start-date': day == start_date,
          'prev-month': previous_month?(day),
          'next-month': next_month?(day)
        )
      end

      # @return [Hash<Date, Array>] Events grouped by date
      def sorted_events
        @sorted_events ||= EventGrouper.new(
          @events,
          start_method: @start_attribute,
          end_method: @end_attribute
        ).by_date
      end

      # @return [Array<Date>] Filtered days based on weekdays_only setting
      def filter_week(week)
        show_weekends? ? week : week.select(&:on_weekday?)
      end

      # @return [String] The phone day view's title: the locale's `date.formats.long`, which
      #   Rails and all 123 rails-i18n locales define, with the weekday in front — unless
      #   `:long` names it already, as 17 of those locales do (es-MX and 11 more Spanish).
      #   `raise:` because without it a missing key comes back as a translation_missing span.
      def day_title
        long = t("date.formats.long", raise: true)
        l(start_date, format: long.match?(/%[-_^#0-9]*[aA]/) ? long : "%A, #{long}")
      end

      # View helper methods
      def month_view?
        period == :month
      end

      def week_view?
        period == :week
      end

      def year_view?
        period == :year
      end

      def year_grid_component
        YearGrid::Component.new(
          start_date: start_date,
          events_by_date: sorted_events,
          template: template,
          template_locals: template_locals,
          show_date: show_date,
          day_url: @day_url,
          day_variant: @day_variant,
          month_summary: @month_summary,
          month_size: @month_size
        )
      end

      def hours?
        !@hours.nil? && week_view?
      end

      def hours_grid_component
        HoursGrid::Component.new(
          days: self.class.week_days(start_date, @weekdays_only),
          events_by_date: sorted_events,
          hours: @hours,
          start_attribute: @start_attribute,
          end_attribute: @end_attribute,
          template: template,
          template_locals: template_locals,
          slot_url: @slot_url,
          show_date: show_date,
          date_classes: date_display_classes
        )
      end

      def show_weekends?
        !@weekdays_only
      end

      def weekdays_only?
        !show_weekends?
      end

      # Number of days to show in header (5 for weekdays, 7 for full week)
      def header_day_count
        show_weekends? ? 7 : 5
      end

      # @return [String] CSS classes for date display
      def date_display_classes
        class_names(
          month_view? ? "font-semibold float-right text-lg" : "text-2xl font-bold",
          @weekly_title_class
        )
      end

      # @return [String] CSS classes for the card that frames the grid
      def card_class
        case period
        when :year then "year-view"
        when :month then "month-view"
        else hours? ? "week-view hours-view" : "week-view"
        end
      end

      private

      # Raises, like `month_size:`: written in code, and a host's own `period:` would
      # otherwise lose without a word to the calendar's `:week`.
      def template_locals!(locals)
        taken = locals.keys.map(&:to_s) & TEMPLATE_LOCALS
        return locals if taken.empty?

        raise ArgumentError,
              "#{self.class}: template_locals cannot name #{taken.join(', ')}; the calendar passes them itself."
      end

      # Raises, like `month_size:`: written in code, never read off a query string.
      def hours!(value)
        return if value.nil?
        return value if value.is_a?(Range) && value.begin.is_a?(Integer) && value.end.is_a?(Integer) &&
                        value.begin >= 0 && value.end <= 24 && value.begin < value.end

        raise ArgumentError, "#{self.class}: hours must be a range of whole hours within 0..24, like 8..18; " \
                             "got #{value.inspect}."
      end

      def month_date_range
        (start_date.beginning_of_month.beginning_of_week..start_date.end_of_month.end_of_week).to_a
      end

      def today?(day)
        Date.current == day
      end

      def previous_month?(day)
        month_view? && start_date.month != day.month && day < start_date
      end

      def next_month?(day)
        month_view? && start_date.month != day.month && day > start_date
      end
    end

    # Handles grouping events by date, supporting multi-day events
    class EventGrouper
      def initialize(events, start_method: :start_time, end_method: :end_time)
        @events = events || []
        @start_method = start_method
        @end_method = end_method
      end

      # @return [Hash<Date, Array>] Events indexed by date
      def by_date
        @by_date ||= build_date_index
      end

      private

      def build_date_index
        index = Hash.new { |h, k| h[k] = [] }

        valid_events.sort_by { |e| e.public_send(@start_method) }.each do |event|
          date_range_for(event).each { |date| index[date] << event }
        end

        index
      end

      def valid_events
        @events.reject { |e| e.public_send(@start_method).nil? }
      end

      def date_range_for(event)
        event_start = event.public_send(@start_method).to_date
        event_end = event_end_date(event, event_start)
        (event_start..event_end)
      end

      def event_end_date(event, fallback)
        return fallback unless event.respond_to?(@end_method)

        event.public_send(@end_method)&.to_date || fallback
      end
    end
  end
end
