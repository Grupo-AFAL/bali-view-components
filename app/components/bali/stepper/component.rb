# frozen_string_literal: true

module Bali
  module Stepper
    class Component < ApplicationViewComponent
      BASE_CLASSES = "steps"

      ORIENTATIONS = {
        horizontal: "steps-horizontal",
        vertical: "steps-vertical"
      }.freeze

      renders_many :steps, ->(title:, **options) do
        @index += 1
        Step::Component.new(
          title: title,
          current: current,
          index: @index,
          color: color,
          **options
        )
      end

      attr_reader :current, :orientation, :color

      # @param label [String, nil] Accessible name of the `<nav>` the list is
      #   wrapped in once any step has an `href:`. Defaults to
      #   `bali_view.stepper.navigation`. Ignored when no step links.
      def initialize(current: 0, orientation: :horizontal, color: :primary, label: nil, **options)
        @index = -1
        @current = current
        @orientation = orientation
        @color = color
        @label = label
        @options = options
      end

      # Some steps may link and others not — going back to a finished step
      # while the next ones are still closed is the common case.
      def navigation?
        steps.any? { |step| step.href.present? }
      end

      def nav_label
        @label || I18n.t("bali_view.stepper.navigation")
      end

      private

      attr_reader :options

      def nav_wrapper(&)
        navigation? ? tag.nav("aria-label": nav_label, &) : capture(&)
      end

      def component_classes
        class_names(
          BASE_CLASSES,
          ORIENTATIONS.fetch(orientation, ORIENTATIONS[:horizontal]),
          options[:class]
        )
      end

      def component_options
        options.except(:class).merge(class: component_classes)
      end
    end
  end
end
