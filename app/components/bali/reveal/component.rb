# frozen_string_literal: true

module Bali
  module Reveal
    class Component < ApplicationViewComponent
      # No `select-none`: on the root it covered the revealed content too (#1692),
      # and the trigger does not need it — Chromium starts no selection inside a
      # <button>, by double click or by drag, measured with and without the class.
      BASE_CLASSES = "reveal-component group"
      OPENED_CLASS = "is-revealed"
      # Each one names a pair of rules in reveal/index.css: past that width the
      # trigger is hidden and the content shown.
      OPEN_FROM_CLASSES = {
        sm: "reveal-open-from-sm",
        md: "reveal-open-from-md",
        lg: "reveal-open-from-lg",
        xl: "reveal-open-from-xl",
        "2xl": "reveal-open-from-2xl"
      }.freeze

      # The trigger needs the id of the region it controls and the initial open
      # state; both are the parent's to know, so the slot is built here rather
      # than declared as a bare component class.
      renders_one :trigger, ->(**trigger_options) {
        Reveal::Trigger::Component.new(
          controls: content_id, expanded: opened, **trigger_options
        )
      }

      # @param content_class [String, nil] Extra classes for the revealed content box.
      #   Its bottom gap is `.reveal-content` in reveal/index.css (@layer components),
      #   so a utility passed here beats it: `content_class: "mb-0"` for a tight
      #   accordion. Whether it shows is in that sheet too, so `content_class:
      #   "lg:contents"` wins open or shut (#1672). So does any other class that
      #   sets `display`, a Tailwind one (`grid`, `flex`) or a daisyUI component
      #   (`card`, `menu`, `fieldset`), and it would show the box shut too: put
      #   those on a child. The same goes for the trigger's `class:` (`btn`).
      # @param open_from [Symbol, nil] Breakpoint (`:sm`, `:md`, `:lg`, `:xl`,
      #   `:"2xl"`) from which the trigger is hidden and the content always shown.
      def initialize(opened: false, content_class: nil, open_from: nil, **options)
        @opened = opened
        @content_class = content_class
        @open_from_class = open_from_class_for(open_from)
        @options = options
      end

      private

      attr_reader :opened, :content_class, :open_from_class, :options

      def open_from_class_for(breakpoint)
        return if breakpoint.blank?

        OPEN_FROM_CLASSES.fetch(breakpoint.to_sym) do
          raise ArgumentError,
                "#{self.class.name}: unknown open_from #{breakpoint.inspect}. " \
                "Use one of #{OPEN_FROM_CLASSES.keys.map(&:inspect).join(', ')}."
        end
      end

      def content_id
        @content_id ||=
          if options[:id].present?
            "#{options[:id]}-content"
          else
            "reveal-content-#{SecureRandom.hex(4)}"
          end
      end

      def component_classes
        class_names(
          BASE_CLASSES,
          { OPENED_CLASS => opened },
          open_from_class,
          options[:class]
        )
      end

      def component_options
        options
          .except(:class)
          .merge(class: component_classes)
          .tap { |opts| prepend_controller(opts, "reveal") }
      end

      # Shut, open and the gap under it are `.reveal-content` in reveal/index.css,
      # not utilities here, for the same cascade reason as the trigger's spacing.
      def content_classes
        class_names("reveal-content", content_class)
      end
    end
  end
end
