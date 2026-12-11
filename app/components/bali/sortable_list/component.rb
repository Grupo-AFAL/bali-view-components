# frozen_string_literal: true

module Bali
  module SortableList
    class Component < ApplicationViewComponent
      renders_many :items, Item::Component

      # A handle inside an item whose move is saving keeps the item's `cursor: progress` from
      # index.css: the components layer, which a utility that matched the handle would beat.
      BASE_CLASSES = "sortable-list-component p-0 " \
                     "[&_.handle:not(.sortable-list-component>[aria-busy=true]_*)]:cursor-grab"

      DEFAULTS = {
        position_param_name: "position",
        list_param_name: "list_id",
        response_kind: :html,
        disabled: false,
        animation: 150
      }.freeze

      # @param resource_name [String] name of the resource being updated. e.g. 'task'
      # @param position_param_name [String] name of the position parameter sent to the server
      # @param list_param_name [String] name of the list parameter sent to the server
      # @param group_name [String] name to group multiple lists to be able to drag items across them
      # @param list_id [String, Integer] Identifier for each list to move items between them
      # @param response_kind [Symbol] :turbo_stream or :html
      # @param handle [String] CSS selector for the drag handle
      # @param disabled [Boolean] disable dragging of items
      # @param animation [Integer] duration of the animation in milliseconds
      #
      # rubocop:disable Metrics/ParameterLists
      def initialize(
        resource_name: nil,
        position_param_name: DEFAULTS[:position_param_name],
        list_param_name: DEFAULTS[:list_param_name],
        group_name: nil,
        list_id: nil,
        response_kind: DEFAULTS[:response_kind],
        handle: nil,
        disabled: DEFAULTS[:disabled],
        animation: DEFAULTS[:animation],
        **options
      )
        @resource_name = resource_name
        @position_param_name = position_param_name
        @list_param_name = list_param_name
        @group_name = group_name
        @list_id = list_id
        @response_kind = response_kind
        @handle = handle
        @disabled = disabled
        @animation = animation
        @options = build_options(options)
      end
      # rubocop:enable Metrics/ParameterLists

      private

      attr_reader :options

      def build_options(opts)
        result = prepend_class_name(opts, BASE_CLASSES)
        result = prepend_class_name(result, item_cursor_class) if item_cursor_class
        result = prepend_controller(result, "sortable-list")
        prepend_values(result, "sortable-list", controller_values)
      end

      def item_cursor_class
        # When no handle is specified, items are draggable directly
        # When a handle is specified, only the handle should show grab cursor
        # The items of a disabled list cannot be dragged at all.
        # An item whose move is saving shows `cursor: progress` from index.css instead: that rule
        # sits in the components layer, where a utility matching the item too would beat it.
        return if @handle || @disabled

        "[&_.sortable-item:not([aria-busy=true])]:cursor-grab"
      end

      def controller_values
        {
          animation: @animation,
          disabled: @disabled,
          group_name: @group_name,
          handle: @handle,
          list_id: @list_id,
          list_param_name: @list_param_name,
          position_param_name: @position_param_name,
          resource_name: @resource_name,
          response_kind: request_js_response_kind
        }
      end

      # @rails/request.js only knows 'turbo-stream' (hyphen): any other spelling
      # leaves the PATCH with `Accept: */*`, and Rails answers it with HTML (#1730).
      def request_js_response_kind
        @response_kind.to_s.tr("_", "-")
      end
    end
  end
end
