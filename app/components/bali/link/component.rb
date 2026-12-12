# frozen_string_literal: true

module Bali
  module Link
    class Component < ApplicationViewComponent
      include Bali::DeprecatedIconName
      include Bali::LocalOverlay

      # One table for Button, Link and DeleteLink. See Bali::ButtonTaxonomy.
      VARIANTS = Bali::ButtonTaxonomy::VARIANTS
      SIZES = Bali::ButtonTaxonomy::SIZES
      STYLES = Bali::ButtonTaxonomy::STYLES

      # `type:` named the colour here and the HTML attribute in Bali::Button, which is why
      # it is gone rather than renamed. Rejected rather than dropped: `<a type="ghost">` is
      # valid HTML, so **options would have quietly turned it into an attribute.
      TYPE_REMOVED_MESSAGE = "Bali::Link::Component no longer accepts `type:`. " \
                             "Use `variant:` for the colour (`type:` was deprecated in v2.0)."

      # A GET link sends nothing Turbo could hold for a question: `confirm:` was painted as a
      # `confirm` attribute nobody reads, and the click went ahead.
      CONFIRM_ON_GET_MESSAGE = "Bali::Link::Component takes no `confirm:` on a GET link. Ask before the " \
                               "request that changes something: `confirm:` on Bali::DeleteLink or on a " \
                               "Dropdown item with `method: :post`, `:patch`, `:put` or `:delete`, or " \
                               "`form: { data: { turbo_confirm: } }` on Bali::Button with `method:`."

      attr_reader :name, :href

      # The slot and the `icon:` keyword are the same concept written two ways, and now
      # under the same word: the slot is the one that takes options (`with_icon('star',
      # class: 'text-soft-error')`), so it wins when both are given.
      renders_one :icon, ->(name, **options) { Icon::Component.new(name, **options) }
      renders_one :icon_right, ->(name, **options) { Icon::Component.new(name, **options) }

      # @param icon [String, Symbol] Icon name, drawn before the label.
      # @param icon_name [String, nil] @deprecated Removed in Bali 4.0. Use `icon:`.
      # @param modal [Boolean, Hash] `true` fetches the href into the shared modal;
      #   `{ id: }` does the same into the modal with that id; `{ id:, local: true }`
      #   opens a modal already rendered on the page as it is — no fetch, and `id:` is
      #   mandatory (Bali::LocalOverlay). `{ size: }` composes with all three.
      # @param drawer [Boolean, Hash] Same contract as `modal:`, for the drawer.
      # @param method [Symbol, nil] @deprecated other than `:get`; removed in Bali 4.0. Use
      #   {Bali::Button::Component} with `href:` and `method:`.
      # rubocop:disable Metrics/ParameterLists
      def initialize(
        href:,
        name: nil,
        variant: nil,
        style: nil,
        size: nil,
        icon: nil,
        icon_name: nil,
        active: nil,
        active_path: nil,
        match: :exact,
        method: nil,
        disabled: false,
        plain: false,
        modal: false,
        drawer: false,
        authorized: true,
        responsive: true,
        **options
      )
        # rubocop:enable Metrics/ParameterLists
        reject_type!(options)
        reject_confirm_on_get!(options, method)

        @name = name
        @href = href
        @variant = variant&.to_sym
        @style = style&.to_sym
        @size = size&.to_sym
        @variant_class = Bali::ButtonTaxonomy.variant!(self.class, variant)
        @style_class = Bali::ButtonTaxonomy.style!(self.class, style)
        @size_class = Bali::ButtonTaxonomy.size!(self.class, size)
        @icon = icon || deprecated_icon_name(icon_name)
        @active = active
        @active_path = active_path
        @match = match
        @method = deprecated_method(method, href)
        @disabled = disabled
        @plain = plain
        @modal = modal
        @modal_options = normalize_overlay_options(modal)
        @drawer = drawer
        @drawer_options = normalize_overlay_options(drawer)
        validate_local_overlay!(:modal, @modal_options)
        validate_local_overlay!(:drawer, @drawer_options)
        @authorized = authorized
        @responsive = responsive
        @options = options
      end

      def render?
        @authorized
      end

      def authorized?
        @authorized
      end

      def link_classes
        class_names(
          base_class,
          variant_class,
          style_class,
          size_class,
          @options[:class],
          "active" => active?,
          "btn-disabled" => @disabled && button_style?,
          "max-sm:btn-square" => responsive_icon_only?
        )
      end

      def link_attributes
        attrs = @options.except(:class)
        attrs[:href] = @href unless @disabled
        disable(attrs) if @disabled
        attrs[:data] = build_data_attributes(attrs[:data])
        attrs[:"aria-label"] = @name if responsive_icon_only? && @name.present?
        attrs.compact
      end

      private

      attr_reader :options

      def deprecated_method(method, href)
        if method.present? && method.to_s != "get"
          Bali.deprecator.warn(
            "Bali::Link::Component `method: :#{method}` (href: #{href}) is deprecated: without " \
            "JavaScript the link sends a GET. Use Bali::Button::Component with `href:` and " \
            "`method:` (and `in_form: true` inside another form). Removed in Bali 4.0."
          )
        end

        method
      end

      # Without `href` an `<a>` has no role, so `role="link"` is what `aria-disabled` describes
      # (Tabs::Trigger#disable). `disabled` is not an `<a>` attribute to the browser, but
      # `a[disabled]` in `bali/general.css` is what greys out a Link without `variant:`, and
      # host tests select it.
      def disable(attrs)
        attrs[:disabled] = true
        attrs[:role] ||= "link"
        attrs[:aria] = { disabled: true }.merge(attrs[:aria] || {})
      end

      def reject_type!(options)
        return unless options.key?(:type)

        raise ArgumentError, TYPE_REMOVED_MESSAGE
      end

      # A blank one asks nothing, as on Dropdown::ButtonToItem, and is not painted either.
      def reject_confirm_on_get!(options, method)
        return unless method.nil? || method.to_sym == :get
        raise ArgumentError, CONFIRM_ON_GET_MESSAGE if options.delete(:confirm).present?
      end

      def base_class
        if button_style?
          "btn"
        elsif @plain
          "flex items-center gap-2"
        else
          "link inline-flex items-center gap-1"
        end
      end

      def variant_class
        @variant_class if button_style?
      end

      def size_class
        @size_class if button_style?
      end

      def style_class
        @style_class if button_style?
      end

      def button_style?
        @variant.present? || @style.present?
      end

      def active?
        return @active unless @active.nil?

        active_path?(@href, @active_path, match: @match)
      end

      def build_data_attributes(existing_data)
        data = existing_data&.dup || {}
        add_stimulus_actions(data)
        add_method_attributes(data)
        data.presence
      end

      def add_stimulus_actions(data)
        return if Bali.native_app || @disabled

        add_overlay_data(data, :modal, @modal_options) if modal_enabled?
        add_overlay_data(data, :drawer, @drawer_options) if drawer_enabled?
      end

      # Remote mode (`modal#open`) fetches the href; local mode (`modal#openLocal`)
      # names an overlay already rendered on the page and opens it as it is. Either
      # way `data-turbo: false` keeps Turbo Drive from also handling the click, and
      # `id:` lands as `data-modal-id` / `data-drawer-id` — in remote mode it addresses
      # one overlay among several, in local mode it is mandatory (see Bali::LocalOverlay).
      def add_overlay_data(data, kind, overlay_options)
        if local_overlay?(overlay_options)
          add_local_overlay_data(data, kind, overlay_options)
        else
          data[:action] = prepend_value(data[:action], "#{kind}#open")
          data[:"#{kind}_id"] = overlay_options[:id] if overlay_options[:id]
        end

        data[:turbo] = false
        data[:"#{kind}_size"] = overlay_options[:size] if overlay_options[:size]
      end

      def add_method_attributes(data)
        return if @method.blank?

        if @method.to_s == "get"
          data[:method] = "get"
        else
          data[:turbo_method] = @method.to_s
        end
      end

      def prepend_value(existing, new_value)
        [ new_value, existing ].compact.join(" ")
      end

      def modal_enabled? = @modal.present?
      def drawer_enabled? = @drawer.present?
      def responsive_icon_only? = @responsive && button_style? && @icon.present?

      # A button-styled link with an icon and a name: the name goes in
      # `.btn-label`, which `.is-icon-only` hides from view (button/index.css).
      def labelled_icon? = button_style? && (@icon.present? || icon?) && name.present?
    end
  end
end
