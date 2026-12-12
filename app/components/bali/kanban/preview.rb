# frozen_string_literal: true

module Bali
  module Kanban
    # @label Kanban
    # Kanban board built on top of SortableList, supporting drag-and-drop
    # between columns. Each column maps to a status value sent to the server on drop.
    #
    # ## Requirements
    # - SortableJS (loaded dynamically by SortableList)
    # - Stimulus controller `sortable-list`
    class Preview < ApplicationViewComponentPreview
      # @label Default
      # A basic Kanban board with three status columns.
      # Drag cards between columns to reorder. These cards carry no
      # `update_url`, so a drop saves nothing and they do not lift under the
      # pointer: see Scrollable Board for cards that do.
      def default
        render_with_template
      end

      # @label With Custom Colors
      # Each column can use a different DaisyUI badge color for its header indicator.
      def with_colors
        render_with_template
      end

      # @label With Footer
      # Columns accept an optional `footer` slot rendered after the card list —
      # the classic "+ add card" action. The footer lives outside the
      # SortableList, so it is never draggable and doesn't interfere with
      # dragging cards between columns.
      def with_footer
        render_with_template
      end

      # @label Scrollable Board
      # A real board: `layout: :flow` lays all columns on one horizontally
      # scrolling row (the `:grid` default caps at 4), and `height: :viewport`
      # caps the board to the visible viewport so each column's card list
      # scrolls internally instead of stretching the page.
      #
      # The `:viewport` height is `calc(100dvh - var(--bali-kanban-offset, 17rem))`
      # — override `--bali-kanban-offset` on any ancestor to match your app's
      # header chrome.
      #
      # The empty column keeps a visible drop area (dashed border) driven by
      # CSS `:has()`, so it reacts live: drag the last card out of a column and
      # the affordance appears; hover a drag over the empty column and it
      # yields to SortableJS's preview.
      #
      # Every card has an `update_url` and lifts under the pointer, except in
      # "Blocked": rendered with `disabled: true`, its cards cannot be dragged
      # out and do not lift.
      def scrollable_board
        render_with_template
      end

      # @label Full Height
      # `height: :full` fills what the page leaves of a bounded ancestor, here a box of 600px
      # holding a ShowPage with `height: :full`: the board ends where the page body ends, each
      # column scrolls its own cards and the box does not scroll. No offset to guess, unlike
      # `:viewport`'s `--bali-kanban-offset`. It is `height: 100%` and a flex chain, so there
      # has to be a bounded ancestor: with none the board grows with its cards, from its floor
      # up. The `div`s between the page body and the board belong to the app, and the board
      # reaches through them. From `lg` up; below it the board caps like `:viewport`.
      #
      # `box: short` is a short screen: what the box leaves the board is less than a card. The
      # board keeps a floor of 22rem instead, and the box, which scrolls like an AppLayout's
      # `<main>`, scrolls to it. `floor: none` passes `class: "lg:min-h-0"` to the board, and a
      # host utility like that one replaces the floor.
      # @param layout select { choices: [grid, flow] }
      # @param box select { choices: [tall, short] }
      # @param floor select { choices: [default, none] }
      def full_height(layout: :grid, box: :tall, floor: :default)
        render_with_template(locals: { layout: layout.to_sym, box: box.to_sym, floor: floor.to_sym })
      end

      # @label Rejecting Board
      # The card moves at once and the server only confirms. A move PATCHes the card's
      # `update_url` with `task[position]` (1-based) and `task[status]` (the column's `status:`),
      # and, from a card with a `record_id:`, `task[after_id]` and `task[before_id]`: the ids of
      # the cards around it, which stay right when a filter hides part of the column. The
      # request asks for a turbo-stream, the Kanban default.
      #
      # - **A 2xx confirms the move.** This server answers 204, with no body.
      # - **Anything else puts the card back** where it was, and the column counts with it: an
      #   answer outside 2xx, a network error or a timeout, or a 2xx reached through a redirect.
      #   The cards marked "Refused" get a 422 whose turbo-stream appends the server's own toast
      #   to `#toast-notifications` (`turbo_stream.append "toast-notifications", …`). A refusal
      #   that brings none gets Bali's default toast.
      # - **A screen reader hears it** through the board's live region, which says the card went
      #   back and where.
      #
      # Each column's count and the name of its card list follow the cards as they move and come
      # back. They change by difference: "Done" is rendered with `count: 24` and shows two cards,
      # and a card dropped there makes it 25.
      def rejecting_board
        render_with_template
      end
    end
  end
end
