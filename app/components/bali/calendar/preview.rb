# frozen_string_literal: true

module Bali
  module Calendar
    # Sibling constants in full — `Bali::Calendar::Component`: Lookbook keeps this
    # class across a `reload!`, so a short form resolves against a namespace
    # Zeitwerk already discarded (#843).
    class Preview < ApplicationViewComponentPreview
      # Interactive calendar preview
      # ---------------------------
      # Use the controls to explore different calendar configurations.
      #
      # @param period select { choices: [month, week] }
      # @param start_date text "Any string; unparseable input falls back to today"
      # @param weekdays_only toggle "Show only Monday-Friday"
      # @param show_date toggle "Display day numbers"
      # @param with_events toggle "Display sample events"
      # @param today toggle "Draw a «Today» link in the header"
      # @param week_range toggle "In a week, title the header with the days shown"
      # rubocop:disable Metrics/ParameterLists
      def default(period: :month, start_date: nil, weekdays_only: false, show_date: true,
                  with_events: false, today: false, week_range: false)
        # rubocop:enable Metrics/ParameterLists
        events = with_events ? sample_events : []
        event_template = with_events ? 'bali/calendar/previews/template' : nil

        render(Bali::Calendar::Component.new(
                 start_date: start_date,
                 period: period,
                 weekdays_only: ActiveModel::Type::Boolean.new.cast(weekdays_only),
                 show_date: ActiveModel::Type::Boolean.new.cast(show_date),
                 events: events,
                 template: event_template
               )) do |c|
          c.with_header(route_path: '/lookbook',
                        today: ActiveModel::Type::Boolean.new.cast(today),
                        week_range: ActiveModel::Type::Boolean.new.cast(week_range))
        end
      end

      # Hours
      # -----
      # `hours: 8..18` on a week: an hour column on the left and each timed event at its
      # time, side by side with the ones it overlaps. The early call and the late session
      # widen the grid past 8:00–18:00; Thursday's morning needs four lanes; the holiday (a
      # Date), the off-site (three days) and the night shift (past midnight) sit in the
      # all-day row. `slot_url:` turns each empty half hour into a link: hover one.
      #
      # @param start_time text "Any date in the week to draw"
      # @param weekdays_only toggle "Show only Monday-Friday"
      # @param with_slot_url toggle "Link the empty half hours"
      def hours(start_time: nil, weekdays_only: true, with_slot_url: true)
        monday = (start_time.presence || Date.current).to_date.beginning_of_week
        path = '/lookbook/preview/bali/calendar/hours'

        render(Bali::Calendar::Component.new(
                 start_date: monday,
                 period: :week,
                 weekdays_only: ActiveModel::Type::Boolean.new.cast(weekdays_only),
                 hours: 8..18,
                 events: hours_sample_events(monday),
                 template: 'bali/calendar/previews/template',
                 slot_url: (->(time) { "#{path}?start_time=#{time.to_date}&slot=#{time.strftime('%H:%M')}" } if
                   ActiveModel::Type::Boolean.new.cast(with_slot_url))
               )) do |c|
          c.with_header(route_path: path, period_switch: false, today: true, week_range: true)
        end
      end

      # Own header bar
      # --------------
      # A block given to `with_header` replaces Bali's bar — arrows, title and switch — with
      # the host's own, drawn inside the calendar's card above the grid: here previous,
      # «Today» and next, the days shown, and a view switch of the host's.
      #
      # @param start_date text "Any date in the week to draw"
      def own_header(start_date: nil)
        render_with_template(locals: { monday: (start_date.presence || Date.current).to_date.beginning_of_week,
                                       events: sample_events })
      end

      # Year view
      # ---------
      # Twelve miniature months. The three lambdas are optional; turn them off to
      # see the bare on/off map. Resize the pane: the month count follows the container.
      #
      # @param start_date text "Any date in the year to draw"
      # @param month_size select { choices: [xs, sm, md, lg, xl] }
      # @param show_date toggle "Display day numbers"
      # @param weekdays_only toggle "Ignored by the year view — the grid stays at seven columns"
      # @param with_events toggle "Display sample events (and their hover cards)"
      # @param with_day_url toggle "Make days with events navigate somewhere"
      # @param with_day_variant toggle "Colour each day from its events"
      # @param with_month_summary toggle "Label each month with its event count"
      # @param bounded toggle "Limit navigation to the drawn year: both arrows go disabled"
      # rubocop:disable Metrics/ParameterLists
      def year(start_date: nil, month_size: :md, show_date: true, weekdays_only: false,
               with_events: true, with_day_url: true, with_day_variant: true,
               with_month_summary: true, bounded: false)
        # rubocop:enable Metrics/ParameterLists
        with_events = ActiveModel::Type::Boolean.new.cast(with_events)
        bounded = ActiveModel::Type::Boolean.new.cast(bounded)
        first_day = (start_date.presence || Date.current).to_date.beginning_of_year

        render(Bali::Calendar::Component.new(
                 start_date: first_day,
                 period: :year,
                 month_size: month_size,
                 weekdays_only: ActiveModel::Type::Boolean.new.cast(weekdays_only),
                 show_date: ActiveModel::Type::Boolean.new.cast(show_date),
                 events: with_events ? year_sample_events(first_day.year) : [],
                 template: with_events ? 'bali/calendar/previews/template' : nil,
                 day_url: (day_url_lambda if ActiveModel::Type::Boolean.new.cast(with_day_url)),
                 day_variant: (day_variant_lambda if ActiveModel::Type::Boolean.new.cast(with_day_variant)),
                 month_summary: (month_summary_lambda if ActiveModel::Type::Boolean.new.cast(with_month_summary))
               )) do |c|
          c.with_header(route_path: '/lookbook', period_switch: %i[month year],
                        min_date: (first_day if bounded), max_date: (first_day.end_of_year if bounded))
        end
      end

      # Template locals
      # ---------------
      # `template_locals:` hands the day template what the page worked out once for all the
      # days — here, which of them are holidays — beside `events:`, `period:` and `day:`.
      #
      # @param period select { choices: [month, week] }
      def template_locals(period: :month)
        first = Date.current.beginning_of_month

        render(Bali::Calendar::Component.new(
                 start_date: first,
                 period: period,
                 events: sample_events,
                 template: 'bali/calendar/previews/day_with_holidays',
                 template_locals: { holidays: [ first + 2.days, first + 15.days ] }
               )) do |c|
          c.with_header(route_path: '/lookbook')
        end
      end

      # Phone
      # -----
      # What a host that sets `request.variant = :mobile` gets for a month, a week or a day:
      # that one day, with an arrow either side of its title that steps a day through the
      # header's route. A year stays a year.
      #
      # @display variant mobile
      # @param start_date text "Any string; unparseable input falls back to today"
      # @param with_events toggle "Display sample events"
      def mobile(start_date: nil, with_events: false)
        with_events = ActiveModel::Type::Boolean.new.cast(with_events)

        render(Bali::Calendar::Component.new(
                 start_date: start_date,
                 events: with_events ? sample_events : [],
                 template: with_events ? 'bali/calendar/previews/template' : nil
               )) do |c|
          c.with_header(route_path: '/lookbook')
        end
      end

      # Calendar with footer
      # --------------------
      # Demonstrates the footer slot for custom content below the calendar.
      def with_footer
        render(Bali::Calendar::Component.new(
                 start_date: Date.current,
                 weekdays_only: true,
                 period: :month,
                 show_date: true
               )) do |c|
          c.with_header(route_path: '/lookbook')
          c.with_footer do
            render(Bali::Tag::Component.new(text: 'Custom footer content', color: :primary))
          end
        end
      end

      # Calendar without navigation
      # ---------------------------
      # Shows calendar without the header navigation controls.
      # Useful when embedding in contexts where navigation is handled externally.
      def without_header
        render(Bali::Calendar::Component.new(
                 start_date: Date.current,
                 weekdays_only: true,
                 period: :month,
                 show_date: true
               ))
      end

      private

      # One long name: the month view's `table-fixed` cell is the narrowest place
      # the partial renders.
      def sample_events
        [
          build_event(Date.current, 'Today Event', nil),
          build_event(Date.current - 1.day, 'Yesterday', nil),
          build_event(Date.current + 2.days, 'Upcoming, with a deliberately long name that wraps onto several lines', nil),
          build_event(Date.current - 3.days, 'Past Event', nil)
        ]
      end

      # The 12th holds two events (`has-multiple`) and a name long enough to wrap
      # in a hover card tippy caps at 350px. Keep both. `ghost` and `neutral` are in
      # the cycle so both are drawn: base-surface-steps.cy.js measures a ghost day
      # against a neutral one.
      def year_sample_events(year)
        (1..12).flat_map do |month|
          first = Date.new(year, month, 1)
          statuses = %i[success warning error info ghost neutral].rotate(month)

          [
            build_event(first + 4, "Item #{month}-A", statuses[0]),
            build_event(first + 11, "Item #{month}-B, with a deliberately long name that wraps onto several lines",
                        statuses[1]),
            build_event(first + 11, "Item #{month}-C", statuses[2]),
            build_event(first + 19, "Item #{month}-D", statuses[3])
          ]
        end
      end

      def hours_sample_events(monday)
        at = ->(day, hour, minute = 0) { Time.zone.local(monday.year, monday.month, monday.day) + day.days + hour.hours + minute.minutes }
        [
          build_timed_event(at.(0, 9), at.(0, 10, 30), 'Planning'),
          build_timed_event(at.(0, 10), at.(0, 11), 'Review, overlapping the planning', :info),
          build_timed_event(at.(0, 10, 30), at.(0, 12), 'Back in the first lane', :success),
          build_timed_event(at.(1, 7, 30), at.(1, 8, 15), 'Early call', :warning),
          build_timed_event(at.(2, 12), at.(2, 12, 15), 'Quick sync', :info),
          build_timed_event(at.(2, 15), nil, 'Reminder with no end', :ghost),
          build_timed_event(at.(3, 17, 30), at.(3, 19), 'Late session', :error),
          build_timed_event(at.(3, 9), at.(3, 11), 'Board', :primary),
          build_timed_event(at.(3, 9, 30), at.(3, 10, 30), 'Call A', :info),
          build_timed_event(at.(3, 10), at.(3, 11, 30), 'Call B', :success),
          build_timed_event(at.(3, 10, 15), at.(3, 10, 45), 'Call C', :warning),
          build_timed_event(at.(2, 22), at.(3, 1), 'Night shift, past midnight', :ghost),
          build_timed_event(at.(1, 9), at.(3, 12), 'Off-site, three days', :success),
          build_timed_event(monday + 4.days, nil, 'Holiday', :warning)
        ]
      end

      def build_timed_event(start_time, end_time, name, status = nil)
        Bali::Calendar::Previews::Event.new(start_time: start_time, end_time: end_time, name: name, status: status)
      end

      # `url` points at this preview: the only route the gem can be sure exists.
      def build_event(date, name, status)
        Bali::Calendar::Previews::Event.new(
          start_time: date, name: name, status: status,
          url: "/lookbook/preview/bali/calendar/default?start_date=#{date}"
        )
      end

      def day_url_lambda
        lambda do |day, events|
          next if events.empty?

          "/lookbook/preview/bali/calendar/default?period=month&with_events=true" \
            "&start_date=#{day}"
        end
      end

      def day_variant_lambda
        ->(_day, events) { events.first&.status }
      end

      def month_summary_lambda
        ->(_month, events) { events.size.to_s }
      end
    end
  end
end
