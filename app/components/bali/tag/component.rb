# frozen_string_literal: true

module Bali
  module Tag
    class Component < ApplicationViewComponent
      include Utils::ColorCalculator

      BASE_CLASSES = "badge tag-component"

      # Keyed by Bali::Color::NAMES; the values are spelled out because Tailwind
      # only emits a class it can find as a literal string in a source file.
      COLORS = {
        neutral: "badge-neutral",
        primary: "badge-primary",
        secondary: "badge-secondary",
        accent: "badge-accent",
        info: "badge-info",
        success: "badge-success",
        warning: "badge-warning",
        error: "badge-error",
        ghost: "badge-ghost"
      }.freeze

      SIZES = {
        xs: "badge-xs",
        sm: "badge-sm",
        md: "badge-md",
        lg: "badge-lg",
        xl: "badge-xl"
      }.freeze

      STYLES = {
        outline: "badge-outline",
        soft: "badge-soft",
        dash: "badge-dash"
      }.freeze

      # Pixel sizes for the `icon:` keyword, one per badge size and matched to
      # the font-size daisyUI gives that size. The Icon default (16px) equals
      # the full height of a `badge-xs` pill, so an unsized glyph would touch
      # both edges; drawn at the text's own size it sits inside the padding box
      # at every size. The slot is the escape hatch for any other size.
      ICON_SIZES = { xs: 10, sm: 12, md: 14, lg: 16, xl: 18 }.freeze

      # The Bulma colour names are shared with every other component that takes a
      # `color:`, so they live in Bali::Color. The sizes are Tag's alone.
      LEGACY_COLORS = Bali::Color::LEGACY

      LEGACY_SIZES = {
        small: :sm,
        medium: :md,
        large: :lg,
        normal: :md
      }.freeze

      LIGHT_REMOVED_MESSAGE = "Bali::Tag::Component no longer accepts `light:`. " \
                              "Use `style: :outline`."

      REMOVABLE_LINK_MESSAGE = "Bali::Tag::Component cannot be both `removable:` and a link: " \
                               "its ✕ is a <button>, which HTML does not allow inside an <a>."

      # The slot and the `icon:` keyword are the same concept written two ways,
      # mirroring Bali::Link: the keyword is the common case and draws the glyph
      # at the pill's own text size; the slot is the one that takes options
      # (`with_icon('star', class: 'text-soft-error')`), so it wins when both are
      # given.
      renders_one :icon, ->(name, **options) { Icon::Component.new(name, **options) }

      # @param icon [String, Symbol] Icon name, drawn before the text.
      # @param text_color [String, nil] Hex colour for the text, written inline: over the
      #   black or white `custom_color:` picks for contrast (which a class such as
      #   `text-white` cannot beat), and over a `color:` variant's own text too.
      # @param truncate [Boolean] Cuts the label with «…» at the width of its container, with
      #   the whole label in the `title` unless the caller passes a `title:` of its own.
      # @param removable [Boolean] Draws a ✕ that sends `bali:tag:remove` with `value:` in its
      #   detail and, unless a listener cancels it, takes the tag off the page.
      # @param value [String, nil] What `bali:tag:remove` carries. Defaults to the label's text.
      # rubocop:disable Metrics/ParameterLists
      def initialize(text: nil, href: nil, color: nil, custom_color: nil, text_color: nil,
                     size: nil, style: nil, rounded: false, icon: nil, truncate: false,
                     removable: false, value: nil, **options)
        # rubocop:enable Metrics/ParameterLists
        reject_light!(options)
        raise ArgumentError, REMOVABLE_LINK_MESSAGE if removable && href.present?

        @text = text
        @href = href
        @icon = icon
        @size = size&.to_sym
        @color_class = COLORS[Bali::Color.name!(self.class, color)]
        @size_class = variant_class(:size, size, SIZES, LEGACY_SIZES)
        @custom_color = Bali::Color.hex!(self.class, custom_color)
        @text_color = Bali::Color.hex!(self.class, text_color, param: :text_color)
        @style_class = variant_class(:style, style, STYLES)
        @rounded = rounded
        @truncate = truncate
        @removable = removable
        @value = value
        @options = detach_data(options)
      end

      private

      attr_reader :text, :href

      def tag_name
        href.present? ? :a : :span
      end

      def label_content
        text || content
      end

      # `text-overflow` does not reach the anonymous text of daisyUI's `inline-flex` badge: the
      # label needs a box of its own to end in «…» instead of being cut short.
      def truncated_label
        tag.span(label_content, class: "truncate", title: (full_label unless @options.key?(:title)))
      end

      def full_label
        label = label_content
        label.html_safe? ? Nokogiri::HTML5.fragment(label).text.squish : label.to_s
      end

      def remove_button
        tag.button(type: :button, class: "tag-remove", data: { action: "tag#remove" },
                   aria: { label: I18n.t("bali_view.tag.remove", name: full_label) }) do
          render Bali::Icon::Component.new("x", size: keyword_icon_size)
        end
      end

      # A `size:` that is not a key raised in the constructor, so by now @size
      # is either valid or nil — and nil renders daisyUI's default, which is md.
      def keyword_icon_size
        ICON_SIZES.fetch(@size || :md)
      end

      def component_classes
        class_names(
          BASE_CLASSES,
          @color_class,
          @size_class,
          @style_class,
          @rounded && "rounded-full",
          @truncate && "is-truncated",
          @options[:class]
        )
      end

      # What Bali::Color does for colours, for size and style: nil is how an
      # optional variant is spelled and stays a no-op, anything else has to be a
      # key. Dropping the variant when the value is not one is how the Bulma
      # names survived two majors past their removal note — `size: :small`
      # rendered a default-sized tag and nothing said so, and neither did a CSS
      # string in `style:`.
      def variant_class(param, value, classes, legacy = {})
        return nil if value.nil?

        key = value.to_sym
        classes.fetch(key) { raise ArgumentError, rejection_message(param, key, classes, legacy) }
      end

      def rejection_message(param, key, classes, legacy)
        replacement = legacy[key]

        if replacement
          "Bali::Tag::Component: #{param} #{key.inspect} is a Bulma name removed in v3. " \
            "Use #{param}: #{replacement.inspect}."
        else
          "Bali::Tag::Component: unknown #{param} #{key.inspect}. " \
            "Valid: #{classes.keys.map(&:inspect).join(', ')}."
        end
      end

      # `light:` is gone from the signature, so without this it would land in
      # **options and render as a `light="true"` HTML attribute — the same
      # silent nothing the Bulma colours produced.
      def reject_light!(options)
        raise ArgumentError, LIGHT_REMOVED_MESSAGE if options.key?(:light)
      end

      def custom_styles
        text_color = @text_color || contrasting_text_color(@custom_color)
        styles = []
        styles << "background-color: #{@custom_color}" if @custom_color
        styles << "color: #{text_color}" if text_color
        styles.join("; ").presence
      end

      def html_attributes
        attrs = @options.except(:class)
        attrs[:href] = href if href.present?
        attrs[:style] = custom_styles
        return attrs unless @removable

        prepend_values(prepend_controller(attrs, "tag"), "tag", value: @value || full_label)
      end
    end
  end
end
