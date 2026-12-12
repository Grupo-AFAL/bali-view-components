# frozen_string_literal: true

module Bali
  module Overflow
    # A box with a maximum height whose content scrolls inside it. While it hides
    # content below, its bottom fades and a button under it shows it whole.
    #
    #   render Bali::Overflow::Component.new(show_all: t('.show_all_lines')) do
    #     tag.ol { ... }
    #   end
    class Component < ApplicationViewComponent
      # @param show_all [String, nil] Text of the button that shows the box whole
      #   (default: translated «Show all»).
      # @param content_class [String, nil] Extra classes for the box. Its 20rem
      #   maximum height is `.overflow-content` in overflow/index.css (@layer
      #   components), so a `max-h-*` passed here beats it, and opening the box
      #   still takes it away.
      # @param actions_class [String, nil] Extra classes for the row under the
      #   box that holds the button; `lg:hidden` keeps the box cut from `lg`
      #   with no button.
      # @param aria_label [String, nil] Accessible name of the box, a region
      #   with a tab stop (default: translated «Scrollable content»).
      def initialize(show_all: nil, content_class: nil, actions_class: nil, aria_label: nil, **options)
        @show_all = show_all
        @content_class = content_class
        @actions_class = actions_class
        @aria_label = aria_label
        @options = prepend_controller(prepend_class_name(detach_data(options), "overflow-component"), "overflow")
      end

      private

      attr_reader :content_class, :actions_class, :options

      def show_all
        @show_all.presence || t("bali_view.overflow.show_all")
      end

      def aria_label
        @aria_label.presence || t("bali_view.overflow.label")
      end

      def content_id
        @content_id ||= "#{options[:id] || "overflow-#{SecureRandom.hex(4)}"}-content"
      end

      def content_classes
        class_names("overflow-content", content_class)
      end

      def actions_classes
        class_names("overflow-actions", actions_class)
      end
    end
  end
end
