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
        # @param column_disabled [Boolean] Passed from the parent Column: the card
        #   of a disabled column cannot move.
        # @param keyboard_hint_id [String, nil] Id of the board's keyboard hint,
        #   passed from the parent Column. A card rendered on its own has none.
        # rubocop:disable Metrics/ParameterLists
        def initialize(update_url: nil, label: nil, record_id: nil, column_disabled: false,
                       keyboard_hint_id: nil, **options)
          # rubocop:enable Metrics/ParameterLists
          @update_url = update_url
          @label = label
          @record_id = record_id
          @column_disabled = column_disabled
          @keyboard_hint_id = keyboard_hint_id
          @options = options
        end

        private

        attr_reader :update_url, :label, :record_id, :column_disabled, :keyboard_hint_id, :options

        # Host options pass through — `data:` MERGES under the component's own
        # keys instead of being dropped (#1027): the column-lock recipe
        # components.md documents (`data: { sortable_item_pull: "false" }`)
        # depends on it reaching the card element.
        #
        # `sortable-item` is what SortableList's arrows act on. A card that can
        # move renders its tabindex rather than leaving it to the list's connect,
        # which only reaches the cards present when it runs: a card a
        # turbo-stream adds later is a tab stop all the same. A card that cannot
        # move (no `update_url`, or a disabled column) is not rendered as one, the
        # way a disabled SortableList keeps its items out of the tab order.
        def html_attributes
          attrs = options.except(:class, :data, :aria, :"aria-describedby")
          attrs[:class] = class_names("kanban-card sortable-item p-3", options[:class])
          attrs[:role] ||= "listitem"
          attrs[:tabindex] ||= 0 if movable?
          aria = aria_attributes
          attrs[:aria] = aria if aria.any?
          data = (options[:data] || {}).merge(
            { sortable_update_url: update_url, sortable_item_id: record_id, kanban_card_label: label }.compact
          )
          attrs[:data] = data if data.any?
          attrs
        end

        def movable?
          update_url.present? && !column_disabled
        end

        # The keyboard hint joins whatever description the host gave the card, after it. Keys as
        # symbols: a host's `"describedby"` would otherwise render beside this one, and a parser
        # keeps only the first of two attributes of one name.
        def aria_attributes
          aria = (options[:aria] || {}).to_h.symbolize_keys
          described_by = [ options[:"aria-describedby"], aria[:describedby], (keyboard_hint_id if movable?) ]
          aria[:describedby] = described_by.compact_blank.join(" ").presence
          aria.compact
        end
      end
    end
  end
end
