# frozen_string_literal: true

module Bali
  module SortableList
    module Item
      class Component < ApplicationViewComponent
        renders_one :list, SortableList::Component

        BASE_CLASSES = "sortable-item p-2 bg-base-100 border border-base-300 " \
                       "first:rounded-t last:rounded-b " \
                       "[&_.sortable-list-component]:pl-4 [&_.sortable-list-component]:pt-2"

        # @param update_url [String] URL to PATCH when the item is dropped
        # @param item_pull [Boolean] whether the item can leave its list for another of its group
        # @param record_id [String, Integer, nil] Id of the record the item shows. A drop sends the
        #   ids of the items around it (`after_id`, `before_id`), which stay right when a filter
        #   hides part of the list.
        def initialize(update_url:, item_pull: true, record_id: nil, **options)
          @options = build_options(options, update_url, item_pull, record_id)
        end

        private

        attr_reader :options

        def build_options(opts, update_url, item_pull, record_id)
          result = prepend_class_name(opts, BASE_CLASSES)
          result = prepend_data_attribute(result, "sortable-item-pull", item_pull)
          # Read by placement.js (idOf) and index.js (moveParams, replacementOf).
          result = prepend_data_attribute(result, "sortable-item-id", record_id) unless record_id.nil?
          prepend_data_attribute(result, "sortable-update-url", update_url)
        end
      end
    end
  end
end
