# frozen_string_literal: true

module Bali
  module Button
    class Component < ApplicationViewComponent
      include Bali::DeprecatedIconName
      include Bali::LocalOverlay
      include Bali::DetachedForm

      # One table for Button, Link and DeleteLink. See Bali::ButtonTaxonomy for
      # why `outline` is a `style:` here and no longer a `variant:`.
      VARIANTS = Bali::ButtonTaxonomy::VARIANTS
      STYLES = Bali::ButtonTaxonomy::STYLES
      SIZES = Bali::ButtonTaxonomy::SIZES

      # The verbs `Dropdown#with_item` hands to a `button_to` (DeleteLink and ButtonToItem).
      # A GET is navigation, which is Bali::Link.
      FORM_METHODS = %i[post patch put delete].freeze

      # The slot and the `icon:` keyword are the same concept written two ways, and now
      # under the same word: the slot is the one that takes options (`with_icon('star',
      # class: 'text-soft-error')`), so it wins when both are given.
      renders_one :icon, ->(name, **options) { Icon::Component.new(name, **options) }
      renders_one :icon_right, ->(name, **options) { Icon::Component.new(name, **options) }

      # @param variant [Symbol] Colour, from Bali::ButtonTaxonomy::VARIANTS
      # @param style [Symbol] Fill, from Bali::ButtonTaxonomy::STYLES
      # @param size [Symbol] Scale, from Bali::ButtonTaxonomy::SIZES
      # @param icon [String, Symbol] Icon name, drawn before the label.
      # @param type [String, Symbol] The HTML `type` attribute (`:button`, `:submit`,
      #   `:reset`) — never a look. Bali::Link used to take a `type:` that meant the colour,
      #   and it is gone in v3 exactly because of this collision.
      # @param icon_name [String, nil] @deprecated Removed in Bali 4.0. Use `icon:`.
      # @param modal [Hash] `{ id: "health-modal", local: true }` — the button opens a
      #   modal already rendered on the page, by name. Only the local mode: a button
      #   fetches nothing, so the remote mode stays on Bali::Link. `id:` is mandatory.
      # @param drawer [Hash] Same contract as `modal:`, for a drawer.
      # @param href [String] With `method:`, the button submits a form of its own to this URL,
      #   Rails' `button_to`: a change of state that works without JavaScript. The form gets
      #   `form_class: "contents"` unless the caller passes its own, so the button is the box;
      #   `form:` takes the form's other attributes, as in `button_to`.
      # @param method [Symbol] `:post`, `:patch`, `:put` or `:delete`; required with `href:`.
      # @param params [Hash] Sent along as hidden fields.
      # @param input_name [String] The HTML `name` attribute, which `name:` cannot be because
      #   it is the label: a submit button that sends a value, with `value:`.
      # @param in_form [Boolean] `true` when the button sits inside another `<form>`: see
      #   Bali::DetachedForm. There is no form around the button for `form_class:` to style.
      # rubocop:disable Metrics/ParameterLists
      def initialize(name: nil, variant: nil, style: nil, size: nil, icon: nil,
                     icon_name: nil, type: :button, disabled: false, loading: false,
                     responsive: true, modal: false, drawer: false,
                     href: nil, method: nil, params: nil, in_form: false, input_name: nil, **options)
        @name = name
        @modal_options = validate_local_only_overlay!(:modal, modal)
        @drawer_options = validate_local_only_overlay!(:drawer, drawer)
        @variant_class = Bali::ButtonTaxonomy.variant!(self.class, variant)
        @style_class = Bali::ButtonTaxonomy.style!(self.class, style)
        @size_class = Bali::ButtonTaxonomy.size!(self.class, size)
        @icon = icon || deprecated_icon_name(icon_name)
        @type = type
        @disabled = disabled
        @loading = loading
        @responsive = responsive
        @href = href
        @http_method = method&.to_sym
        @params = params
        @in_form = in_form
        @input_name = input_name
        validate_form_submission!(options)
        @form_options = { class: options.delete(:form_class) || "contents" }.merge(options.delete(:form) || {}) if href
        @options = options
      end
      # rubocop:enable Metrics/ParameterLists

      private

      # The template's block is the label in all three shapes, so a button without `href:`
      # renders exactly the markup it always did.
      def button_element(&)
        if @href.nil?
          tag.button(**button_attributes, &)
        elsif @in_form
          tag.button(**detached_button_options(button_attributes)) do
            capture(&) + detached_form(@href, method: @http_method, fields: param_fields, **@form_options.except(:class))
          end
        else
          button_to(@href, method: @http_method, params: @params, form: @form_options, **button_attributes, &)
        end
      end

      # No `loading` class here, and that is the whole point: in daisyUI 5 `.loading`
      # IS the spinner, not a modifier that adds one. It sets `aspect-ratio: 1`, a
      # width of six selector units and `background-color: currentColor` masked by
      # the spinner SVG — so on the `<button>` it collapsed the box from 66x40 to
      # 34x40 and painted it as the spinner, with the label still inside showing
      # through the holes in the mask (#839). The spinner the template renders
      # inside the button is the whole of the loading state.
      def button_classes
        class_names(
          "btn",
          @variant_class,
          @style_class,
          @size_class,
          "btn-disabled" => @disabled,
          "max-sm:btn-square" => responsive_icon_only?
        )
      end

      # `loading:` disables the button. It always did — `.loading` carried
      # `pointer-events: none` — but it did it as a side effect of a class that also
      # destroyed the button's box. Saying it in the attribute keeps the behaviour
      # and adds what the class never gave: the button stops being submittable and
      # focusable, and `aria-busy` says what the spinner means.
      def button_attributes
        attrs = @options.merge(
          class: class_names(button_classes, @options[:class]),
          type: @type,
          disabled: @disabled || @loading || nil,
          name: @input_name
        )
        attrs[:"aria-busy"] = "true" if @loading
        attrs[:"aria-label"] = @name if responsive_icon_only? && @name.present?
        attrs[:data] = local_overlay_trigger_data(attrs[:data], @modal_options, @drawer_options)
        attrs.compact
      end

      def responsive_icon_only? = @responsive && @icon.present?

      # `to_form_params` is what `button_to` serializes its `params:` with, `to_param` and
      # nesting included, so both shapes of the button send the same fields.
      def param_fields
        safe_join(to_form_params(@params.to_h).map { |param| hidden_field_tag(param[:name], param[:value], id: nil) })
      end

      def validate_form_submission!(options)
        if @href.nil?
          return unless @http_method || @params || @in_form || options.key?(:form_class)

          raise ArgumentError, "#{self.class}: `method:`, `params:`, `in_form:` and `form_class:` go with `href:`."
        end

        unless FORM_METHODS.include?(@http_method)
          raise ArgumentError, "#{self.class}: `href:` needs `method:` " \
                               "(#{FORM_METHODS.map(&:inspect).join(', ')}). To go to a URL, use Bali::Link."
        end
        return if @modal_options.blank? && @drawer_options.blank?

        raise ArgumentError, "#{self.class}: a button with `href:` submits its form; it cannot open a modal or drawer."
      end

      # An icon and a name: the name goes in `.btn-label`, which `.is-icon-only`
      # hides from view (index.css).
      def labelled_icon? = (@icon.present? || icon?) && @name.present?
    end
  end
end
