# frozen_string_literal: true

require "test_helper"

class BaliKanbanComponentTest < ComponentTestCase
  def test_renders_grid_container
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("div.grid.grid-cols-1.gap-4")
  end

  def test_renders_columns
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
      k.with_column(title: "Done", status: "done")
    end

    assert_selector("h3", text: "Todo")
    assert_selector("h3", text: "Done")
  end

  def test_grid_cols_match_column_count
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "A", status: "a")
      k.with_column(title: "B", status: "b")
      k.with_column(title: "C", status: "c")
    end

    assert_selector("div.md\\:grid-cols-3")
  end

  def test_grid_cols_cap_at_four
    render_inline(Bali::Kanban::Component.new) do |k|
      5.times { |i| k.with_column(title: "Col #{i}", status: "s#{i}") }
    end

    assert_selector("div.md\\:grid-cols-4")
  end

  # A server that refuses a move says why with a turbo-stream of its own toast, which only renders
  # when the request asks for one.
  def test_defaults_to_turbo_stream
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("[data-sortable-list-response-kind-value='turbo-stream']")
  end

  def test_response_kind_can_still_be_html
    render_inline(Bali::Kanban::Component.new(response_kind: :html)) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("[data-sortable-list-response-kind-value='html']")
  end

  # A column a turbo-stream re-renders on its own asks for what the board's columns ask for.
  def test_column_rendered_on_its_own_defaults_to_turbo_stream
    render_inline(Bali::Kanban::Column::Component.new(title: "Todo", status: "todo"))

    assert_selector("[data-sortable-list-response-kind-value='turbo-stream']")
  end

  # The hint's id already derives from the board's id, and a host can only target its own board by it.
  def test_board_carries_the_host_id
    render_inline(Bali::Kanban::Component.new(id: "roadmap")) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-component#roadmap[data-controller='kanban']")
  end

  def test_renders_cards_in_column
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "Task 1" }
        col.with_card { "Task 2" }
      end
    end

    assert_text("Task 1")
    assert_text("Task 2")
  end

  # kanban/index.css reads the attribute too: only a card that carries it lifts under the pointer.
  def test_card_renders_update_url
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1") { "Task" }
      end
    end

    assert_selector("[data-sortable-update-url='/tasks/1']")
  end

  def test_card_without_update_url
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "Static card" }
      end
    end

    assert_no_selector("[data-sortable-update-url]")
  end

  # #1027: the host's `data:` was dropped silently — and components.md prescribes exactly
  # `data: { sortable_item_pull: "false" }` to pin a card to its column. The merge keeps the
  # component's own keys.
  def test_card_merges_host_data_and_options
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1", id: "card-1",
                      data: { sortable_item_pull: "false" }) { "Pinned" }
      end
    end

    assert_selector("#card-1[data-sortable-item-pull='false'][data-sortable-update-url='/tasks/1']")
  end

  # A parser keeps only the first of two attributes of one name, so the markup is counted as text.
  def test_host_data_with_string_keys_gives_the_card_one_update_url
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1", data: { "sortable_update_url" => "/elsewhere", "testid" => "card" }) do
          "Task"
        end
      end
    end

    assert_equal(1, rendered_content.scan("data-sortable-update-url=").size)
    assert_selector(".kanban-card[data-sortable-update-url='/tasks/1'][data-testid='card']")
  end

  # The server places a card by the ids of its visible neighbours, which SortableList reads off
  # this attribute.
  def test_card_with_record_id_carries_the_sortable_item_id
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/7", record_id: 7) { "Task" }
      end
    end

    assert_selector("[role='listitem'][data-sortable-item-id='7']")
  end

  def test_card_without_record_id_carries_no_sortable_item_id
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/7") { "Task" }
      end
    end

    assert_no_selector("[data-sortable-item-id]")
  end

  # `.sortable-item` is what SortableList's arrows act on. The tabindex is rendered rather than
  # left to the list's connect, which only reaches the cards present when it runs: a card a
  # turbo-stream appends later is focusable all the same.
  def test_draggable_card_is_focusable_and_a_sortable_item
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1") { "Task" }
      end
    end

    assert_selector(".kanban-card.sortable-item[tabindex='0']")
  end

  # Nothing would save its move: the card does not render itself as a tab stop.
  def test_card_without_update_url_is_not_rendered_focusable
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "Static card" }
      end
    end

    assert_selector(".kanban-card.sortable-item")
    assert_no_selector("[tabindex]")
  end

  # SortableList keeps the items of a disabled list out of the tab order; the column's cards follow.
  def test_card_in_a_disabled_column_is_not_a_keyboard_target
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Blocked", status: "blocked", disabled: true) do |col|
        col.with_card(update_url: "/tasks/1") { "Task" }
      end
    end

    assert_selector(".kanban-card.sortable-item[data-sortable-update-url='/tasks/1']")
    assert_no_selector(".kanban-card[tabindex]")
    assert_no_selector(".kanban-card[aria-describedby]")
  end

  # Nothing on a focused card says the arrows move it: the board's hidden hint does, once per board.
  def test_board_renders_the_keyboard_hint_once_hidden
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1") { "A" }
        col.with_card(update_url: "/tasks/2") { "B" }
      end
    end

    hint = "Use the arrow keys to move the card: up and down within the column, left and right to another column."
    assert_selector("[hidden][id$='-keyboard-hint']", count: 1, visible: :hidden, exact_text: hint)
  end

  def test_keyboard_hint_is_translated
    I18n.with_locale(:es) do
      render_inline(Bali::Kanban::Component.new) do |k|
        k.with_column(title: "Pendientes", status: "todo")
      end
    end

    hint = "Usa las flechas para mover la tarjeta: arriba y abajo dentro de la columna, izquierda y derecha a otra columna."
    assert_selector("[id$='-keyboard-hint']", visible: :hidden, exact_text: hint)
  end

  def test_card_whose_moves_are_saved_is_described_by_the_keyboard_hint
    render_inline(Bali::Kanban::Component.new(id: "roadmap")) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1") { "Movable" }
        col.with_card { "Static" }
      end
    end

    assert_selector("#roadmap-keyboard-hint", visible: :hidden)
    assert_selector(".kanban-card[aria-describedby='roadmap-keyboard-hint']", text: "Movable")
    assert_selector(".kanban-card:not([aria-describedby])", text: "Static")
  end

  # An empty id is no id: the hint gets an id of its own, and the board renders none.
  def test_board_with_an_empty_id_is_named_like_one_without
    render_inline(Bali::Kanban::Component.new(id: "")) { |k| k.with_column(title: "Todo", status: "todo") }

    assert_match(/\Akanban-\h{8}-keyboard-hint\z/, page.find("[id$='-keyboard-hint']", visible: :hidden)[:id])
    assert_no_selector(".kanban-component[id]")
  end

  def test_each_board_has_its_own_keyboard_hint
    ids = Array.new(2) do
      render_inline(Bali::Kanban::Component.new) { |k| k.with_column(title: "Todo", status: "todo") }
      page.find("[id$='-keyboard-hint']", visible: :hidden)[:id]
    end

    assert_equal(2, ids.uniq.size)
  end

  # A card a turbo-stream appends on its own finds the board's hint through this rule, and the day
  # the board names its hint otherwise, every such card would point at nothing.
  def test_keyboard_hint_id_names_the_hint_the_board_renders
    render_inline(Bali::Kanban::Component.new(id: "task-board")) { |k| k.with_column(title: "Todo", status: "todo") }

    assert_selector("##{Bali::Kanban::Component.keyboard_hint_id('task-board')}", visible: :hidden)
  end

  def test_host_aria_describedby_is_kept_before_the_keyboard_hint
    render_inline(Bali::Kanban::Component.new(id: "roadmap")) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1", "aria-describedby": "due-1") { "Flat" }
        col.with_card(update_url: "/tasks/2", aria: { describedby: "due-2", label: "Second" }) { "Nested" }
      end
    end

    assert_selector(".kanban-card[aria-describedby='due-1 roadmap-keyboard-hint']", text: "Flat")
    assert_selector(".kanban-card[aria-describedby='due-2 roadmap-keyboard-hint'][aria-label='Second']")
  end

  # A parser keeps only the first of two attributes of one name, so the markup is counted as text.
  def test_host_aria_with_string_keys_gives_the_card_one_describedby
    render_inline(Bali::Kanban::Component.new(id: "roadmap")) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/3", aria: { "describedby" => "due-3", "label" => "Third" }) { "Strings" }
      end
    end

    assert_equal(1, rendered_content.scan("aria-describedby=").size)
    assert_selector(".kanban-card[aria-describedby='due-3 roadmap-keyboard-hint'][aria-label='Third']")
  end

  # A turbo-stream that appends a card renders it outside any board: it still moves, with no hint.
  def test_card_rendered_on_its_own_is_focusable_without_a_hint
    render_inline(Bali::Kanban::Card::Component.new(update_url: "/tasks/1")) { "Appended" }

    assert_selector(".kanban-card[tabindex='0']")
    assert_no_selector("[aria-describedby]")
  end

  def test_host_tabindex_wins_over_the_card_default
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(update_url: "/tasks/1", tabindex: -1) { "Task" }
      end
    end

    assert_selector(".kanban-card[tabindex='-1']")
  end

  def test_column_auto_counts_cards
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
        col.with_card { "B" }
        col.with_card { "C" }
      end
    end

    assert_selector(".badge-ghost.badge-sm", text: "3")
  end

  def test_column_explicit_count_overrides_auto
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo", count: 10) do |col|
        col.with_card { "A" }
      end
    end

    assert_selector(".badge-ghost.badge-sm", text: "10")
  end

  # The board counts cards in and out of the badge as they move, so it is there at zero too, hidden
  # until a card arrives. It starts from the column's own count, which may be more than the cards
  # rendered.
  def test_count_badge_is_always_rendered_and_hidden_at_zero
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Backlog", status: "backlog")
      k.with_column(title: "Todo", status: "todo") { |col| col.with_card { "A" } }
      k.with_column(title: "Done", status: "done", count: 24) { |col| col.with_card { "B" } }
    end

    assert_selector("h3 .badge[data-kanban-count]", count: 3, visible: :all)
    assert_selector("h3 .badge[data-kanban-count='0'][hidden]", visible: :hidden, text: "0")
    assert_selector("h3 .badge[data-kanban-count='1']:not([hidden])", exact_text: "1", normalize_ws: true)
    assert_selector("h3 .badge[data-kanban-count='24']:not([hidden])", exact_text: "24", normalize_ws: true)
  end

  def test_column_badge_color
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Done", status: "done", color: :success) do |col|
        col.with_card { "A" }
      end
    end

    assert_selector(".badge-success")
  end

  def test_passes_sortable_config_to_columns
    render_inline(Bali::Kanban::Component.new(
      resource_name: "task",
      group_name: "my-board",
      list_param_name: "status"
    )) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
      end
    end

    assert_selector("[data-sortable-list-group-name-value='my-board']")
    assert_selector("[data-sortable-list-list-id-value='todo']")
    assert_selector("[data-sortable-list-resource-name-value='task']")
  end

  def test_column_footer_renders_its_content
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
        col.with_footer { "+ Agregar tarjeta" }
      end
    end

    assert_text("+ Agregar tarjeta")
  end

  def test_column_footer_renders_outside_the_sortable_list
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
        col.with_footer { "+ Agregar tarjeta" }
      end
    end

    assert_no_selector("[data-controller='sortable-list']", text: "+ Agregar tarjeta")
  end

  def test_column_without_footer_renders_no_footer_wrapper
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
      end
    end

    assert_no_selector(".kanban-column-footer")
  end

  def test_column_renders_sortable_list
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
      end
    end

    assert_selector("[data-controller='sortable-list']")
  end

  def test_a11y_column_is_a_list_of_listitems
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
        col.with_card { "B" }
      end
    end

    assert_selector("[role='list']")
    assert_selector("[role='list'] > [role='listitem']", count: 2)
  end

  def test_a11y_column_label_carries_the_count
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card { "A" }
        col.with_card { "B" }
      end
    end

    assert_selector("[role='list'][aria-label='Todo, 2 cards']")
  end

  # The empty column is the case that used to say nothing at all: no count
  # badge, no cards, an unnamed list. It has to announce that it is empty.
  def test_a11y_empty_column_announces_zero
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Backlog", status: "backlog")
    end

    assert_selector("[role='list'][aria-label='Backlog, 0 cards']")
  end

  def test_a11y_column_label_is_singular_for_one_card
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Doing", status: "doing") do |col|
        col.with_card { "A" }
      end
    end

    assert_selector("[role='list'][aria-label='Doing, 1 card']")
  end

  def test_a11y_column_label_is_translated
    I18n.with_locale(:es) do
      render_inline(Bali::Kanban::Component.new) do |k|
        k.with_column(title: "Pendientes", status: "todo")
      end

      assert_selector("[role='list'][aria-label='Pendientes, 0 tarjetas']")
    end
  end

  # A drop moves the DOM and nothing else — no focus change, no text change. The
  # live region is the only channel the outcome can reach a screen reader
  # through, so the board ships one and the announcement template with it.
  def test_a11y_board_renders_a_live_region_for_drops
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("[role='status'][aria-live='polite'][aria-atomic='true']")
    assert_selector("[data-kanban-target='liveRegion']")
    assert_selector("[data-controller='kanban'][data-action~='bali:sortable-list:end->kanban#moved']")
  end

  # A refused move puts the card back without a word: the board says it in the live region.
  def test_a11y_board_listens_for_the_card_going_back
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("[data-controller='kanban'][data-action~='bali:sortable-list:revert->kanban#reverted']")
  end

  def test_a11y_board_passes_the_translated_announcement_template
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    template = page.find("[data-controller='kanban']")["data-kanban-announcement-value"]
    assert_equal("%{card} moved to %{column}, position %{position} of %{total}", template)
  end

  def test_a11y_board_passes_the_translated_revert_announcement_template
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end
    template = page.find("[data-controller='kanban']")["data-kanban-revert-announcement-value"]
    assert_equal("Couldn't move %{card}; it went back to %{column}", template)

    I18n.with_locale(:es) do
      render_inline(Bali::Kanban::Component.new) do |k|
        k.with_column(title: "Pendientes", status: "todo")
      end
    end
    template = page.find("[data-controller='kanban']")["data-kanban-revert-announcement-value"]
    assert_equal("No se pudo mover %{card}; regresó a %{column}", template)
  end

  # A list's name carries its count, and the board renames it as cards come and go: every plural
  # form travels, for JavaScript to pick the one the new count takes.
  def test_board_carries_the_plural_column_labels
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    labels = JSON.parse(page.find("[data-controller='kanban']")["data-kanban-column-labels-value"])
    assert_equal({ "zero" => "%{title}, 0 cards", "one" => "%{title}, 1 card", "other" => "%{title}, %{count} cards" },
                 labels)
  end

  # A host locale with no `bali_view.kanban.column_label` and no fallback: JavaScript reads the
  # attribute as a JSON object, and a "Translation missing" string there stopped every count.
  def test_board_passes_an_empty_hash_when_the_column_labels_are_missing
    with_a_host_locale do
      render_inline(Bali::Kanban::Component.new) { |k| k.with_column(title: "Todo", status: "todo") }
    end

    assert_equal({}, JSON.parse(page.find("[data-controller='kanban']")["data-kanban-column-labels-value"]))
  end

  # An app that writes the key as one string, with no plural forms, has no forms to hand over.
  def test_board_passes_an_empty_hash_when_the_column_label_is_one_string
    with_a_host_locale(translations: { bali_view: { kanban: { column_label: "%{title}" } } }) do
      render_inline(Bali::Kanban::Component.new) { |k| k.with_column(title: "Todo", status: "todo") }
    end

    assert_equal({}, JSON.parse(page.find("[data-controller='kanban']")["data-kanban-column-labels-value"]))
  end

  # The announcement names the destination column, and JavaScript can only read
  # that off the drop target.
  def test_a11y_list_carries_its_column_title_for_the_announcement
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "In Progress", status: "doing")
    end

    assert_selector("[data-kanban-column-title='In Progress']")
  end

  def test_card_label_overrides_the_announced_name
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(label: "Design landing page") { "Design landing page - due Mar 25" }
      end
    end

    assert_selector("[data-kanban-card-label='Design landing page']")
  end

  def test_flow_layout_renders_a_scrolling_row_instead_of_a_grid
    render_inline(Bali::Kanban::Component.new(layout: :flow)) do |k|
      5.times { |i| k.with_column(title: "Col #{i}", status: "s#{i}") }
    end

    assert_selector("div.flex.gap-4.overflow-x-auto")
    assert_no_selector("div.grid")
  end

  def test_flow_layout_gives_columns_a_fixed_width
    render_inline(Bali::Kanban::Component.new(layout: :flow)) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-column.w-72.shrink-0")
  end

  def test_grid_layout_leaves_column_width_to_the_grid
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_no_selector(".kanban-column.w-72")
  end

  def test_unknown_layout_raises
    error = assert_raises(ArgumentError) { Bali::Kanban::Component.new(layout: :columns) }
    assert_match(/Unknown Bali::Kanban layout/, error.message)
  end

  def test_viewport_height_caps_the_board
    render_inline(Bali::Kanban::Component.new(height: :viewport)) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_includes(page.find(".kanban-board")[:class], "h-[calc(100vh-var(--bali-kanban-offset,17rem))]")
  end

  def test_height_accepts_a_custom_class
    render_inline(Bali::Kanban::Component.new(height: "h-96")) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-board.h-96")
  end

  def test_no_height_by_default
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    refute_match(/\bh-/, page.find(".kanban-board")[:class])
    assert_no_selector(".kanban-component--full")
  end

  # From `lg` the board's height is index.css's, a flex chain with nothing measured; Ruby's part
  # is the cap below it, which keeps what `:viewport` gives a phone. `max-lg:` and not the bare
  # `h-[calc(...)]`, whose guessed offset would apply on a desktop too. A token compare, because
  # the capped class contains the bare one.
  def test_full_height_marks_the_board_and_caps_only_below_lg
    render_inline(Bali::Kanban::Component.new(height: :full)) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-component.kanban-component--full")
    tokens = page.find(".kanban-board")[:class].split
    assert_includes(tokens, "max-lg:h-[calc(100vh-var(--bali-kanban-offset,17rem))]")
    refute_includes(tokens, Bali::Kanban::Component::VIEWPORT_HEIGHT_CLASS)
  end

  # The hook index.css and the apps' own rules hang from, on every board and not only on a
  # `:full` one: a rule keyed on the root alone could not tell the board from the live region
  # and the hint beside it.
  def test_the_inner_container_is_always_the_kanban_board
    render_inline(Bali::Kanban::Component.new(class: "gap-8")) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-component > .kanban-board.grid.gap-8")
    assert_no_selector(".kanban-component--full")
  end

  def test_unknown_height_raises
    error = assert_raises(ArgumentError) { Bali::Kanban::Component.new(height: :fill) }
    assert_match(/Unknown Bali::Kanban height/, error.message)
    assert_match(/:full/, error.message)
  end

  # The flex-col + min-h-0 pair is what makes a height-capped board scroll per
  # column: without min-h-0 the column refuses to shrink below its content and
  # the page scrolls instead.
  def test_column_is_a_flex_column_that_can_shrink
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-column.flex.flex-col.min-h-0")
  end

  def test_card_list_scrolls_internally_and_fills_the_column
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector(".kanban-column-list.overflow-y-auto.flex-1")
  end

  # The empty column's min-height is in kanban/index.css: a min-h utility on
  # the list would beat it and kill the affordance.
  def test_card_list_carries_no_min_height_utility
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    refute_match(/min-h/, page.find(".kanban-column-list")[:class])
  end

  # kanban/index.css reads the attribute too: no card in a disabled column lifts under the pointer.
  def test_column_forwards_disabled_to_the_sortable_list
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Blocked", status: "blocked", disabled: true)
    end

    assert_selector("[data-sortable-list-disabled-value='true']")
  end

  def test_column_is_not_disabled_by_default
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo")
    end

    assert_selector("[data-sortable-list-disabled-value='false']")
  end

  # The lane and the card are painted by kanban/index.css, in @layer components, so a host
  # utility beats them without `!`. A utility left on the template sits in @layer utilities and
  # beats the sheet instead (#1317).
  def test_column_leaves_its_surface_to_the_sheet
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo", class: "bg-primary")
    end

    column_classes = page.find(".kanban-column")[:class].split
    assert_empty(column_classes & %w[bg-base-100 shadow-sm border border-base-200])
    assert_includes(column_classes, "bg-primary")
  end

  # daisyUI's `.card` and `.card-border` live in @layer utilities: `.card` declares a
  # `transition` and `.card-border` a border, and either would beat the sheet's. A class of its
  # own also reaches the touch-drag clone SortableJS hangs off <body>, which no selector
  # through the column does.
  def test_card_is_a_kanban_card_and_not_a_daisyui_card
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_card(class: "cursor-move") { "Task" }
      end
    end

    card_classes = page.find("[role='listitem']")[:class].split
    assert_includes(card_classes, "kanban-card")
    assert_includes(card_classes, "cursor-move")
    assert_empty(card_classes & %w[card card-border bg-base-100])
  end

  # `border-base-200` on the template would beat the sheet's rule, and on the base-300 lane it
  # is all but invisible.
  def test_column_footer_leaves_its_rule_to_the_sheet
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Todo", status: "todo") do |col|
        col.with_footer { "+ Add card" }
      end
    end

    footer_classes = page.find(".kanban-column-footer")[:class].split
    assert_empty(footer_classes & %w[border-t border-base-200])
  end

  # daisyUI paints `badge-ghost` base-200, which all but vanishes on the base-300 lane, and
  # does it from @layer utilities, where only another utility reaches it.
  def test_ghost_badges_in_the_header_are_tinted_for_the_lane
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Backlog", status: "backlog", color: :ghost) do |col|
        col.with_card { "A" }
      end
    end

    badges = page.all("h3 .badge-ghost").map { |badge| badge[:class].split }
    assert_equal(2, badges.size)
    badges.each { |classes| assert_empty(%w[bg-base-content/10 border-transparent] - classes) }
  end

  def test_a_coloured_indicator_is_not_tinted
    render_inline(Bali::Kanban::Component.new) do |k|
      k.with_column(title: "Done", status: "done", color: :success)
    end

    indicator_classes = page.find("h3 .badge-success")[:class].split
    assert_empty(indicator_classes & %w[bg-base-content/10 border-transparent])
  end
end
