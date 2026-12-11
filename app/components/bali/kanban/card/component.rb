# frozen_string_literal: true

module Bali
  module Kanban
    module Card
      class Component < ApplicationViewComponent
        # @param update_url [String, nil] URL to PATCH when card is dropped (position + list_id)
        # @param label [String, nil] Short name for the card, used when a drop is
        #   announced. Defaults to the card's own text, which is right for a card
        #   whose first line is its title and wrong for one that leads with a
        #   date or an avatar.
        # @param record_id [String, Integer, nil] Id of the record the card shows.
        #   A drop sends the ids of the cards around it (`after_id`, `before_id`),
        #   which stay right when a filter hides part of the column.
        def initialize(update_url: nil, label: nil, record_id: nil, **options)
          @update_url = update_url
          @label = label
          @record_id = record_id
          @options = options
        end

        private

        attr_reader :update_url, :label, :record_id, :options

        # Host options pass through — `data:` MERGES under the component's own
        # keys instead of being dropped (#1027): the column-lock recipe
        # components.md documents (`data: { sortable_item_pull: "false" }`)
        # depends on it reaching the card element.
        #
        # `sortable-item` is what SortableList's arrows act on. The tabindex is
        # rendered rather than left to the list's connect, which only reaches the
        # cards present when it runs; a card a turbo-stream adds later is a tab
        # stop all the same. A card with no `update_url` saves nothing, so it is
        # not rendered as one.
        def html_attributes
          attrs = options.except(:class, :data)
          attrs[:class] = class_names("kanban-card sortable-item p-3", options[:class])
          attrs[:role] ||= "listitem"
          attrs[:tabindex] ||= 0 if update_url
          data = (options[:data] || {}).merge(
            { sortable_update_url: update_url, sortable_item_id: record_id, kanban_card_label: label }.compact
          )
          attrs[:data] = data if data.any?
          attrs
        end
      end
    end
  end
end
