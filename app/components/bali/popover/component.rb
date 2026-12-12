# frozen_string_literal: true

module Bali
  module Popover
    # One panel, rendered once, that any number of triggers on the page open next to themselves:
    # every element whose `aria-controls` names the popover's `id:`. It can also be opened from
    # JavaScript against an element or a text selection (a `Range`).
    class Component < ApplicationViewComponent
      # @param id [String] What the triggers name in `aria-controls`.
      # @param options [Hash] `data:` lands on the element that holds the controller, which stays
      #   where it was rendered; everything else (`class:`, `role:`, `aria:`) on the panel.
      def initialize(id:, **options)
        @id = id
        @options = options
      end

      def call
        tag.div(**wrapper_attributes) { tag.div(content, **panel_attributes) }
      end

      private

      # The panel is parked here while closed, so a host controller on this element or above
      # it finds its targets inside the panel whether it is open or not.
      def wrapper_attributes
        options = { data: @options.fetch(:data, {}).dup }
        prepend_controller(options, "popover")
        prepend_action(options, "turbo:before-cache@document->popover#close")

        options.merge(id: @id, class: "popover-component")
      end

      # `hidden`, not a rule in the component's sheet: a host's `class: "flex"` on the panel would
      # beat that and show it parked; preflight's `[hidden]` is `!important`.
      def panel_attributes
        @options.except(:data).merge(
          class: class_names("popover-panel", @options[:class]),
          hidden: true,
          tabindex: -1,
          data: { popover_target: "panel" }
        )
      end
    end
  end
end
