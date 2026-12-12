# frozen_string_literal: true

module Bali
  module Tabs
    module Trigger
      class Component < ApplicationViewComponent
        # `tab-disabled` also turns pointer events off, which would keep the
        # reason's tooltip from opening on hover. The colour is daisyUI's resting
        # one for an inactive tab, held on hover: daisyUI drops it on `:hover`
        # and paints the hover colour only under `(hover: hover)`, so a disabled
        # tab would look enabled under the pointer, and on a touch screen too.
        DISABLED_CLASSES = "tab-disabled pointer-events-auto cursor-not-allowed text-base-content/50"

        # The query parameters of a URL, by name.
        def self.query(url)
          Rack::Utils.parse_query(url.to_s.split("#", 2).first.to_s.split("?", 2)[1].to_s)
        end

        # @param navigation [Boolean] true when the parent renders a `<nav>`
        #   because every tab has an `href:`. The link then carries
        #   `aria-current` instead of the tab roles, which would describe a
        #   widget that is not on the page.
        # @param query_keys [Array<String>] Every query parameter any `href:` of
        #   the set names, which the URL has to match too
        # rubocop:disable Metrics/ParameterLists
        def initialize(tab, index = 0, navigation: false, id: "tab-#{index}", controls: "tabpanel-#{index}",
                       query_keys: [])
          @index = index
          @navigation = navigation
          @query_keys = query_keys
          @id = id
          @controls = controls
          @icon = tab.icon
          @title = tab.title
          @reload = tab.reload
          @active = tab.active
          @explicit_active = tab.explicit_active
          @src = tab.src
          @href = tab.href
          @count = tab.count
          @count_color_class = tab.count_color_class
          @turbo_action = tab.turbo_action
          @tab_options = tab.options
          @disabled = tab.disabled
          @disabled_reason = tab.disabled_reason
        end
        # rubocop:enable Metrics/ParameterLists

        private

        attr_reader :index, :href, :icon, :title, :src, :reload, :active, :explicit_active,
                    :count, :count_color_class, :turbo_action, :tab_options, :disabled_reason

        def disabled?
          @disabled
        end

        def navigation?
          @navigation
        end

        def active?
          if href.present?
            explicit_active ? active : current_page?
          else
            active
          end
        end

        # On the path alone, every tab of a set told apart by its query (`?tab=summary`,
        # `?tab=team`) is the current page. A parameter no tab names, such as `page`,
        # does not count.
        def current_page?
          return false unless active_path?(href, request.fullpath)

          wanted = self.class.query(href)
          current = self.class.query(request.fullpath)
          @query_keys.all? { |key| wanted[key] == current[key] }
        end

        def trigger_attributes
          attributes = navigation? ? navigation_attributes : tab_attributes
          disabled? ? disable(attributes) : attributes
        end

        # Still focusable — a link in the tab order, a tab on the arrow keys — so the
        # keyboard reaches the reason too: tabs/index.js#handleKeydown reads this
        # `aria-disabled` to focus the tab without opening it. Without `href` an `<a>`
        # has no role, so `role="link"` is what gives `aria-disabled` something to
        # describe. Its panel is not rendered, so nothing for `aria-controls` to name.
        def disable(attributes)
          attributes = attributes.except(:href, :"aria-current", :"aria-controls")
          attributes[:role] ||= "link"
          attributes[:tabindex] ||= 0
          attributes[:"aria-disabled"] = "true"
          attributes[:data] = (attributes[:data] || {}).except(:action, :turbo_action)
          return attributes if disabled_reason.blank?

          attributes[:"aria-describedby"] = reason_id
          attributes[:data][:tooltip_target] = "trigger"
          prepend_controller(attributes, "tooltip")
        end

        # Tippy describes the tab only once its balloon has opened, after the focus
        # was announced, and a `<template>` is inert: the description needs a node of
        # its own.
        def reason_id
          @reason_id ||= "tab-reason-#{SecureRandom.hex(4)}"
        end

        # A link has no panel to send the tab's `**options` to, so they belong
        # here on the `<a>`: `class` composes with the tab classes, and
        # `turbo_action:` becomes `data-turbo-action` (skipped on `false`, and
        # an explicit `data: { turbo_action: }` in the options wins).
        def navigation_attributes
          attributes = tab_options.merge(
            href: href,
            'aria-current': active? ? "page" : nil
          ).compact
          attributes = prepend_class_name(attributes, classes)
          add_turbo_action(attributes)
        end

        def add_turbo_action(attributes)
          return attributes unless turbo_action

          attributes[:data] = { turbo_action: turbo_action }.merge(attributes[:data] || {})
          attributes
        end

        def tab_attributes
          {
            role: "tab",
            id: @id,
            class: classes,
            'aria-selected': active,
            'aria-controls': @controls,
            tabindex: active ? 0 : -1,
            data: {
              'tabs-target': "tab",
              'tabs-index-param': index,
              'tabs-src-param': src,
              'tabs-reload-param': reload,
              action: "click->tabs#open"
            }
          }
        end

        def classes
          class_names(
            "tab",
            "tab-active" => active?,
            DISABLED_CLASSES => disabled?
          )
        end
      end
    end
  end
end
