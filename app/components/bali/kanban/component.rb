# frozen_string_literal: true

module Bali
  module Kanban
    class Component < ApplicationViewComponent
      # Tailwind safelist: md:grid-cols-1 md:grid-cols-2 md:grid-cols-3 md:grid-cols-4
      GRID_COLS = {
        1 => "md:grid-cols-1",
        2 => "md:grid-cols-2",
        3 => "md:grid-cols-3",
        4 => "md:grid-cols-4"
      }.freeze

      LAYOUTS = %i[grid flow].freeze

      # 17rem is the header chrome the reference boards (afal-apps) leave above
      # the fold. It is a guess about the host's layout, which is why the offset
      # is a CSS variable — override `--bali-kanban-offset` on any ancestor —
      # and why `height:` is opt-in rather than a default.
      VIEWPORT_HEIGHT_CLASS = "h-[calc(100vh-var(--bali-kanban-offset,17rem))]"

      # What `:full` keeps of `:viewport` below `lg`: the cap an app has today on a phone, where
      # the flex chain index.css builds from `lg` up does not apply. A constant of its own and
      # not the one above with a prefix, because Tailwind generates only the classes it reads
      # whole in the source, in Bali's build and in the host apps'.
      FULL_HEIGHT_CLASS = "max-lg:h-[calc(100vh-var(--bali-kanban-offset,17rem))]"

      renders_many :columns, ->(title:, status:, color: :ghost, count: nil, **opts) do
        Column::Component.new(
          title: title, status: status, color: color, count: count,
          sortable_config: sortable_config, layout: layout, keyboard_hint_id: keyboard_hint_id, **opts
        )
      end

      # @param resource_name [String] Name of the resource for position params (e.g., "roadmap_item")
      # @param group_name [String] SortableJS group name for cross-column dragging (default: "kanban").
      #   Two boards on one page each take their own: with one name, the drag, the arrow keys and
      #   the save queue treat them as one board.
      # @param list_param_name [String] Param name sent for the target column (default: "status")
      # @param response_kind [Symbol] :turbo_stream (default) or :html. A server that refuses a
      #   move says why with a turbo-stream of its own toast, which only renders when the request
      #   asks for one.
      # @param layout [Symbol] :grid (default) caps at 4 columns side by side;
      #   :flow lays every column on one horizontally scrolling row (w-72 each)
      # @param height [Symbol, String, nil] nil (default: the board grows with its
      #   content), :viewport (cap to the visible viewport minus
      #   `--bali-kanban-offset`, 17rem by default), :full, or a height utility class.
      #   A bounded board scrolls each column's card list internally.
      #
      #   `:full` fills what its page leaves of the screen and measures nothing: `height: 100%`
      #   and a flex chain, like ShowPage's `height: :full` and SplitView's. Put the board in a
      #   `Bali::ShowPage::Component` with `height: :full` (itself in an AppLayout with
      #   `viewport_locked: true`). The plain elements between that page body and the board need
      #   nothing: index.css makes each a link of the chain. One with its own `flex` keeps it and,
      #   with no `flex-row`, becomes a column from `lg`; one with `block` leaves the element
      #   inside it with no height to pass on, so give that one `h-full`. Outside a ShowPage
      #   nothing carries the chain: the board has to be a direct child of the box that has the
      #   height, or every element between them needs `h-full`. With no bounded ancestor the
      #   board grows with its cards. From `lg` up; below it the board caps like `:viewport`.
      # @param options [Hash] `id:` is rendered on the board's root and names its keyboard hint
      #   (`<id>-keyboard-hint`); `class:` goes on the inner container.
      # rubocop:disable Metrics/ParameterLists
      def initialize(
        resource_name: nil,
        group_name: "kanban",
        list_param_name: "status",
        response_kind: :turbo_stream,
        layout: :grid,
        height: nil,
        **options
      )
        # rubocop:enable Metrics/ParameterLists
        @resource_name = resource_name
        @group_name = group_name
        @list_param_name = list_param_name
        @response_kind = response_kind
        @layout = validate_layout(layout)
        @height_class = height_class_for(height)
        @full_height = height == :full
        @options = options
        # Per board: two boards on one page would otherwise describe their cards with one hint.
        @keyboard_hint_id = "#{options[:id].presence || "kanban-#{SecureRandom.hex(4)}"}-keyboard-hint"
      end

      private

      attr_reader :resource_name, :group_name, :list_param_name, :response_kind, :layout,
                  :height_class, :options, :keyboard_hint_id

      def full_height? = @full_height

      def validate_layout(layout)
        return layout if LAYOUTS.include?(layout)

        raise ArgumentError,
              "Unknown Bali::Kanban layout: #{layout.inspect}. Use one of #{LAYOUTS.inspect}"
      end

      def height_class_for(height)
        case height
        when nil then nil
        when :viewport then VIEWPORT_HEIGHT_CLASS
        when :full then FULL_HEIGHT_CLASS
        when String then height
        else
          raise ArgumentError,
                "Unknown Bali::Kanban height: #{height.inspect}. " \
                "Use :viewport, :full, a height utility class, or nil"
        end
      end

      def sortable_config
        { group_name:, list_param_name:, resource_name:, response_kind: }
      end

      # A drop is a mouse gesture with no textual result: the DOM changes, the
      # focus does not move, and nothing is announced. Nor is anything when the
      # server refuses the move and the card goes back. The live region is the
      # only way either reaches a screen reader, so the board owns one and
      # listens for both events the columns' SortableLists dispatch. Both move
      # the counts too: the badge in each column's header and the name of its
      # list.
      #
      # The sentences are interpolated in JavaScript, so Ruby hands the
      # controller the translated templates rather than finished strings, and
      # every plural form of the list's name, for the count it comes to.
      def board_attributes
        {
          id: options[:id].presence,
          class: class_names("kanban-component", ("kanban-component--full" if full_height?)),
          data: {
            controller: "kanban",
            action: "bali:sortable-list:end->kanban#moved bali:sortable-list:revert->kanban#reverted",
            kanban_announcement_value: I18n.t("bali_view.kanban.card_moved"),
            kanban_revert_announcement_value: I18n.t("bali_view.kanban.card_reverted"),
            kanban_column_labels_value: column_labels
          }
        }
      end

      # The controller reads these as a JSON object, and anything else stopped every count: a Hash
      # even where the host's locale lacks the key and has no fallback, or writes it as one string.
      def column_labels
        labels = I18n.t("bali_view.kanban.column_label", default: {})
        labels.is_a?(Hash) ? labels : {}
      end

      # `kanban-board` is the hook index.css hangs `:full` from, and the one an app's own rules
      # can use: the root also holds the live region and the keyboard hint.
      def container_classes
        class_names("kanban-board", layout_classes, height_class, options[:class])
      end

      def layout_classes
        if layout == :flow
          "flex gap-4 overflow-x-auto"
        else
          col_class = GRID_COLS.fetch(columns.size.clamp(1, 4), GRID_COLS[4])
          "grid grid-cols-1 gap-4 #{col_class}"
        end
      end
    end
  end
end
