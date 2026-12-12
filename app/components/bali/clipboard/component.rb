# frozen_string_literal: true

module Bali
  module Clipboard
    class Component < ApplicationViewComponent
      BASE_CLASSES = "clipboard-component inline-flex items-stretch max-w-full"

      renders_one :trigger, Trigger::Component
      renders_one :source, Source::Component
      renders_one :success_content, SuccessContent::Component

      # @param value [#to_s, nil] What the button copies, as written, line breaks included.
      #   It takes precedence over the source, which is then only what is shown. With no
      #   source, the Clipboard is just its button, for a value the page shows its own way.
      #   `index.js` reads it as the `value` Stimulus value.
      def initialize(value: nil, **options)
        @value = value&.to_s
        @options = detach_data(options)
      end

      # `index.js` copies the value, else the source's text: with neither, the click does nothing.
      def before_render
        return if @value || source?

        raise ArgumentError, "Bali::Clipboard::Component has nothing to copy: pass `value:` or a `with_source` slot."
      end

      private

      attr_reader :options

      # Assigned rather than prepended: `prepend_data_attribute` strips, and the value is
      # copied as written. A string, because Rails writes any other data value as JSON.
      def component_attributes
        opts = prepend_class_name(options, BASE_CLASSES)
        opts = prepend_controller(opts, "clipboard")
        opts[:data][:clipboard_value_value] = @value
        opts
      end
    end
  end
end
