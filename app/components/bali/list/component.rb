# frozen_string_literal: true

module Bali
  module List
    class Component < ApplicationViewComponent
      BASE_CLASSES = "list"
      BORDERED_CLASSES = "border border-base-300 rounded-box"

      RELAXED_SPACING_DEPRECATED = "Bali::List(relaxed_spacing:) never changed the spacing and " \
                                   "is removed in Bali 4.0. Drop the keyword."

      renders_many :items, Item::Component

      # @param borderless [Boolean] Drops the outer border and rounded box.
      # @param relaxed_spacing [Boolean, nil] @deprecated Removed in Bali 4.0, and ignored: daisyUI
      #   already pads `.list-row` by the same 1rem.
      def initialize(borderless: false, relaxed_spacing: nil, **options)
        Bali.deprecator.warn(RELAXED_SPACING_DEPRECATED) unless relaxed_spacing.nil?

        @borderless = borderless
        @options = options
      end

      private

      attr_reader :options

      def list_classes
        class_names(BASE_CLASSES, BORDERED_CLASSES => !@borderless)
      end

      def component_options
        prepend_class_name(options, list_classes)
      end
    end
  end
end
