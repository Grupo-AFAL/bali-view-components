# frozen_string_literal: true

module Bali
  module Progress
    class Component < ApplicationViewComponent
      # No `neutral`: daisyUI's own bar is base-content, and `progress-neutral` paints a dark
      # theme's fill colour, which does not read against the track.
      COLORS = {
        primary: "progress-primary",
        secondary: "progress-secondary",
        accent: "progress-accent",
        info: "progress-info",
        success: "progress-success",
        warning: "progress-warning",
        error: "progress-error"
      }.freeze

      # ARIA 1.2 prohibits naming a generic <div>, so on the wrapper these were announced by nobody
      # (#1728): they name the <progress>. The rest of the ARIA, `aria-hidden` above all, stays on
      # the wrapper, where it hides the percentage too.
      NAMING_ARIA = %w[label labelledby describedby].freeze

      def initialize(value: 0, max: 100, color: nil, show_percentage: true, **options)
        @value = value
        @max = max
        @color = color&.to_sym
        @show_percentage = show_percentage
        @options = options
        @attributes, @aria = split_aria(options.except(:class))
      end

      def show_percentage?
        @show_percentage
      end

      def percentage_value
        return 0 if @max.zero?

        ((@value.to_f / @max) * 100).round
      end

      private

      attr_reader :value, :max, :options

      def wrapper_classes
        class_names(
          "flex items-center gap-2",
          options[:class]
        )
      end

      def wrapper_attributes
        @attributes.merge("aria" => @aria.except(*NAMING_ARIA))
      end

      def progress_aria
        naming = @aria.slice(*NAMING_ARIA)
        named_by_percentage? ? naming.merge("labelledby" => percentage_id) : naming
      end

      # With no name of its own the bar takes the visible percentage, the only text the component has.
      def named_by_percentage?
        show_percentage? && @aria.values_at("label", "labelledby").all?(&:blank?)
      end

      def percentage_id
        return unless named_by_percentage?

        @percentage_id ||= "#{options[:id] || "progress-#{SecureRandom.hex(4)}"}-percentage"
      end

      # `"aria-label":` and `aria: { label: }` are one attribute to Rails, so both spellings land in
      # one hash.
      def split_aria(given)
        attributes = given.transform_keys(&:to_s)
        aria = attributes.delete("aria").to_h.transform_keys { |key| key.to_s.tr("_", "-") }
        attributes.keys.grep(/\Aaria-/).each { |key| aria[key.delete_prefix("aria-")] = attributes.delete(key) }
        [ attributes, aria ]
      end

      def progress_classes
        class_names(
          "progress",
          "w-full",
          COLORS[@color]
        )
      end
    end
  end
end
