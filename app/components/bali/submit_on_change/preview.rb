# frozen_string_literal: true

module Bali
  module SubmitOnChange
    # The `submit-on-change` utility controller, which has no component of its own.
    # See docs/guides/controllers.md for the full catalog.
    class Preview < ApplicationViewComponentPreview
      # `data-inner-html` is why this preview became a regression test: the slim-select
      # controller used to hand such options to SlimSelect as `data`, which rewrites the native
      # <select>, and on SlimSelect 3.x that rewrite dispatched a `change` while the widget was
      # initializing. Without the connect guard the form submitted before anyone touched it.
      # 4.5.0 dispatched none and, since #1495, nothing rewrites the <select>.
      # Integer values because `form_records.select` is an integer column, so the widget
      # comes back showing whatever the last submit sent.
      OPTIONS = [
        ['Drama', 1, { 'data-inner-html' => '<span class="flex items-center gap-2">🎭 Drama</span>' }],
        ['Comedy', 2, { 'data-inner-html' => '<span class="flex items-center gap-2">😄 Comedy</span>' }],
        ['Horror', 3, { 'data-inner-html' => '<span class="flex items-center gap-2">👻 Horror</span>' }]
      ].freeze

      # @label Default
      # A select that submits immediately next to a text input that submits after the
      # `delay`, and a date that submits when it is picked. All of them sit on the same form,
      # on the same controller.
      #
      # The form GETs its own URL, so the query string below is the whole story: it is
      # empty until a control changes, and every submit rewrites it.
      def default
        render_with_template(
          template: "bali/submit_on_change/previews/default",
          locals: { model: form_record, options: Bali::SubmitOnChange::Preview::OPTIONS }
        )
      end

      # @label Refresh with a required field empty
      # `action`/`method` are set, so the change submits through the hidden submitter to
      # `action` without validating: the form is half filled, which is when it is
      # re-rendered. The select GETs `?form_record[select]=...` although `Name` is empty.
      def refresh
        render_with_template(
          template: "bali/submit_on_change/previews/required",
          locals: {
            model: form_record,
            with_action: true
          }
        )
      end

      # @label Plain submit with a required field empty
      # Neither `action` nor `method`: the form submits itself, so the browser validates
      # first and the empty `Name` stops the request.
      def validated
        render_with_template(
          template: "bali/submit_on_change/previews/required",
          locals: { model: form_record, with_action: false }
        )
      end

      # @label Form of a saved record
      # The form is a PATCH, as `form_with` writes it for a saved record: a hidden
      # `_method=patch`. Its changes `method: post` to `/lookbook/noop`, which routes POST only,
      # so a change that reached the server as a PATCH answers 404. The form has no button of
      # its own, so Enter in `Note` goes the same way.
      def saved_record
        render_with_template(
          template: "bali/submit_on_change/previews/saved_record",
          locals: { model: form_record }
        )
      end

      # @label Filtering a frame
      # The form fills a Turbo Frame and advances the URL. The form is not rendered again, so the
      # select keeps the genre just chosen while the frame shows what it selected, and Back to
      # this URL shows it too.
      def frame
        render_with_template(
          template: "bali/submit_on_change/previews/frame",
          locals: { model: form_record }
        )
      end

      # @label Permanent search field
      # The search field is `data-turbo-permanent`: every visit keeps the element, and what is
      # typed in it, instead of rendering it again.
      def permanent
        render_with_template(
          template: "bali/submit_on_change/previews/permanent",
          locals: { model: form_record }
        )
      end
    end
  end
end
