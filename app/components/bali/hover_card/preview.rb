# frozen_string_literal: true

module Bali
  module HoverCard
    class Preview < ApplicationViewComponentPreview
      # Default
      # --------
      # A hoverable popup that displays content when triggered by mouse hover or click.
      # Uses Tippy.js for positioning and display.
      #
      # A side placement with no room on either side, as on a phone, falls back below and
      # then above; `fallback_placements` replaces that list.
      #
      # @param placement select [auto, auto-start, auto-end, top, top-start, top-end, bottom, bottom-start, bottom-end, right, right-start, right-end, left, left-start, left-end]
      # @param fallback_placements text "Comma-separated, e.g. bottom-start, top"
      # @param open_on_click toggle
      # @param content_padding toggle
      # @param arrow toggle
      def default(placement: 'auto', fallback_placements: '', open_on_click: false, content_padding: true,
                  arrow: true)
        render HoverCard::Component.new(
          placement: placement,
          fallback_placements: fallback_placements.split(/[\s,]+/),
          open_on_click: open_on_click,
          content_padding: content_padding,
          arrow: arrow
        ) do |c|
          c.with_trigger do
            tag.button('Hover me!', class: 'btn btn-primary')
          end

          tag.p('This is the hovercard content. It can contain any HTML.')
        end
      end

      # Link Trigger
      # ------------
      # The trigger is a link of its own, and so is something inside the card.
      # With a mouse, hovering opens the card and clicking the trigger navigates;
      # on a touch screen the first tap opens the card and the second navigates.
      #
      # @param placement select [auto, auto-start, auto-end, top, top-start, top-end, bottom, bottom-start, bottom-end, right, right-start, right-end, left, left-start, left-end]
      def link_trigger(placement: 'auto')
        render_with_template(locals: { placement: placement })
      end

      # Opened By Click
      # ---------------
      # Two cards opened by click, one with a link inside and one with text only. From the
      # keyboard, Enter on a trigger opens its card and moves the focus to the card's first
      # control, if it has one; Tab past it carries on after the trigger, Shift+Tab goes back
      # to the trigger, and Escape closes the card. A card closes when the focus leaves it, so
      # opening the other one never stacks the two.
      #
      # @param placement select [auto, auto-start, auto-end, top, top-start, top-end, bottom, bottom-start, bottom-end, right, right-start, right-end, left, left-start, left-end]
      # @param append_to select [body, parent]
      def opened_by_click(placement: 'bottom', append_to: 'body')
        render_with_template(locals: { placement: placement, append_to: append_to })
      end

      # In A Modal
      # ----------
      # A card inside a Modal hangs inside the dialog. With the focus on its trigger, Escape
      # closes the card first, and the modal on the second press.
      #
      # @param open_on_click toggle
      def in_modal(open_on_click: true)
        render_with_template(locals: { open_on_click: open_on_click })
      end

      # With Hover URL
      # --------------
      # Content is loaded asynchronously from the provided URL.
      # Useful for lazy-loading content or fetching data on demand.
      #
      # @param placement select [auto, auto-start, auto-end, top, top-start, top-end, bottom, bottom-start, bottom-end, right, right-start, right-end, left, left-start, left-end]
      # @param open_on_click toggle
      # @param content_padding toggle
      def with_hover_url(hover_url: '/show-content-in-hovercard', placement: 'auto',
                         open_on_click: false, content_padding: true)
        render HoverCard::Component.new(
          hover_url: hover_url,
          placement: placement,
          open_on_click: open_on_click,
          content_padding: content_padding
        ) do |c|
          c.with_trigger do
            tag.button('Hover to load content', class: 'btn btn-secondary')
          end
        end
      end
    end
  end
end
