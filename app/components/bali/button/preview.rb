# frozen_string_literal: true

module Bali
  module Button
    class Preview < ApplicationViewComponentPreview
      # Three independent axes, the same three Link and DeleteLink take: `variant` is the
      # colour, `style` the fill, `size` the scale. They compose.
      # @param variant select { choices: [primary, secondary, accent, info, success, warning, error, ghost, link, neutral] }
      # @param style select { choices: [~, outline, soft] }
      # @param size select { choices: [xs, sm, md, lg, xl] }
      # @param disabled toggle
      # @param loading toggle
      def default(variant: :primary, style: nil, size: :md, disabled: false, loading: false)
        render Bali::Button::Component.new(
          name: 'Button',
          variant: variant.to_sym,
          style: style&.to_sym,
          size: size.to_sym,
          disabled: disabled,
          loading: loading
        )
      end

      # With Icon
      # ---------------
      # When `responsive: true` (default), the label hides on mobile and the button becomes
      # a square icon-only button using DaisyUI's `max-sm:btn-square`. `icon_only` adds the
      # `is-icon-only` class, the same square at any width — what an app toggles at runtime.
      # @param responsive toggle
      # @param icon_only toggle "The is-icon-only class"
      def with_icon(responsive: true, icon_only: false)
        render Bali::Button::Component.new(name: 'Add Item', variant: :primary, icon: 'plus', responsive: responsive,
                                           class: ('is-icon-only' if icon_only.to_s == 'true'))
      end

      # Icon only
      # ---------------
      # @param responsive toggle
      def icon_only(responsive: true)
        render Bali::Button::Component.new(icon: 'x', variant: :ghost, responsive: responsive, 'aria-label': 'Close')
      end

      # Submits a form
      # ---------------
      # `href:` with `method:` is Rails' `button_to`: a change of state that works without
      # JavaScript. `params:` travel as hidden fields; `aria:` and `data:` reach the button,
      # for `aria-pressed` and for a confirm. To go to a URL, use Bali::Link.
      def submits_a_form
        render_with_template
      end

      # Inside a form
      # ---------------
      # Inside another form, `in_form: true`: the button renders on its own and its form waits
      # in a `<template>` until the button is pressed, so Save still sends the field below it.
      def in_a_form
        render_with_template
      end

      # Sends a value
      # ---------------
      # `name:` is the label, so the button's own HTML `name` is `input_name:`; `value:` passes
      # through as it is. One submit per choice, each sending its id.
      def sends_a_value
        render_with_template
      end

      # @label Button Group
      # Shows buttons grouped together with consistent spacing
      def button_group
        render_with_template
      end
    end
  end
end
