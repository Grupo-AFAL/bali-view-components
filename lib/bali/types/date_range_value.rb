# frozen_string_literal: true

require_relative "../date_range_presets"

module Bali
  module Types
    class DateRangeValue < ActiveRecord::Type::String
      # flatpickr joins a range with its locale's `rangeSeparator`, and the datepicker controller
      # loads that locale by language (`DatepickerController.LOCALES`): Spanish for `es` and every
      # `es-*`, flatpickr's own English for the rest. A language added there is added here.
      SEPARATORS = { "es" => " a " }.freeze

      def self.separator
        SEPARATORS.fetch(I18n.locale.to_s.downcase.split(/[-_]/).first, " to ")
      end

      def cast(value)
        normalize_date_range(value)
      end

      def serialize(value)
        value
      end

      private

      def normalize_date_range(range)
        return if range.blank?
        return range unless range.is_a? String

        # A named period is checked first and before any parsing, because `today` and
        # `this_month` are names, not dates, and only this branch knows that.
        #
        # Nothing that used to cast to a usable range casts differently now — measured
        # token by token. Three of the five (`today`, `this_week`, `last_7_days`) reached
        # `Time.zone.parse`, came back nil and raised NoMethodError on `beginning_of_day`.
        # The other two did produce a range, and both were garbage: `Date._parse` reads
        # the "mon" inside `this_month` as a weekday and yields today, and it pulls
        # `mday: 30` out of `last_30_days` and yields the 30th of the current month. Those
        # are the only two strings whose result changes, from a silently wrong day to the
        # period they name. See Bali::DateRangePresets.
        preset = Bali::DateRangePresets.resolve(range)
        return preset if preset

        return parse_stringify_range(range) if range.include?("..")

        # A single date searches that whole day.
        parts = range.split(self.class.separator)
        start_time = parse_time(parts.first)
        end_time = parse_time(parts.last)
        start_time.beginning_of_day..end_time.end_of_day if start_time && end_time
      end

      # An end given and unreadable makes the whole range unreadable: read as open, it would
      # filter "from January" for `2026-01-01..garbage`.
      def parse_stringify_range(range)
        start_range, end_range = range.split("..", 2).map(&:presence)
        start_time = parse_time(start_range)
        end_time = parse_time(end_range)
        return if start_time.nil? && end_time.nil?
        return if (start_range && start_time.nil?) || (end_range && end_time.nil?)

        start_time..end_time
      end

      # nil for a date nobody can read: the range is then no filter (#1601). `Date::Error`, on a
      # month 13, is an `ArgumentError`.
      def parse_time(value)
        Time.zone.parse(value) if value.present?
      rescue ArgumentError
        nil
      end
    end
  end
end
