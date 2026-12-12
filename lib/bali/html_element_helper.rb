# frozen_string_literal: true

module Bali
  module HtmlElementHelper
    def prepend_action(options, action)
      prepend_data_attribute(options, :action, action)
    end

    def prepend_controller(options, controller_name)
      prepend_data_attribute(options, :controller, controller_name)
    end

    def prepend_values(options, controller_name, values)
      values.each do |key, value|
        next if value.nil?

        options = prepend_data_attribute(
          options,
          "#{controller_name}-#{hyphenize(key)}-value",
          normalize_data_attribute_value(value)
        )
      end

      options
    end

    def prepend_turbo_method(options, turbo_method)
      prepend_data_attribute(options, :turbo_method, turbo_method)
    end

    def prepend_class_name(options, class_name)
      options[:class] = "#{class_name} #{options[:class]}".strip
      options
    end

    # Unlike classes, declarations do not separate with a space: `border-color: red
    # opacity:.5` is ONE malformed declaration, and a browser drops the whole thing —
    # so the component's style and the host's are lost together.
    def prepend_style(options, styles)
      declarations = [ styles, options[:style] ].filter_map do |declaration|
        declaration.to_s.strip.delete_suffix(";").presence
      end

      options[:style] = declarations.join("; ")
      options
    end

    # A copy of `options` the `prepend_*` family can safely be pointed at. They
    # write to `options[:data][key]` in place, and `dup`, `merge` and `except`
    # all copy the OUTER level only — so a component prepending onto the hash a
    # host handed it writes back into the host's hash.
    #
    # Shallow on purpose: every write in the family lands at depth 2 as a freshly
    # interpolated String.
    #
    # Call it where the options ENTER the component, not next to the first
    # `prepend_*`, so a `prepend_*` added later is safe too.
    def detach_data(options)
      return options.dup unless options.key?(:data)

      options.merge(data: options[:data].dup)
    end

    def prepend_data_attribute(options, attr_name, attr_value)
      options[:data] ||= {}
      options[:data][attr_name] = "#{attr_value} #{options[:data][attr_name]}".strip
      options
    end

    # The text of a label that may be markup (a block, an html_safe name), for an attribute such
    # as `title`: `strip_tags` would leave its entities escaped, and the attribute escapes again.
    def plain_text(label, except: nil)
      text = label.to_s
      return text unless label.html_safe?
      return text.to_str.squish unless text.match?(/[<&]/)

      fragment = Nokogiri::HTML5.fragment(text)
      fragment.css(except).each(&:remove) if except
      fragment.text.squish
    end

    def hyphenize_keys(options)
      options.transform_keys { |k| hyphenize(k) }
    end

    def hyphenize(key)
      key.to_s.gsub("_", "-").to_sym
    end

    private

    # `"aria-label":` and `aria: { label: }` are one attribute to Rails: the options without
    # either spelling, and every aria value keyed without its prefix in one hash.
    def split_aria(options)
      attributes = options.transform_keys(&:to_s)
      aria = attributes.delete("aria").to_h.transform_keys { |key| key.to_s.tr("_", "-") }
      attributes.keys.grep(/\Aaria-/).each { |key| aria[key.delete_prefix("aria-")] = attributes.delete(key) }
      [ attributes, aria ]
    end

    def normalize_data_attribute_value(value)
      value.is_a?(Hash) || value.is_a?(Array) ? value.to_json : value
    end
  end
end
