# frozen_string_literal: true

module Bali
  module Calendar
    module HoursGrid
      # The week view with `hours:` — an hour column on the left and every timed event at its
      # time and of its length, side by side with the ones it overlaps. Positions travel as CSS
      # custom properties (`--start`, `--length`, `--lane`, `--lanes`, in hours and lanes) and
      # ../index.css turns them into lengths: Tailwind only emits classes it finds as literals,
      # so a computed `top-[…]` would compile to nothing.
      class Component < ApplicationViewComponent
        SLOT_MINUTES = 30
        # A block is never drawn shorter than this, so its time line fits.
        MIN_MINUTES = 30

        Block = Data.define(:event, :from, :to, :lane, :lanes)
        Slot = Data.define(:href, :style, :text, :label)

        # rubocop:disable Metrics/ParameterLists
        def initialize(days:, events_by_date:, hours:, start_attribute:, end_attribute:, template: nil,
                       template_locals: {}, slot_url: nil, show_date: true, date_classes: nil)
          # rubocop:enable Metrics/ParameterLists
          @days = days
          @events_by_date = events_by_date
          @minimum_hours = hours
          @start_attribute = start_attribute
          @end_attribute = end_attribute
          @template = template
          @template_locals = template_locals
          @slot_url = slot_url
          @show_date = show_date
          @date_classes = date_classes
        end

        attr_reader :days, :template, :template_locals, :show_date, :date_classes

        # The hours asked for, widened to every timed event of the week: an event at 7:00
        # under `hours: 8..18` starts the grid at 7 rather than going unseen. One range for
        # the whole week, so the days' rows line up with the hour column.
        def hours
          @hours ||= begin
            timed = days.flat_map { timed_events_on(it) }
            first = [ @minimum_hours.begin, *timed.map { from_hour(it).floor } ].min
            last = [ @minimum_hours.end, *timed.map { to_hour(it).ceil } ].max
            first..last
          end
        end

        def hour_count
          hours.end - hours.begin
        end

        def hour_labels
          (hours.begin...hours.end).map { format("%02d:00", it) }
        end

        # Events with no time of day (a Date) and events that run past their own day: a
        # column of hours has nowhere honest to put either, so they go in the row above it.
        # Without a template only the ones with a span to print: a date's block would be empty.
        def all_day_events_on(day)
          (@all_day_events ||= {})[day] ||= events_on(day).reject { timed?(it) }.select { last_day(it) >= day }
                                                          .select { template.present? || all_day_range(it) }
        end

        def all_day?
          days.any? { all_day_events_on(it).any? }
        end

        # @return [Array<Block>] The day's timed events in the order they start, each with
        #   its lane and the lane count of the group of events it overlaps.
        def blocks_on(day)
          (@blocks ||= {})[day] ||= begin
            spans = timed_events_on(day).map { [ it, from_hour(it), to_hour(it) ] }
            overlapping(spans.sort_by { |_, from, to| [ from, -to ] }).flat_map { lanes_for(it) }
          end
        end

        # Under an hour a block has room for one line (measured with the preview's `Bali::Tag`:
        # 45 minutes clipped it under the time line), so time and content go side by side.
        def block_classes(block)
          class_names("calendar-event", "is-compact" => block.to - block.from < 1)
        end

        def block_style(block)
          css_vars(start: block.from - hours.begin, length: block.to - block.from,
                   lane: block.lane, lanes: block.lanes)
        end

        def time_range(block)
          start = event_start(block.event)
          finish = event_end(block.event)
          return clock(start) if finish.nil? || finish <= start

          "#{clock(start)} – #{clock(finish)}"
        end

        def datetime(event)
          event_start(event).iso8601
        end

        # The span of an event in the all-day row that has one. Bare only for a night that ends
        # before its start time came round again — «22:00 → 01:00»; anything longer carries the
        # weekdays, «lun 09:00 → mar 17:00», which bare would read as eight hours. nil for a
        # date and for midnight to midnight, which have no time of day to show.
        def all_day_range(event)
          start = event_start(event)
          finish = event_end(event)
          return unless start.acts_like?(:time) && finish.acts_like?(:time)
          return if start == start.beginning_of_day && finish == finish.beginning_of_day

          if finish.to_date == start.to_date + 1 && finish.seconds_since_midnight < start.seconds_since_midnight
            "#{clock(start)} → #{clock(finish)}"
          else
            "#{weekday_time(start)} → #{weekday_time(finish)}"
          end
        end

        # @return [Array<Slot>] Every half hour of the grid that no event of the day touches and
        #   `slot_url` returns a URL for. Times are the wall clock's, as the labels are: on the
        #   day a clock goes back, adding minutes to midnight lands an hour early from then on.
        def slots_on(day)
          return [] unless @slot_url

          blocks = blocks_on(day)
          midnight = day.in_time_zone
          weekday = I18n.t("date.day_names")[day.wday]
          (0...(hour_count * 60 / SLOT_MINUTES)).filter_map do |index|
            minutes = (hours.begin * 60) + (index * SLOT_MINUTES)
            from = minutes / 60.0
            next if blocks.any? { it.from < from + (SLOT_MINUTES / 60.0) && it.to > from }

            time = midnight.change(hour: minutes / 60, min: minutes % 60)
            href = @slot_url.call(time)
            next if href.blank?

            Slot.new(href:, style: css_vars(at: index * SLOT_MINUTES / 60.0), text: "+ #{clock(time)}",
                     label: I18n.t("bali_view.calendar.hours.slot", time: clock(time), weekday:, day: day.day))
          end
        end

        # How far down today's column the current time is, while it falls within the grid.
        def now_at(day)
          return unless day == Date.current

          now = Time.current
          at = now.hour + (now.min / 60.0)
          css_vars(at: at - hours.begin) if at >= hours.begin && at < hours.end
        end

        def label_style(index)
          css_vars(at: index)
        end

        def grid_style
          css_vars(hours: hour_count)
        end

        def cell_classes(day)
          class_names("day p-2 align-top", today: day == Date.current)
        end

        private

        # `#fetch` and not `#[]`: the calendar's hash writes every key it is asked for.
        def events_on(day)
          @events_by_date.fetch(day, [])
        end

        # Only on the day it starts: the calendar also files an event that ends at midnight
        # under the next date.
        def timed_events_on(day)
          events_on(day).select { timed?(it) && event_start(it).to_date == day }
        end

        # Within its own day, ending at the latest at the next midnight — but not from midnight
        # to midnight, which is how Outlook stores an all-day event.
        def timed?(event)
          start = event_start(event)
          return false unless start.acts_like?(:time)

          finish = event_end(event)
          midnight = start.beginning_of_day + 1.day
          finish.nil? || finish < midnight || (finish == midnight && start > start.beginning_of_day)
        end

        # An end at midnight closes the day before it.
        def last_day(event)
          finish = event_end(event) || event_start(event)
          return finish.to_date unless finish.acts_like?(:time) && finish == finish.beginning_of_day

          [ finish.to_date - 1, event_start(event).to_date ].max
        end

        def event_start(event)
          event.public_send(@start_attribute)
        end

        def event_end(event)
          event.public_send(@end_attribute) if event.respond_to?(@end_attribute)
        end

        # Hours from midnight on the event's own clock, not converted to Time.zone: the
        # calendar files the event under that clock's date.
        def from_hour(event)
          start = event_start(event)
          start.hour + (start.min / 60.0)
        end

        # On the wall clock too, not elapsed time: elapsed, a block across a clock change is an
        # hour longer or shorter than the hours it is printed against.
        def to_hour(event)
          start = event_start(event)
          finish = event_end(event)
          wall = if finish.nil? || finish <= start then from_hour(event)
          elsif finish.to_date > start.to_date then 24
          else finish.hour + (finish.min / 60.0)
          end
          [ [ wall, from_hour(event) + (MIN_MINUTES / 60.0) ].max, 24 ].min
        end

        # Groups of spans that overlap, directly or through another one.
        def overlapping(spans)
          spans.each_with_object([]) do |span, groups|
            groups << [] if groups.empty? || span[1] >= groups.last.map(&:last).max
            groups.last << span
          end
        end

        def lanes_for(group)
          ends = []
          placed = group.map do |event, from, to|
            lane = ends.index { it <= from } || ends.size
            ends[lane] = to
            [ event, from, to, lane ]
          end
          placed.map { |event, from, to, lane| Block.new(event:, from:, to:, lane:, lanes: ends.size) }
        end

        def weekday_time(time)
          "#{I18n.t('date.abbr_day_names')[time.wday]} #{clock(time)}"
        end

        def clock(time) = time.strftime("%H:%M")

        def css_vars(**vars)
          vars.map { |name, value| "--#{name}:#{value.is_a?(Float) ? value.round(4) : value}" }.join(";")
        end
      end
    end
  end
end
