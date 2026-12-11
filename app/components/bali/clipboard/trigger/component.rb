# frozen_string_literal: true

module Bali
  module Clipboard
    module Trigger
      class Component < ApplicationViewComponent
        BASE_CLASSES = "clipboard-trigger btn btn-ghost " \
                       "rounded-l-none rounded-r-lg border border-base-300 " \
                       "hover:bg-base-content/8 transition-colors"
        STANDALONE_CLASSES = "clipboard-trigger btn btn-ghost " \
                             "rounded-lg border border-base-300 " \
                             "hover:bg-base-content/8 transition-colors"

        attr_reader :text

        def initialize(text = nil, square: nil, **options)
          @text = text
          @square = square
          @options = options
        end

        # Called by Clipboard::Component when there is no source on its left to join.
        def standalone!
          @standalone = true
        end

        private

        attr_reader :options

        def trigger_classes
          class_names(
            @standalone ? STANDALONE_CLASSES : BASE_CLASSES,
            { "btn-square" => square? },
            options[:class]
          )
        end

        def trigger_attributes
          opts = options.except(:class)
          opts[:class] = trigger_classes
          opts = prepend_data_attribute(opts, "clipboard-target", "button")
          opts = prepend_action(opts, "click->clipboard#copy")
          opts[:type] = :button
          opts[:'aria-label'] = default_aria_label if icon_only? && !host_label?
          opts
        end

        # Auto-detect if button should be square (icon-only, no text)
        def square?
          return @square unless @square.nil?

          text.blank?
        end

        # A trigger with text, visible or `sr-only`, is named by it: an aria-label would
        # replace the words a voice-control user reads on the button (WCAG 2.5.3).
        def icon_only?
          text.blank? && strip_tags(content.to_s).blank?
        end

        def host_label?
          aria = options[:aria] || {}
          [ options[:'aria-label'], options["aria-label"], aria[:label], aria["label"] ].any?(&:present?)
        end

        def default_aria_label
          I18n.t("bali_view.clipboard.copy_label")
        end
      end
    end
  end
end
