# frozen_string_literal: true

module Bali
  module Stepper
    class Preview < ApplicationViewComponentPreview
      # @param current select [0, 1, 2, 3]
      # @param orientation select [horizontal, vertical]
      # @param color select [primary, secondary, accent, neutral, info, success, warning, error]
      def default(current: 1, orientation: :horizontal, color: :primary)
        render Bali::Stepper::Component.new(
          current: current.to_i,
          orientation: orientation.to_sym,
          color: color.to_sym
        ) do |c|
          c.with_step(title: 'Register')
          c.with_step(title: 'Choose plan')
          c.with_step(title: 'Purchase')
          c.with_step(title: 'Receive product')
        end
      end

      # Vertical orientation
      # --------------------
      # Steps displayed vertically for sidebar or mobile layouts
      def vertical
        render Bali::Stepper::Component.new(current: 2, orientation: :vertical) do |c|
          c.with_step(title: 'Register')
          c.with_step(title: 'Choose plan')
          c.with_step(title: 'Purchase')
          c.with_step(title: 'Receive product')
        end
      end

      # With sublabels
      # --------------
      # Each step accepts an optional `sublabel:` (event date, actor, status note)
      # rendered as a smaller second line. For arbitrary markup, pass a content
      # block to `with_step` instead.
      # @param orientation select [horizontal, vertical]
      def with_sublabels(orientation: :horizontal)
        render Bali::Stepper::Component.new(current: 2, orientation: orientation.to_sym) do |c|
          c.with_step(title: 'Propuesto', sublabel: '01/07 · Luis Pérez')
          c.with_step(title: 'Aprobado', sublabel: '03/07 · Ana Gutiérrez')
          c.with_step(title: 'Publicado', sublabel: 'publicación #12')
          c.with_step(title: 'Vigente')
        end
      end

      # With a content block
      # --------------------
      # A step's block is free markup under the title. A block that renders
      # nothing leaves the step exactly as one declared with no block at all,
      # so a host can write "the detail, if there is one" by deciding inside
      # the block.
      #
      # Both steppers below describe the same four steps, only one of which has
      # a detail: the first passes a block to all four and decides inside it,
      # the second writes that outcome by hand. They render the same markup,
      # and `test/requests/stepper_previews_test.rb` asserts it.
      def with_content_block
        render_with_template
      end

      # In a narrow strip
      # ----------------
      # Five steps in 320px, the middle label long and bold. A label wider than
      # its share of the strip widens its own column and the others give it
      # room, instead of spilling out and being cut at the strip's edge, and
      # the line still runs from circle to circle. A `min-w-*` on a step still
      # sets that step's floor, and a strip that turns `md:steps-vertical`
      # keeps daisyUI's vertical line.
      def narrow
        render_with_template
      end

      # Steps that link
      # ---------------
      # A step with `href:` is a link over the whole step, circle included, and
      # the list goes inside a `<nav>` named by `label:`. `current_page:` marks
      # the step whose page is open (`aria-current="page"`); it is independent
      # of `current:`, which says how far the flow got — here the flow is on
      # Voices while Live is the page on screen. Attributes for the `<a>` go in
      # `link_options:` (`data: { turbo_frame: ... }`).
      # @param open select [0, 1, 2, 3, 4]
      # @param orientation select [horizontal, vertical]
      def with_links(open: 1, orientation: :horizontal)
        render Bali::Stepper::Component.new(current: 2, label: 'Meeting stages', orientation: orientation.to_sym) do |c|
          %w[Prepare Live Voices Minutes Follow-up].each_with_index do |stage, index|
            c.with_step(title: stage, href: "?open=#{index}&orientation=#{orientation}", current_page: index == open.to_i)
          end
        end
      end

      # Color variants
      # --------------
      # Different color schemes for different contexts
      def colors
        render_with_template
      end
    end
  end
end
