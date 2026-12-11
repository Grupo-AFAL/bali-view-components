# frozen_string_literal: true

module Bali
  class FormBuilder < ActionView::Helpers::FormBuilder
    module ErrorSummaryFields
      # Renders a summary of all validation errors for the form's model.
      #
      # @param title [String, nil] Optional title displayed above the error list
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
      # `autofocus` on a `tabindex="-1"` summary, and no controller: after a 422
      # the focus stayed on `<body>` (#1626), and Turbo focuses the first
      # `[autofocus]` after a page or frame render (a stream, only when nothing
      # holds the focus), as Bali's drawer and modal do when they paint the
      # response. Turbo skips it on a morph refresh. `autofocus: false` opts out.
      def error_summary(title: nil, **options)
        return "".html_safe unless object.respond_to?(:errors) && object.errors.any?

        @template.render(
          Bali::Form::Errors::Component.new(
            model: object,
            title: title,
            **options.with_defaults(tabindex: -1, autofocus: true)
          )
        )
      end
    end
  end
end
