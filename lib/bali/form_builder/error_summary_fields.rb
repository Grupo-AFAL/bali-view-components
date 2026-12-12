# frozen_string_literal: true

module Bali
  class FormBuilder < ActionView::Helpers::FormBuilder
    module ErrorSummaryFields
      FOCUS_CONTROLLER = "focus-on-connect"

      # Renders a summary of all validation errors for the form's model.
      #
      # @param title [String, nil] Optional title displayed above the error list
      # @param autofocus [Boolean] Whether the summary takes the focus when it is
      #   drawn — on every render that carries errors, whatever the request. `false`
      #   leaves the focus where it is.
      # @param options [Hash] Additional options passed to the component
      # @return [String] The rendered error summary HTML, or empty string if no errors
      #
      # @example Basic usage
      #   <%= f.error_summary %>
      #
      # @example With custom title
      #   <%= f.error_summary(title: "Please fix the following errors:") %>
      #
      # `respond_to?` and not `object&.errors`: `form_with url: ..., scope: :thing`
      # — a form with no model behind it — leaves `object` as **false**, not nil,
      # and safe navigation does not catch false. `undefined method 'errors' for
      # false`, on the render that OPENS the screen (#1111). Every other helper in
      # the builder already guards this way; this one was the exception.
      #
      # After a 422 the focus stayed on `<body>` (#1626). Both halves are needed:
      # `[autofocus]` is what Turbo's page and frame renders and Bali's drawer and
      # modal read, and a drawer that finds none focuses its first field instead;
      # `focus-on-connect` covers the morph render, which ignores `autofocus` and is
      # the one a 422 takes on a page with `turbo-refresh-method: morph`.
      def error_summary(title: nil, autofocus: true, **options)
        return "".html_safe unless object.respond_to?(:errors) && object.errors.any?

        options = detach_data(options.with_defaults(tabindex: -1))
        if autofocus
          options = prepend_values(prepend_controller(options, FOCUS_CONTROLLER), FOCUS_CONTROLLER, focus: true)
          options[:autofocus] = true
        end

        @template.render(Bali::Form::Errors::Component.new(model: object, title: title, **options))
      end
    end
  end
end
