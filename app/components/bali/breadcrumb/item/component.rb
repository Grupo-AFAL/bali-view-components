# frozen_string_literal: true

module Bali
  module Breadcrumb
    module Item
      class Component < ApplicationViewComponent
        include Bali::DeprecatedIconName

        BASE_CLASSES = "inline-flex items-center gap-1"

        # `**options` lands on the `<li>`, where an `url="…"` would leave the crumb as text
        # without a word.
        HREF_MISSPELLINGS = %i[url path].freeze
        HREF_MISSPELLED = "Bali::Breadcrumb::Item(%<key>s:) is not an option, so the crumb is " \
                          "not a link: use `href:`."

        # @param href [String, nil] Where the crumb leads. Without it the crumb is text.
        # @param icon [String, Symbol] Icon name, drawn before the label.
        # @param icon_name [String, nil] @deprecated Removed in Bali 4.0. Use `icon:`.
        # @param active [Boolean, nil] `true` makes this crumb the current page even with an
        #   `href`; `false` never does. `nil` leaves it to the trail: its last crumb is the current
        #   page unless it has an `href`.
        # @param title [String, nil] The crumb's tooltip. Defaults to the name's text, which a
        #   long crumb cuts with «…».
        # rubocop:disable Metrics/ParameterLists
        def initialize(name:, href: nil, icon: nil, icon_name: nil, active: nil, title: nil, **options)
          # rubocop:enable Metrics/ParameterLists
          @name = name
          @href = href
          @icon = icon || deprecated_icon_name(icon_name)
          @active = active
          @title = title
          @options = drop_href_misspellings(options)
        end

        def last!
          @last = true
        end

        def current?
          @active.nil? ? @last && href.blank? : @active
        end

        def link?
          href.present? && !current?
        end

        private

        attr_reader :href, :name, :icon, :options

        def drop_href_misspellings(options)
          (options.keys & HREF_MISSPELLINGS).each do |key|
            Bali.deprecator.warn(format(HREF_MISSPELLED, key: key))
          end
          options.except(*HREF_MISSPELLINGS)
        end

        # `text-overflow` does not reach the anonymous text of the crumb's flex box: the name needs
        # a box of its own to end in «…» (index.css caps it).
        def crumb_label
          return name if name.blank?

          tag.span(name, class: "breadcrumb-label", title: @title || plain_text(name))
        end

        def link_classes
          class_names(BASE_CLASSES, "no-underline hover:underline")
        end

        # daisyUI gives every `li > *` of a trail `cursor: pointer` and an underline on hover.
        def text_classes
          class_names(BASE_CLASSES, "cursor-default no-underline hover:no-underline")
        end
      end
    end
  end
end
