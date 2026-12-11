# frozen_string_literal: true

module Bali
  class FormBuilder < ActionView::Helpers::FormBuilder
    module RadioFields
      RADIO_CLASS = "radio"
      LABEL_CLASS = "label cursor-pointer justify-start gap-3"
      HINT_CLASS = "radio-hint"

      # The row each option is drawn as, by `html: { variant: }`. The card's look
      # is in bali/radio.css, in @layer components, so `radio_label_class:` beats
      # it; on daisyUI's `.label` it could not, from there.
      VARIANTS = {
        default: LABEL_CLASS,
        card: "radio-card"
      }.freeze
      TOGGLERS_CLASS = "join"
      TOGGLER_CLASS = "join-item btn btn-sm"
      TOGGLER_ACTIVE_CLASS = "btn-primary"
      TOGGLER_INACTIVE_CLASS = "btn-ghost"
      TOGGLER_TYPE = "button"
      RADIO_BUTTONS_GROUP_CLASS = "radio-buttons-group"
      DEFAULT_ORIENTATION = :vertical

      # Read while building the radio list, and not attributes of the radio input:
      # `size` and `color` are daisyUI variants here.
      RADIO_OPTIONS = %i[radio_label_class size color orientation variant].freeze

      ORIENTATIONS = {
        vertical: "flex flex-col gap-1",
        horizontal: "flex flex-row flex-wrap gap-x-4 gap-y-1 py-2"
      }.freeze

      SIZES = {
        xs: "radio-xs",
        sm: "radio-sm",
        md: "radio-md",
        lg: "radio-lg",
        xl: "radio-xl"
      }.freeze

      COLORS = {
        primary: "radio-primary",
        secondary: "radio-secondary",
        accent: "radio-accent",
        success: "radio-success",
        warning: "radio-warning",
        info: "radio-info",
        error: "radio-error"
      }.freeze

      CONTROLLER_NAME = "radio-buttons-group"

      # The caption stays a `<legend>`, which is what a legend is actually for:
      # the group holds one radio per value, each already named by its own
      # `<label>`, and there is no single control a `for` could point at.
      #
      # `html:` is what each `<input type="radio">` carries — including the
      # daisyUI variants `size:` and `color:`, and `orientation:`, which this
      # family reads there rather than on the group.
      def radio_group(method, values, html: {}, **options)
        @template.render Bali::FieldGroupWrapper::Component.new(
          self, method, options.merge(control_id: false)
        ) do
          radio_field(method, values, html: html, **options)
        end
      end

      def radio_field(method, values, html: {}, **options)
        html_options = html
        label_class = build_radio_label_class(html_options)
        radio_opts = build_radio_input_options(method, html_options, options)
        orientation = html_options.fetch(:orientation, DEFAULT_ORIENTATION).to_sym
        container_class = ORIENTATIONS.fetch(orientation, ORIENTATIONS[DEFAULT_ORIENTATION])

        radio_buttons = render_radio_buttons(
          values,
          method: method,
          label_class: label_class,
          radio_options: radio_opts
        )

        field = content_tag(:div, safe_join(radio_buttons), class: container_class)
        field_helper(method, field, options)
      end

      # The only family that took three positional hashes. `togglers:` and
      # `radios:` name the two that were anonymous. No compatibility shim for the
      # positional form: none of the eight applications that render this builder
      # calls this helper at all.
      def radio_buttons_group(method, values, togglers: {}, radios: {}, **options)
        @template.render Bali::FieldGroupWrapper::Component.new(
          self, method, options.merge(control_id: false)
        ) do
          radio_buttons_field(method, values, togglers: togglers, radios: radios, **options)
        end
      end

      def radio_buttons_field(method, values, togglers: {}, radios: {}, **options)
        current_value = extract_current_value(values, options)
        control_options = build_control_options(options, current_value)

        field = safe_join(
          [ render_togglers(values, togglers, current_value),
           render_grouped_radios(method, values, radios) ]
        )

        field_helper(method, field, control_options)
      end

      private

      def build_radio_label_class(html_options)
        variant = html_options.fetch(:variant, :default)
        label_class = VARIANTS.fetch(variant.to_sym) do
          raise ArgumentError, "radio variant must be one of #{VARIANTS.keys.inspect}, got #{variant.inspect}"
        end

        [ label_class, html_options[:radio_label_class] ].compact.join(" ")
      end

      # `help:` travels in the group's `options`, not in the radio's own
      # `html_options`, so the pair of hashes has to be read together to know
      # which ids `aria-describedby` may name.
      def build_radio_input_options(method, html_options, options = {})
        color = html_options[:color]
        custom_class = html_options[:class]

        # `input_class:` travels in the group's `options`, the way `help:` does:
        # `html:` is the per-radio hash, and this family's whole point is that one
        # option classes every radio in the group.
        radio_class = @template.token_list(
          RADIO_CLASS,
          size_variant(html_options, SIZES),
          COLORS[color],
          (errors?(method, options) ? "radio-error" : nil),
          custom_class,
          options[:input_class]
        )

        attributes = html_attributes(html_options).except(:class, *RADIO_OPTIONS)
                                                  .merge(class: radio_class)

        # Only the name half: every radio in a group shares one, which is exactly what
        # the escape hatch is for, but they cannot share an id — Rails suffixes each
        # with its own value, and forcing one would hand N elements the same id.
        # A plain top-level `name:` is promoted too, for the same reason it is on the
        # select families: the group hash is not where the element reads it from.
        shared_name = options[:input_name] || options[:name]
        attributes[:name] ||= shared_name if shared_name

        merge_aria_attributes(attributes, method, options)
      end

      def extract_current_value(values, options)
        options[:current_value] || values.find { |key, _| values[key].present? }&.first
      end

      def build_control_options(options, current_value)
        keep_selection = options[:keep_selection]

        control_class = @template.token_list(RADIO_BUTTONS_GROUP_CLASS, options[:control_class])
        control_data = (options[:control_data] || {}).merge(
          controller: CONTROLLER_NAME,
          "#{CONTROLLER_NAME}-current-value": current_value,
          "#{CONTROLLER_NAME}-keep-selection-value": keep_selection
        )

        options.except(:current_value, :keep_selection)
               .merge(control_class: control_class, control_data: control_data)
      end

      def render_radio_buttons(values, method:, label_class:, radio_options:)
        shared_data = radio_options[:data] || {}

        values.map do |display_value|
          display, value, item_options = display_value
          item_opts = item_options || {}
          merged_data = shared_data.merge(item_opts[:data] || {})
          merged_options = radio_options.merge(item_opts.except(:data, :hint)).merge(data: merged_data)
          hint = content_tag(:span, item_opts[:hint], class: HINT_CLASS) if item_opts[:hint].present?

          label(method, class: label_class, value: value) do
            safe_join(
              [ radio_button(method, value, merged_options),
               content_tag(:span, display),
               hint ].compact
            )
          end
        end
      end

      def render_togglers(values, options, current_value)
        container_options = options.except(:toggler)
        container_options[:class] =
          [ TOGGLERS_CLASS, "mb-3", container_options[:class] ].compact.join(" ")
        base_toggler_opts = build_toggler_options(options)

        content_tag(:div, **container_options) do
          safe_join(values.keys.map do |value|
            is_active = value.to_s == current_value.to_s
            active_class = is_active ? TOGGLER_ACTIVE_CLASS : TOGGLER_INACTIVE_CLASS

            item_opts = base_toggler_opts.dup
            item_opts[:class] = [ item_opts[:class], active_class ].compact.join(" ")
            item_opts[:disabled] = values[value].blank?
            item_opts[:value] = value

            content_tag(:button, value, **item_opts)
          end)
        end
      end

      def build_toggler_options(options)
        opts = dup_options(options[:toggler] || {})
        opts[:class] = [ TOGGLER_CLASS, opts[:class] ].compact.join(" ")
        opts = prepend_action(opts, "#{CONTROLLER_NAME}#change")
        opts = prepend_data_attribute(opts, "#{CONTROLLER_NAME}-target", "toggler")
        opts[:type] = TOGGLER_TYPE
        opts
      end

      def render_grouped_radios(method, values, options)
        container_options = prepend_data_attribute(
          dup_options(options).except(:label),
          "#{CONTROLLER_NAME}-target",
          "element"
        )

        label_class = [ LABEL_CLASS, options.dig(:label, :class) ].compact.join(" ")

        safe_join(values.map do |category, category_values|
          item_options = container_options.dup
          item_options[:class] =
            [ ORIENTATIONS[DEFAULT_ORIENTATION], item_options[:class] ].compact.join(" ")
          item_options[:data] = (item_options[:data] || {}).merge(
            "#{CONTROLLER_NAME}-value" => category
          )

          content_tag(:div, **item_options) do
            safe_join(render_radio_buttons(
                        category_values,
                        method: method,
                        label_class: label_class,
                        radio_options: { data: { action: "click->#{CONTROLLER_NAME}#select" } }
                      ))
          end
        end)
      end
    end
  end
end
