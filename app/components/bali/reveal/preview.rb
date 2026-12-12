# frozen_string_literal: true

module Bali
  module Reveal
    class Preview < ApplicationViewComponentPreview
      # @param opened toggle
      # @param show_border toggle
      def default(opened: false, show_border: true)
        render_with_template(locals: { opened: opened, show_border: show_border })
      end

      # Drives the component from outside the trigger, one action per button, so
      # `show` and `hide` are exercised separately and not only through `toggle`.
      # It also shows `item` targets, which the controller reveals alongside the
      # content.
      def external_controls
        render_with_template(template: 'bali/reveal/previews/external_controls')
      end

      # Inline form with Cancel
      # ---------------
      # A "+ Add …" that folds only from its own Cancel: a reset button inside
      # the content, and `reset->reveal#hide` on the form. Focus goes back to the
      # trigger. A refresh by morph leaves it as the reader left it.
      def inline_form
        render_with_template(template: 'bali/reveal/previews/inline_form')
      end

      # Open from a breakpoint
      # ---------------
      # Folded on a phone, always shown from `lg`: `open_from: :lg` hides the
      # trigger and shows the content from that width. The content's display is
      # a rule in reveal/index.css, so the host's `lg:contents` beats it open or
      # shut and the fields sit in the form's grid.
      # @param opened toggle
      def open_from(opened: false)
        render_with_template(template: 'bali/reveal/previews/open_from', locals: { opened: opened })
      end

      # Defaults the caller can beat
      # ---------------
      # The trigger's and the content's default spacing, and the chevron's
      # height, are CSS rules in reveal/index.css (@layer components), not
      # utilities on the markup, so a utility from the caller beats them without
      # `!`. A compact accordion is `with_trigger(class: "pb-2 mb-2")` plus
      # `content_class: "mb-2"` — there is no `compact:` preset, and none is
      # needed.
      def compact
        render_with_template(template: 'bali/reveal/previews/compact')
      end

      # @param opened toggle
      # @param show_border toggle
      def with_icon_and_title(opened: false, show_border: true)
        render_with_template(
          template: 'bali/reveal/previews/with_icon_and_title',
          locals: { opened: opened, show_border: show_border }
        )
      end
    end
  end
end
