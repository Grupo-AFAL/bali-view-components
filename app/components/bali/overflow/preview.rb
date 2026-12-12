# frozen_string_literal: true

module Bali
  module Overflow
    class Preview < ApplicationViewComponentPreview
      # A list cut at the box's height. With more than fits, the bottom fades and
      # «Show all» shows it whole; with few items there is neither.
      # @param items range { min: 1, max: 30, step: 1 }
      # @param show_all text "Text of the button; default: translated «Show all»"
      def default(items: 12, show_all: nil)
        render_with_template(locals: { items: items.to_i, show_all: show_all.presence })
      end

      # The caller's height and ground
      # ---------------
      # On the page's `base-200` rather than in a card: `content_class:` sets a
      # shorter box on a phone, a taller one from `lg`, and the fade's colour.
      # «Show all» still takes the height away.
      def custom_height
        render_with_template
      end
    end
  end
end
