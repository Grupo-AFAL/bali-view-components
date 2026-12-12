# frozen_string_literal: true

require "test_helper"

# The structured listing exists to stop hosts writing the row wiring by hand, so
# most of what is worth asserting here is the wiring it writes for them.
class BaliSplitViewListComponentTest < ComponentTestCase
  def render_list(list_options = {}, items: [ { id: 1, title: "First", href: "/inbox?selected=1" } ])
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list(**list_options) do |list|
        items.each { |item| list.with_item(**item) }
      end
    end
  end

  # --- the wiring, which is the whole point -------------------------------------------

  def test_row_carries_the_frame_the_split_view_declared
    render_list
    assert_selector('.split-view-item[data-turbo-frame="inbox-detail"]')
  end

  def test_row_carries_the_controller_target_and_action
    render_list
    assert_selector('.split-view-item[data-split-view-target="row"]')
    assert_selector('.split-view-item[data-action="click->split-view#select"]')
  end

  # The frame is what `advance:` controls; a link-level one would silently beat it.
  def test_row_does_not_carry_a_turbo_action_of_its_own
    render_list
    assert_no_selector(".split-view-item[data-turbo-action]")
  end

  def test_row_is_a_link_to_its_href_and_keeps_the_row_class
    render_list
    assert_selector('a.split-view-row.split-view-item[href="/inbox?selected=1"]')
  end

  def test_row_gets_a_dom_id_derived_from_the_frame_and_its_own_id
    render_list
    assert_selector("a#inbox-detail-item-1")
  end

  # --- selection is decided once, by the list ------------------------------------------

  def test_the_matching_item_is_marked_current_and_no_other
    render_list(
      { selected: 2 },
      items: [
        { id: 1, title: "First", href: "/inbox?selected=1" },
        { id: 2, title: "Second", href: "/inbox?selected=2" },
        { id: 3, title: "Third", href: "/inbox?selected=3" }
      ]
    )

    assert_selector('.split-view-item[aria-current="true"]', count: 1)
    assert_selector('a#inbox-detail-item-2[aria-current="true"]')
  end

  # Ids arrive from params as Strings and from records as Integers.
  def test_selection_compares_ids_across_types
    render_list({ selected: "1" })
    assert_selector('a#inbox-detail-item-1[aria-current="true"]')
  end

  def test_nothing_is_current_without_a_selection
    render_list
    assert_no_selector(".split-view-item[aria-current]")
  end

  def test_an_item_without_an_id_is_never_current
    render_list({ selected: 1 }, items: [ { title: "First", href: "/inbox?selected=1" } ])
    assert_no_selector(".split-view-item[aria-current]")
  end

  # --- the fields, as taken from the two listings this generalises ---------------------

  def test_renders_title_subtitle_icon_tags_and_meta
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list do |list|
        list.with_item(id: 1, title: "Contract", href: "/x", subtitle: "Legal",
                       icon: "file-text", meta: "12 Aug") do |row|
          row.with_tag(text: "Approval", color: :info)
          row.with_tag(text: "Urgent", color: :error)
        end
      end
    end

    assert_selector(".split-view-item", text: "Contract")
    assert_selector(".split-view-item", text: "Legal")
    assert_selector(".split-view-item svg")
    assert_selector(".split-view-item .badge", count: 2)
    assert_selector(".split-view-item", text: "12 Aug")
  end

  # `:error` is the overdue case; test/bali/theme_contrast_test.rb measures its soft mix.
  Bali::SplitView::List::Item::Component::META_COLORS.each_key do |color|
    define_method("test_meta_color_#{color}_paints_the_meta_in_its_soft_mix") do
      render_list({}, items: [ { id: 1, title: "T", href: "/x", meta: "1 Jan", meta_color: color } ])
      assert_selector(".split-view-item .text-soft-#{color}", text: "1 Jan")
    end
  end

  Bali::SplitView::List::Item::Component::DEPRECATED_META_COLORS.each_key do |color|
    define_method("test_meta_color_#{color}_still_paints_but_is_deprecated") do
      assert_deprecated(/\(meta_color: :#{color}\) is deprecated/, Bali.deprecator) do
        render_list({}, items: [ { id: 1, title: "T", href: "/x", meta: "1 Jan", meta_color: color } ])
      end
      assert_selector(".split-view-item .text-soft-#{color}", text: "1 Jan")
    end
  end

  def test_meta_colors_in_use_are_not_deprecated
    assert_not_deprecated(Bali.deprecator) do
      render_list({}, items: [ { id: 1, title: "T", href: "/x", meta: "1 Jan", meta_color: :error },
                               { id: 2, title: "U", href: "/y", meta: "2 Jan", meta_color: :warning },
                               { id: 3, title: "V", href: "/z", meta: "3 Jan" } ])
    end
  end

  def test_meta_is_neutral_without_a_color
    render_list({}, items: [ { id: 1, title: "T", href: "/x", meta: "1 Jan" } ])
    assert_selector(".split-view-item .text-base-content\\/70", text: "1 Jan")
  end

  def test_free_block_content_renders_inside_the_row
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list do |list|
        list.with_item(id: 1, title: "T", href: "/x") { "EXTRA ROW CONTENT" }
      end
    end

    assert_selector(".split-view-item", text: "EXTRA ROW CONTENT")
  end

  # --- header and empty state -----------------------------------------------------------

  def test_header_and_count_render
    render_list({ header: "Inbox", count: 42 })
    assert_selector(".split-view-list", text: "Inbox")
    assert_selector('[data-testid="list-count"]', text: "42")
  end

  def test_empty_state_replaces_the_rows_when_there_are_none
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list do |list|
        list.with_empty_state { "NOTHING HERE" }
      end
    end

    assert_selector(".split-view-list", text: "NOTHING HERE")
    assert_no_selector(".split-view-item")
  end

  # --- the filter pills -------------------------------------------------------------------

  def render_with_filters(list_options = {}, filters: [ { label: "Todas", href: "/inbox" } ])
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list(**list_options) do |list|
        filters.each { |filter| list.with_filter(**filter) }
        list.with_item(id: 1, title: "First", href: "/inbox?selected=1")
      end
    end
  end

  # Renders one pill at `url` and hands back its `<a>`, which is what almost every
  # assertion below is about.
  def pill_at(url, mode: :single, **filter)
    with_request_url(url) do
      render_with_filters({ filter_mode: mode }, filters: [ { label: "P" }.merge(filter) ])
    end
    page.find("a.split-view-filter")
  end

  def test_a_pill_is_a_link_to_its_href
    render_with_filters
    assert_selector('.split-view-list-filters a.split-view-filter[href="/inbox"]', text: "Todas")
  end

  # A link and not a form control, which is the whole design: a click is a plain
  # GET, so the server resets the paging and the params travel on their own.
  def test_the_band_is_not_a_form
    render_with_filters
    assert_no_selector('[data-testid="list-filters"] form')
    assert_no_selector('[data-testid="list-filters"] input')
    assert_no_selector('[data-testid="list-filters"] button')
  end

  def test_no_band_without_pills
    render_list
    assert_no_selector('[data-testid="list-filters"]')
  end

  def test_a_pill_needs_either_a_param_and_value_or_an_href
    error = assert_raises(ArgumentError) do
      render_with_filters({}, filters: [ { label: "Broken" } ])
    end

    assert_match(/needs `param:` AND `value:`/, error.message)
  end

  # `param:` alone built `?bucket=` — a filter for the empty string, which a
  # listing that honours it answers with nothing. Not "no filter": the opposite
  # of what someone writing it would expect.
  def test_a_pill_with_a_param_but_no_value_raises
    error = assert_raises(ArgumentError) do
      render_with_filters({}, filters: [ { label: "Todas", param: :bucket } ])
    end

    assert_match(/filters to nothing rather than to everything/, error.message)
  end

  # An explicit "clear" pill is an href one, which is what the guide shows.
  def test_the_clearing_pill_is_an_href_pill
    render_with_filters({}, filters: [ { label: "Todas", href: "/inbox" } ])
    assert_selector('.split-view-filter[href="/inbox"]', text: "Todas")
  end

  # `value: false` and `value: 0` are values, not absences.
  def test_a_falsey_value_is_still_a_value
    render_with_filters({}, filters: [ { label: "Borradores", param: :draft, value: false } ])
    assert_selector(".split-view-filter", text: "Borradores")
  end

  # --- the URLs the component builds: single mode -------------------------------------------

  def test_single_an_inactive_pill_sets_the_param
    assert_equal "/split-view?status=done",
      pill_at("/split-view", param: :status, value: "done")["href"]
  end

  # What replaces a Clear button.
  def test_single_the_active_pill_drops_the_param
    assert_equal "/split-view", pill_at("/split-view?status=done", param: :status, value: "done")["href"]
  end

  def test_single_clicking_another_pill_replaces_the_value
    assert_equal "/split-view?status=draft",
      pill_at("/split-view?status=done", param: :status, value: "draft")["href"]
  end

  def test_single_marks_the_active_pill
    active = pill_at("/split-view?status=done", param: :status, value: "done")
    assert_equal "true", active["data-active"]
    assert_equal "true", active["aria-current"]
  end

  def test_single_leaves_an_inactive_pill_unmarked
    inactive = pill_at("/split-view", param: :status, value: "done")
    assert_equal "false", inactive["data-active"]
    assert_nil inactive["aria-current"]
  end

  # --- the URLs the component builds: multi mode --------------------------------------------

  # The case the other multi tests missed: nothing filtered yet, so the param does
  # not exist and the component has to create the whole nested structure. It got
  # this wrong — `request.query_parameters` is a HashWithIndifferentAccess, which
  # converts a Hash on write, so building the nesting through `||=` mutated a copy
  # that was never stored and the pill linked to an unfiltered listing.
  def test_multi_creates_the_param_when_nothing_is_filtered_yet
    assert_equal "/split-view?q%5Bstatus_in%5D%5B%5D=done",
      pill_at("/split-view", mode: :multi, param: "q[status_in]", value: "done")["href"]
  end

  def test_single_creates_a_nested_param_when_nothing_is_filtered_yet
    assert_equal "/split-view?q%5Bstatus%5D=done",
      pill_at("/split-view", param: "q[status]", value: "done")["href"]
  end

  def test_multi_an_inactive_pill_adds_its_value_to_the_others
    href = pill_at("/split-view?q%5Bstatus_in%5D%5B%5D=done", mode: :multi,
                   param: "q[status_in]", value: "draft")["href"]

    assert_equal "/split-view?q%5Bstatus_in%5D%5B%5D=done&q%5Bstatus_in%5D%5B%5D=draft", href
  end

  # The point of multi: a pill removes ITS value and leaves the rest alone.
  def test_multi_an_active_pill_removes_only_its_own_value
    url = "/split-view?q%5Bstatus_in%5D%5B%5D=done&q%5Bstatus_in%5D%5B%5D=draft"

    assert_equal "/split-view?q%5Bstatus_in%5D%5B%5D=draft",
      pill_at(url, mode: :multi, param: "q[status_in]", value: "done")["href"]
    assert_equal "/split-view?q%5Bstatus_in%5D%5B%5D=done",
      pill_at(url, mode: :multi, param: "q[status_in]", value: "draft")["href"]
  end

  # Dropping the last value must not leave `?q=` behind.
  def test_multi_removing_the_last_value_prunes_the_empty_parent
    assert_equal "/split-view",
      pill_at("/split-view?q%5Bstatus_in%5D%5B%5D=done", mode: :multi,
              param: "q[status_in]", value: "done")["href"]
  end

  def test_multi_marks_every_active_pill_without_aria_current
    with_request_url("/split-view?q%5Bstatus_in%5D%5B%5D=done&q%5Bstatus_in%5D%5B%5D=draft") do
      render_with_filters(
        { filter_mode: :multi },
        filters: [
          { label: "Done", param: "q[status_in]", value: "done" },
          { label: "Draft", param: "q[status_in]", value: "draft" },
          { label: "Other", param: "q[status_in]", value: "other" }
        ]
      )
    end

    # Several are current at once, which is precisely what `aria-current` cannot say.
    assert_selector('.split-view-filter[data-active="true"]', count: 2)
    assert_no_selector(".split-view-filter[aria-current]")
  end

  # Neither `?q=x` nor `?q[]=x` asked for a filter, so the pill replaces it.
  def test_a_scalar_q_gives_way_to_the_nested_param
    assert_equal "/split-view?q%5Bgenre_in%5D=Drama",
      pill_at("/split-view?q=x", param: "q[genre_in]", value: "Drama")["href"]
  end

  def test_a_list_q_gives_way_to_the_nested_param
    assert_equal "/split-view?q%5Bgenre_in%5D%5B%5D=Drama",
      pill_at("/split-view?q%5B%5D=x", mode: :multi, param: "q[genre_in]", value: "Drama")["href"]
  end

  def test_a_q_that_is_not_a_hash_marks_no_pill_active
    pill = pill_at("/split-view?q=x", param: "q[genre_in]", value: "x")

    assert_equal "false", pill["data-active"]
    assert_nil pill["aria-current"]
  end

  # `?q[genre_in][a]=b` is no value either: it would travel into every pill's href.
  def test_a_hash_where_the_value_goes_is_no_value
    pill = pill_at("/split-view?q%5Bgenre_in%5D%5Ba%5D=b", mode: :multi, param: "q[genre_in]",
                   value: "Drama")

    assert_equal "false", pill["data-active"]
    assert_equal "/split-view?q%5Bgenre_in%5D%5B%5D=Drama", pill["href"]
  end

  # --- what a pill's URL keeps and what it throws away --------------------------------------

  # Filtering starts the listing over, and page 4 of an unfiltered list is nowhere
  # in a filtered one.
  def test_a_pill_url_drops_the_page
    assert_equal "/split-view?status=done",
      pill_at("/split-view?page=4", param: :status, value: "done")["href"]
  end

  def test_a_pill_url_keeps_every_other_param
    href = pill_at("/split-view?selected=7&scope=team&page=2", param: :status, value: "done")["href"]

    assert_equal "/split-view?selected=7&scope=team&status=done", href
  end

  # --- the escapes --------------------------------------------------------------------------

  def test_an_explicit_href_wins_over_the_built_one
    assert_equal "/somewhere/else",
      pill_at("/split-view?status=done", param: :status, value: "done", href: "/somewhere/else")["href"]
  end

  def test_an_explicit_active_wins_over_the_inferred_one
    assert_equal "true", pill_at("/split-view", param: :status, value: "done", active: true)["data-active"]
    assert_equal "false",
      pill_at("/split-view?status=done", param: :status, value: "done", active: false)["data-active"]
  end

  # --- how the state reaches a screen reader ------------------------------------------------

  # `aria-pressed` is out: browsers drop it on role=link, which is why ViewSwitch
  # stopped emitting it. The state is text instead, and it says what the click does.
  def test_the_active_pill_says_so_in_text
    pill_at("/split-view?status=done", param: :status, value: "done")

    assert_selector(".split-view-filter .sr-only",
      text: I18n.t("bali_view.split_view.filter_active"))
  end

  def test_an_inactive_pill_has_no_state_text
    pill_at("/split-view", param: :status, value: "done")
    assert_no_selector(".split-view-filter .sr-only")
  end

  def test_no_pill_ever_emits_aria_pressed
    pill_at("/split-view?status=done", param: :status, value: "done")
    assert_no_selector(".split-view-filter[aria-pressed]")

    pill_at("/split-view?q%5Bstatus_in%5D%5B%5D=done", mode: :multi,
            param: "q[status_in]", value: "done")
    assert_no_selector(".split-view-filter[aria-pressed]")
  end

  # --- label, count and position ------------------------------------------------------------

  def test_the_count_renders_after_the_label
    render_with_filters({}, filters: [ { label: "Aprobaciones", href: "/x", count: 12 } ])
    assert_selector(".split-view-filter .split-view-filter-count", text: "12")
  end

  # Reading order: the state qualifies the whole pill, so it comes after the
  # count — "Aprobaciones 12, activo, quitar filtro", not "…activo… 12".
  def test_the_state_text_reads_after_the_count
    pill_at("/split-view?status=done", param: :status, value: "done", count: 17)

    html = rendered_content
    assert_operator html.index("split-view-filter-count"), :<,
      html.index("sr-only"), "el contador se lee antes que el estado"
  end

  def test_no_count_element_without_a_count
    render_with_filters
    assert_no_selector(".split-view-filter-count")
  end

  # Zero is a count worth showing — "Revisiones 0" is information, and `if count`
  # would have swallowed it.
  def test_a_zero_count_still_renders
    render_with_filters({}, filters: [ { label: "Revisiones", href: "/x", count: 0 } ])
    assert_selector(".split-view-filter-count", text: "0")
  end

  # The position is the whole of what the band buys. Outside the scroll area the
  # pills stay put while the rows move under them; inside it they would scroll
  # away with the first flick.
  def test_the_band_sits_outside_the_scroll_area
    render_with_filters
    assert_no_selector('[data-split-view-list-target="scroller"] [data-testid="list-filters"]')
  end

  def test_the_band_sits_inside_the_list_and_after_the_header
    render_with_filters({ header: "Inbox" })
    assert_selector('.split-view-list [data-testid="list-filters"]')

    html = rendered_content
    assert_operator html.index("Inbox"), :<, html.index("split-view-list-filters"),
      "the band renders after the header"
    assert_operator html.index("split-view-list-filters"), :<, html.index("split-view-scroll"),
      "the band renders before the rows"
  end

  # --- paging ---------------------------------------------------------------------------

  def pagy(page: 1, count: 30, limit: 10)
    request = Pagy::Request.new(
      request: { base_url: "http://example.com", path: "/inbox", params: {}, cookie: nil }
    )
    Pagy::Offset.new(count: count, page: page, limit: limit, request: request)
  end

  def test_pagination_controls_render_for_the_reader_without_javascript
    render_list({ pagy: pagy })
    assert_selector('[data-split-view-list-target="pagination"]')
    assert_selector('[data-split-view-list-target="pagination"] a', minimum: 1)
  end

  def test_the_sentinel_and_the_next_url_come_from_the_pagy
    render_list({ pagy: pagy })
    assert_selector('[data-controller="split-view-list"]')
    assert_selector('[data-split-view-list-next-url-value*="page=2"]')
    assert_selector('[data-split-view-list-target="sentinel"]', visible: :all)
  end

  # Nothing left to fetch: no controller, no sentinel. The classic controls stay,
  # because a reader who deep-linked to the last page still needs to go back.
  def test_the_last_page_mounts_no_infinite_scroll
    render_list({ pagy: pagy(page: 3) })
    assert_no_selector('[data-controller="split-view-list"]')
    assert_no_selector('[data-split-view-list-target="sentinel"]', visible: :all)
    assert_selector('[data-split-view-list-target="pagination"]')
  end

  # A real page past the end has no rows; the way back has to survive the empty state.
  def test_a_page_past_the_end_of_a_one_page_list_keeps_the_way_back
    render_list({ pagy: pagy(page: 5, count: 3) }, items: [])
    assert_selector('[data-split-view-list-target="pagination"] a.join-item[href="/inbox?page=1"]')
    assert_no_text("Showing")
  end

  def test_infinite_scroll_false_leaves_the_controls_alone
    render_list({ pagy: pagy, infinite_scroll: false })
    assert_no_selector('[data-controller="split-view-list"]')
    assert_selector('[data-split-view-list-target="pagination"]')
  end

  def test_an_explicit_next_url_wins_over_the_pagy
    render_list({ pagy: pagy, next_url: "/custom?cursor=abc" })
    assert_selector('[data-split-view-list-next-url-value="/custom?cursor=abc"]')
  end

  def test_next_url_alone_drives_infinite_scroll_without_a_pagy
    render_list({ next_url: "/custom?cursor=abc" })
    assert_selector('[data-controller="split-view-list"]')
    assert_no_selector('[data-split-view-list-target="pagination"]')
  end

  # The controller extracts rows out of the fetched page by this id, so the two
  # have to be the same string on every page of the same listing.
  def test_the_rows_id_the_controller_looks_for_is_the_list_id
    render_list({ next_url: "/x?page=2" })
    assert_selector('#inbox-detail-list[data-split-view-list-rows-id-value="inbox-detail-list"]')
    assert_selector('#inbox-detail-list [data-split-view-list-target="rows"]')
  end

  def test_max_height_reaches_the_scroll_area_as_a_custom_property
    render_list({ max_height: "26rem" })
    assert_selector('[data-split-view-list-target="scroller"][style*="--bali-split-master-max-h: 26rem"]')
  end

  # The sentinel's three strings ship translated and WITHOUT a `default:`. The
  # defaults were what hid the fact that the scope did not exist at all: they
  # rendered, in Spanish, for every host on earth, and nothing failed. Parity
  # between the two locale files is `BaliI18nScopeTest`'s job; that the keys are
  # there in the first place is this one's.
  def test_the_sentinel_strings_are_translated_in_every_locale
    keys = %w[end_of_list load_error retry]

    I18n.available_locales.each do |locale|
      keys.each do |key|
        assert I18n.exists?("bali_view.split_view.#{key}", locale),
          "falta bali_view.split_view.#{key} en #{locale}"
      end
    end
  end

  def test_the_sentinel_renders_no_missing_translation
    render_list({ next_url: "/x?page=2" })
    assert_no_text(/translation missing/i)
  end

  # --- host attributes survive ------------------------------------------------------------

  # Merging and not replacing: the previous version dropped a caller's `data:`,
  # and only while there was a next page — so it came and went with the paging.
  def test_a_host_data_attribute_survives_infinite_scroll
    render_list({ next_url: "/x?page=2", data: { testid: "inbox-list" } })
    assert_selector('.split-view-list[data-testid="inbox-list"]')
    assert_selector('.split-view-list[data-controller="split-view-list"]')
  end

  def test_a_host_data_attribute_survives_without_infinite_scroll
    render_list({ data: { testid: "inbox-list" } })
    assert_selector('.split-view-list[data-testid="inbox-list"]')
    assert_no_selector(".split-view-list[data-controller]")
  end

  # --- grouping -----------------------------------------------------------------------

  def render_groups(list_options = {}, groups: [ { key: "overdue", label: "Overdue", count: 12,
                                                   items: [ { id: 1, title: "First", href: "/inbox?selected=1" } ] } ])
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list(**list_options) do |list|
        groups.each do |attributes|
          items = attributes.fetch(:items)
          list.with_group(**attributes.except(:items)) do |group|
            items.each { |item| group.with_item(**item) }
          end
        end
      end
    end
  end

  # `key` is the contract with infinite scroll: it is how the controller knows
  # that the first group of an appended page continues the last one on screen.
  def test_a_group_carries_its_key_for_the_appended_page_to_match
    render_groups
    assert_selector('.split-view-group[data-split-view-group-key="overdue"]')
  end

  def test_a_group_renders_its_label_and_its_count
    render_groups
    assert_selector(".split-view-group-header", text: "Overdue")
    assert_selector('[data-testid="group-count"]', text: "12")
  end

  # Nothing to show, nothing to announce — a heading with an empty number beside
  # it reads as a count of zero.
  def test_a_group_without_a_count_renders_no_count
    render_groups({}, groups: [ { key: "overdue", label: "Overdue",
                                  items: [ { id: 1, title: "First", href: "/x" } ] } ])
    assert_selector(".split-view-group-header", text: "Overdue")
    assert_no_selector('[data-testid="group-count"]')
  end

  def test_a_group_falls_back_to_its_key_when_no_label_is_given
    render_groups({}, groups: [ { key: "overdue", items: [ { id: 1, title: "First", href: "/x" } ] } ])
    assert_selector(".split-view-group-header", text: "overdue")
  end

  # Named by the heading a sighted reader sees rather than by a second copy of it
  # in an `aria-label`, which a screen reader would announce twice.
  def test_a_group_is_named_by_its_own_heading
    render_groups

    group = page.find(".split-view-group[role='group']")
    assert_equal group.find(".split-view-group-header")[:id], group["aria-labelledby"]
    assert_match(/\Ainbox-detail-group-overdue-[0-9a-f]{6}\z/, group["aria-labelledby"])
    assert_selector(".split-view-group-header", text: "Overdue")
  end

  # `parameterize` is lossy, so the slug alone is not an identity: these two keys
  # both fold to `warner-bros`, and a duplicate id makes `aria-labelledby` resolve
  # to the OTHER group's heading — the second group announced under the first
  # one's name, which is the double-naming the attribute was chosen to avoid.
  def test_two_keys_that_slug_alike_still_get_different_ids
    render_groups({}, groups: [
      { key: "Warner Bros", items: [ { id: 1, title: "A", href: "/a" } ] },
      { key: "Warner Bros.", items: [ { id: 2, title: "B", href: "/b" } ] }
    ])

    ids = page.all(".split-view-group-header").map { |header| header[:id] }
    assert_equal 2, ids.size
    assert_equal ids.size, ids.uniq.size, "two group keys collapsed to one id: #{ids.inspect}"
  end

  # A key with no ASCII word characters slugs to the empty string, so every such
  # group would share one id and none would be named correctly.
  def test_a_key_with_no_sluggable_characters_still_gets_a_unique_id
    render_groups({}, groups: [
      { key: "日本語", items: [ { id: 1, title: "A", href: "/a" } ] },
      { key: "中文", items: [ { id: 2, title: "B", href: "/b" } ] }
    ])

    ids = page.all(".split-view-group-header").map { |header| header[:id] }
    assert_equal ids.size, ids.uniq.size, "unsluggable keys collapsed to one id: #{ids.inspect}"
    ids.each { |id| assert_match(/\Ainbox-detail-group-[0-9a-f]{6}\z/, id) }
  end

  # Whatever the id turns out to be, the two places that have to agree do.
  def test_every_group_is_labelled_by_its_own_header
    render_groups({}, groups: [
      { key: "Done", items: [ { id: 1, title: "A", href: "/a" } ] },
      { key: "done", items: [ { id: 2, title: "B", href: "/b" } ] },
      { key: "C++", items: [ { id: 3, title: "C", href: "/c" } ] }
    ])

    groups = page.all(".split-view-group[role='group']")
    assert_equal 3, groups.size
    groups.each do |group|
      assert_equal group.find(".split-view-group-header")[:id], group["aria-labelledby"]
    end
  end

  # A row inside a group is wired exactly like a row outside one: the list
  # injects the frame and the selection into the group, and the group into its
  # items.
  def test_a_row_inside_a_group_gets_the_same_wiring_as_a_loose_one
    render_groups
    assert_selector('.split-view-group .split-view-item[data-turbo-frame="inbox-detail"]')
    assert_selector('.split-view-group .split-view-item[data-split-view-target="row"]')
    assert_selector('.split-view-group .split-view-item[data-action="click->split-view#select"]')
    assert_selector(".split-view-group a#inbox-detail-item-1")
  end

  def test_selection_inside_a_group_is_decided_by_the_list_like_any_other
    render_groups(
      { selected: 2 },
      groups: [ { key: "overdue", label: "Overdue", items: [
        { id: 1, title: "First", href: "/x?selected=1" },
        { id: 2, title: "Second", href: "/x?selected=2" }
      ] } ]
    )

    assert_selector('.split-view-item[aria-current="true"]', count: 1)
    assert_selector('a#inbox-detail-item-2[aria-current="true"]')
  end

  # The rows go in a container of their own so the controller can merge an
  # appended page by moving them, leaving the heading above where it is.
  def test_group_rows_live_in_a_container_the_controller_can_merge_into
    render_groups
    assert_selector(".split-view-group > .split-view-group-rows > .split-view-item")
  end

  def test_groups_render_inside_the_same_container_the_controller_appends_to
    render_groups
    assert_selector('[data-split-view-list-target="rows"] > .split-view-group')
  end

  # Loose rows would render above the first heading, belonging to no group, and
  # the reader could not tell why. Always a caller mistake, and a silent one.
  def test_mixing_loose_rows_and_groups_is_refused
    error = assert_raises(ArgumentError) do
      render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
        split.with_list do |list|
          list.with_item(id: 1, title: "Loose", href: "/x")
          list.with_group(key: "overdue") { |group| group.with_item(id: 2, title: "Grouped", href: "/y") }
        end
      end
    end

    assert_match(/with_item.*or.*with_group/m, error.message)
  end

  # Without it an appended page has nothing to match on and repeats the heading.
  def test_a_group_without_a_key_is_refused
    error = assert_raises(ArgumentError) do
      render_groups({}, groups: [ { key: nil, label: "Overdue",
                                    items: [ { id: 1, title: "First", href: "/x" } ] } ])
    end

    assert_match(/key:/, error.message)
  end

  # The empty state asks "is the rows area empty", which has to account for both
  # slots — a grouped listing has no `items` at all.
  def test_a_grouped_listing_does_not_show_the_empty_state
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list do |list|
        list.with_empty_state { "NOTHING HERE" }
        list.with_group(key: "overdue") { |group| group.with_item(id: 1, title: "First", href: "/x") }
      end
    end

    assert_no_text("NOTHING HERE")
    assert_selector(".split-view-group .split-view-item")
  end

  def test_the_empty_state_still_shows_when_there_are_neither_rows_nor_groups
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_list { |list| list.with_empty_state { "NOTHING HERE" } }
    end

    assert_text("NOTHING HERE")
  end

  # --- the escape hatch is untouched ------------------------------------------------------

  def test_the_free_master_slot_still_renders
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_master { "HAND ROLLED" }
    end

    assert_selector('.split-view-master[data-controller="split-view"]', text: "HAND ROLLED")
    assert_no_selector(".split-view-list")
  end

  def test_the_list_wins_when_both_slots_are_given
    render_inline(Bali::SplitView::Component.new(frame_id: "inbox-detail")) do |split|
      split.with_master { "HAND ROLLED" }
      split.with_list { |list| list.with_item(id: 1, title: "Structured", href: "/x") }
    end

    assert_selector(".split-view-list", text: "Structured")
    assert_no_text("HAND ROLLED")
  end

  def test_the_list_sits_inside_the_split_view_controller_element
    render_list
    assert_selector('.split-view-master[data-controller="split-view"] .split-view-list')
  end
end
