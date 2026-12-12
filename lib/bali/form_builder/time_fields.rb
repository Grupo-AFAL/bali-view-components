# frozen_string_literal: true

module Bali
  class FormBuilder < ActionView::Helpers::FormBuilder
    module TimeFields
      TIME_WRAPPER_OPTIONS = {
        'data-datepicker-enable-time-value': true,
        'data-datepicker-no-calendar-value': true
      }.freeze

      OPTION_TO_DATA_ATTRIBUTE = {
        seconds: "data-datepicker-enable-seconds-value",
        time_24hr: "data-datepicker-time24hr-value",
        min_time: "data-datepicker-min-time-value",
        max_time: "data-datepicker-max-time-value"
      }.freeze

      def time_group(method, **options)
        @template.render(Bali::FieldGroupWrapper::Component.new(self, method, options)) do
          grouped_date_control(method, time_options(method, options))
        end
      end

      def time_field(method, options = {})
        date_field(method, time_options(method, options))
      end

      private

      def time_options(method, options)
        options.merge(
          wrapper_options: merged_time_options(TIME_WRAPPER_OPTIONS, options),
          value: formatted_time_value(method, options[:value])
        )
      end

      # DatetimeFields builds its wrapper here too, from its own base. An option replaces its
      # attribute in `wrapper_options:` under either spelling of the key, String or Symbol: both
      # would render, and a parser keeps the first. SharedDateUtils#build_wrapper_options does
      # the same for the date options.
      def merged_time_options(base, options)
        base_options = base.merge(options[:wrapper_options] || {})

        OPTION_TO_DATA_ATTRIBUTE.each_with_object(base_options.dup) do |(key, attr), result|
          next if options[key].blank?

          result.reject! { |name, _| name.to_s == attr }
          result[attr] = options[key]
        end
      end

      def formatted_time_value(method, explicit_value)
        value = explicit_value || object&.public_send(method)
        return nil if value.blank?

        formatted = value.respond_to?(:strftime) ? value.strftime("%H:%M:%S") : value.to_s

        # Flatpickr requires a date component for time-only fields
        formatted.include?(" ") ? formatted : "#{Date.current} #{formatted}"
      end
    end
  end
end
