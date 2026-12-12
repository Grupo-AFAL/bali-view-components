# frozen_string_literal: true

require "test_helper"

class BaliTabsComponentTest < ComponentTestCase
  def test_basic_rendering_renders_tabs_with_content
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", active: true) { "<p>Tab 1 content</p>".html_safe }
      c.with_tab(title: "Tab 2") { "<p>Tab 2 content</p>".html_safe }
    end
    assert_selector(".tabs-component")
    assert_selector("a.tab.tab-active", text: "Tab 1")
    assert_selector("a.tab", text: "Tab 2")
    assert_selector("p", text: "Tab 1 content")
    assert_selector(".hidden p", text: "Tab 2 content")
  end

  def test_panels_hand_the_controller_every_text_it_writes
    I18n.with_locale(:es) do
      render_inline(Bali::Tabs::Component.new) { |c| c.with_tab(title: "Tab 1", src: "/tab1", active: true) }
    end
    assert_selector("[data-tabs-translations-value]")
    translations = JSON.parse(page.find('[data-controller="tabs"]')["data-tabs-translations-value"])
    reads = translation_keys_read_by("app/components/bali/tabs/index.js", "this.translationsValue")

    assert_includes reads, "load_failed"
    assert_empty reads.reject { |key| translations[key].present? }
    assert_equal "No se pudo cargar el contenido", translations["load_failed"]
  end

  def test_rendering_leaves_the_callers_data_hash_alone
    data = { turbo_frame: "panel" }
    2.times do
      render_inline(Bali::Tabs::Component.new(data: data)) { |c| c.with_tab(title: "Tab 1", active: true) { "Content" } }
    end

    assert_equal({ turbo_frame: "panel" }, data)
    assert_equal "tabs", page.find(".tabs-component")["data-controller"]
  end

  def test_basic_rendering_renders_tabs_with_tablist_role_for_accessibility
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", active: true) { "Content" }
    end
    assert_selector('[role="tablist"]')
    assert_selector('a[role="tab"]')
  end

  def test_basic_rendering_renders_correct_aria_attributes
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", active: true) { "Content 1" }
      c.with_tab(title: "Tab 2") { "Content 2" }
    end
    # Active tab
    assert_selector('a[role="tab"][aria-selected="true"][tabindex="0"]')
    # Inactive tab
    assert_selector('a[role="tab"][aria-selected="false"][tabindex="-1"]')
    # Tab panels
    assert_selector('[role="tabpanel"][aria-labelledby="tab-0"]')
    assert_selector('[role="tabpanel"][aria-labelledby="tab-1"]')
  end

  # Two tab sets on one page — a host's and the topbar inbox's popover — would otherwise share
  # `tab-0` and `tabpanel-0`, and one set's aria-controls would name the other's panel.
  def test_id_prefix_keeps_two_tab_sets_on_one_page_apart
    render_inline(Bali::Tabs::Component.new(id_prefix: "inbox")) do |c|
      c.with_tab(title: "Tab 1", active: true) { "Content 1" }
      c.with_tab(title: "Tab 2") { "Content 2" }
    end

    assert_selector('[role="tab"]#inbox-tab-1[aria-controls="inbox-tabpanel-1"]')
    assert_selector('[role="tabpanel"]#inbox-tabpanel-1[aria-labelledby="inbox-tab-1"]')
    assert_no_selector("#tab-0, #tabpanel-0")
  end

  def test_basic_rendering_sets_up_stimulus_controller
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector('[data-controller="tabs"]')
  end

  def test_styles_renders_border_style_by_default
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-border")
  end

  def test_styles_renders_default_style_with_no_extra_classes
    render_inline(Bali::Tabs::Component.new(style: :default)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs")
    assert_no_selector(".tabs-border")
    assert_no_selector(".tabs-box")
    assert_no_selector(".tabs-lift")
  end

  def test_styles_renders_box_style
    render_inline(Bali::Tabs::Component.new(style: :box)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-box")
  end

  def test_styles_renders_lift_style
    render_inline(Bali::Tabs::Component.new(style: :lift)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-lift")
  end

  def test_styles_handles_invalid_style_gracefully
    render_inline(Bali::Tabs::Component.new(style: :invalid)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs")
  end

  def test_sizes_renders_xs_size
    render_inline(Bali::Tabs::Component.new(size: :xs)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-xs")
  end

  def test_sizes_renders_small_size
    render_inline(Bali::Tabs::Component.new(size: :sm)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-sm")
  end

  def test_sizes_renders_medium_size_with_no_extra_classes
    render_inline(Bali::Tabs::Component.new(size: :md)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs")
    assert_no_selector(".tabs-md")
  end

  def test_sizes_renders_large_size
    render_inline(Bali::Tabs::Component.new(size: :lg)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-lg")
  end

  def test_sizes_renders_xl_size
    render_inline(Bali::Tabs::Component.new(size: :xl)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs.tabs-xl")
  end

  def test_sizes_handles_invalid_size_gracefully
    render_inline(Bali::Tabs::Component.new(size: :invalid)) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs")
  end

  def test_with_icons_renders_tabs_with_icon
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true, icon: "alert") { "<p>Tab content</p>".html_safe }
    end
    assert_selector("span.icon-component svg")
  end

  def test_with_icons_renders_tab_with_icon_but_no_title
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(icon: "settings", active: true) { "Content" }
    end
    assert_selector("a.tab span.icon-component")
    assert_selector("a.tab span", text: "")
  end

  def test_with_href_full_page_navigation_renders_tabs_with_href_for_full_page_navigation
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/")
    end
    assert_selector('a.tab[href="/"]')
  end

  def test_with_href_full_page_navigation_does_not_include_stimulus_data_attributes_when_href_is_present
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/page")
    end
    assert_selector('a.tab[href="/page"]')
    assert_no_selector("a.tab[data-action]")
  end

  def test_with_src_on_demand_loading_renders_tabs_with_src_for_lazy_loading
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", src: "/content", active: true)
    end
    assert_selector('a.tab[data-tabs-src-param="/content"]')
  end

  def test_with_src_on_demand_loading_renders_tabs_with_reload_option
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", src: "/content", reload: true, active: true)
    end
    assert_selector('a.tab[data-tabs-reload-param="true"]')
  end

  def test_with_src_on_demand_loading_defaults_reload_to_false
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", src: "/content", active: true)
    end
    assert_selector('a.tab[data-tabs-reload-param="false"]')
  end

  def test_options_passthrough_passes_custom_class_to_container
    render_inline(Bali::Tabs::Component.new(class: "custom-tabs")) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector(".tabs-component.custom-tabs")
  end

  def test_options_passthrough_passes_data_attributes_to_container
    render_inline(Bali::Tabs::Component.new(data: { testid: "my-tabs" })) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end
    assert_selector('[data-testid="my-tabs"]')
  end

  def test_options_passthrough_passes_custom_options_to_tab_content
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true, class: "custom-panel") { "Content" }
    end
    assert_selector('[role="tabpanel"].custom-panel')
  end

  # A set of links that leave the page is navigation, not a tab widget. The tab
  # roles used to survive into that markup, promising an `aria-controls` target
  # that does not exist.
  def test_navigation_mode_renders_a_nav_when_every_tab_has_an_href
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", href: "/one")
      c.with_tab(title: "Tab 2", href: "/two")
    end

    assert_selector("nav.tabs")
    assert_no_selector('[role="tablist"]')
    assert_no_selector('[role="tab"]')
    assert_no_selector('[role="tabpanel"]')
  end

  def test_navigation_mode_marks_the_current_page
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", href: "/one", active: true)
      c.with_tab(title: "Tab 2", href: "/two")
    end

    assert_selector('nav a[href="/one"][aria-current="page"]')
    assert_no_selector('nav a[href="/two"][aria-current]')
    assert_no_selector("nav a[aria-selected]")
  end

  def test_navigation_mode_names_the_nav
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one")
    end

    assert_selector('nav[aria-label="Section navigation"]')
  end

  def test_navigation_mode_accepts_a_custom_nav_label
    render_inline(Bali::Tabs::Component.new(label: "Project sections")) do |c|
      c.with_tab(title: "Tab", href: "/one")
    end

    assert_selector('nav[aria-label="Project sections"]')
  end

  def test_navigation_mode_translates_the_default_nav_label
    I18n.with_locale(:es) do
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Tab", href: "/one")
      end

      assert_selector('nav[aria-label="Navegación de secciones"]')
    end
  end

  # Navigation has no panels to swap, so the Stimulus controller has no work.
  def test_navigation_mode_drops_the_tabs_controller
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one")
    end

    assert_no_selector('[data-controller="tabs"]')
  end

  # Half links leaving the page and half tabs owning a panel, all inside one
  # `role="tablist"`: ARIA describes no such widget, and this used to render in
  # silence.
  def test_mixing_href_and_panels_raises
    error = assert_raises(ArgumentError) do
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Link", href: "/one")
        c.with_tab(title: "Panel", active: true) { "Content" }
      end
    end

    assert_includes(error.message, "Bali::Tabs::Component")
    assert_includes(error.message, "href:")
    assert_includes(error.message, "src:")
  end

  def test_an_empty_component_still_renders_a_tablist
    render_inline(Bali::Tabs::Component.new)

    assert_selector('[role="tablist"]')
    assert_no_selector("nav")
  end

  def test_count_renders_a_badge_after_the_title
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Inbox", active: true, count: 12) { "Content" }
    end

    assert_selector("a.tab span.badge", text: "12")
    # The count is information, not decoration: it stays in the accessible name.
    assert_selector("a.tab", text: /Inbox\s+12/)
  end

  def test_count_of_zero_still_renders
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Done", active: true, count: 0) { "Content" }
    end

    assert_selector("a.tab span.badge", text: "0")
  end

  def test_count_accepts_a_string
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Inbox", active: true, count: "99+") { "Content" }
    end

    assert_selector("a.tab span.badge", text: "99+")
  end

  def test_without_count_there_is_no_badge
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end

    assert_no_selector("a.tab .badge")
  end

  def test_count_renders_in_navigation_mode
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Mine", href: "/mine", count: 3)
      c.with_tab(title: "Team", href: "/team", count: 12)
    end

    assert_selector('nav a[href="/mine"] span.badge', text: "3")
    assert_selector('nav a[href="/team"] span.badge', text: "12")
  end

  # A count is sometimes an alarm, not just an amount: "3 blocking questions"
  # should not look like "3 items". `count_color:` takes the same semantic
  # table every other `color:` does (#1064).
  def test_count_color_paints_the_badge
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Discovery", active: true, count: 3, count_color: :warning) { "Content" }
    end

    assert_selector("a.tab span.badge.badge-warning", text: "3")
  end

  def test_count_color_paints_the_badge_in_navigation_mode
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Mine", href: "/mine", count: 3, count_color: :error)
    end

    assert_selector('nav a[href="/mine"] span.badge.badge-error', text: "3")
  end

  def test_without_count_color_the_badge_stays_neutral
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Inbox", active: true, count: 12) { "Content" }
    end

    badge = page.find("a.tab span.badge")
    assert_equal("badge badge-sm ml-1", badge[:class])
  end

  def test_count_color_rejects_an_unknown_name
    error = assert_raises(ArgumentError) do
      Bali::Tabs::Tab::Component.new(title: "Inbox", count: 3, count_color: :danger)
    end
    assert_match(/count_color/, error.message)
  end

  # `Bali::Color.name!` validates against NAMES while the badge class is a bare
  # COUNT_COLORS lookup, and `class_names` drops a nil silently — so a name
  # added to NAMES without a matching entry here would validate and then render
  # neutral. Same guard Timeline keeps on its COLORS maps.
  def test_count_color_covers_every_bali_color_name
    assert(Bali::Tabs::Tab::Component::COUNT_COLORS.frozen?)
    assert_equal(Bali::Color::NAMES, Bali::Tabs::Tab::Component::COUNT_COLORS.keys)

    Bali::Color::NAMES.each do |name|
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Tab", active: true, count: 1, count_color: name) { "Content" }
      end
      assert_selector("a.tab span.badge.badge-#{name}", text: "1")
    end
  end

  # In navigation mode there is no panel div for the tab options to land on,
  # so they used to vanish. They belong to the `<a>`.
  def test_navigation_mode_passes_tab_options_to_the_link
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one", class: "custom-tab", data: { bali_test: "tab-link" })
    end

    assert_selector('nav a.tab.custom-tab[href="/one"][data-bali-test="tab-link"]')
  end

  def test_navigation_mode_link_does_not_inherit_the_hidden_panel_class
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", href: "/one")
      c.with_tab(title: "Tab 2", href: "/two")
    end

    assert_no_selector("nav a.hidden", visible: :all)
  end

  def test_navigation_mode_emits_turbo_action_advance_by_default
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one")
    end

    assert_selector('nav a[href="/one"][data-turbo-action="advance"]')
  end

  def test_navigation_mode_turbo_action_false_omits_the_attribute
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one", turbo_action: false)
    end

    assert_selector('nav a[href="/one"]')
    assert_no_selector("nav a[data-turbo-action]")
  end

  def test_navigation_mode_passes_a_custom_turbo_action_through
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", href: "/one", turbo_action: :replace)
    end

    assert_selector('nav a[href="/one"][data-turbo-action="replace"]')
  end

  def test_panel_mode_does_not_emit_turbo_action
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab", active: true) { "Content" }
    end

    assert_no_selector("a.tab[data-turbo-action]")
  end

  # daisyUI's `.tabs` wraps, so on a phone the tabs that do not fit stack one per row and read
  # as a list of links (#1674). `wrap: false` keeps one row that scrolls sideways.
  def test_wrap_false_keeps_navigation_tabs_in_one_row_that_scrolls
    render_inline(Bali::Tabs::Component.new(wrap: false)) do |c|
      c.with_tab(title: "Tab 1", href: "/one")
      c.with_tab(title: "Tab 2", href: "/two", active: true)
    end

    assert_selector('nav.tabs.flex-nowrap.overflow-x-auto[data-tabs-target="strip"]')
    assert_includes page.find("nav.tabs")[:class].split, "[&>.tab]:shrink-0"
  end

  # The controller is what opens the row on the active tab; navigation without `wrap: false`
  # still renders none (test_navigation_mode_drops_the_tabs_controller).
  def test_wrap_false_brings_the_controller_to_navigation_without_dropping_the_hosts
    render_inline(Bali::Tabs::Component.new(wrap: false, data: { controller: "active-tab" })) do |c|
      c.with_tab(title: "Tab", href: "/one")
    end

    assert_equal "tabs active-tab", page.find(".tabs-component")["data-controller"]
  end

  def test_wrap_false_applies_to_panel_tabs_too
    render_inline(Bali::Tabs::Component.new(wrap: false)) do |c|
      c.with_tab(title: "Tab 1", active: true) { "One" }
    end

    assert_selector('[role="tablist"].tabs.flex-nowrap.overflow-x-auto[data-tabs-target="strip"]')
  end

  def test_tabs_wrap_by_default
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Tab 1", active: true) { "One" }
    end
    assert_selector('[role="tablist"]')
    assert_no_selector(".flex-nowrap, [data-tabs-target='strip']")

    render_inline(Bali::Tabs::Component.new) { |c| c.with_tab(title: "Tab", href: "/one") }
    assert_selector("nav.tabs")
    assert_no_selector(".flex-nowrap, [data-tabs-target='strip']")
  end

  # `disabled:` used to fall into the options and land as a `disabled` attribute on the `<a>`,
  # which means nothing on a link: Enter still followed its `href` (#1726).
  def test_a_disabled_navigation_tab_is_a_disabled_link_that_goes_nowhere
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Summary", href: "/summary")
      c.with_tab(title: "Approval", href: "/approval", active: true, disabled: true)
    end

    assert_selector('nav a.tab.tab-disabled[role="link"][aria-disabled="true"][tabindex="0"]', text: "Approval")
    assert_no_selector('a[href="/approval"], a[disabled], a[aria-disabled][aria-current], a[aria-disabled][data-turbo-action]')
    assert_no_selector("a.tab-active[aria-disabled]")
  end

  # A disabled tab counts as stating its own state, so the URL cannot make it active;
  # the enabled tabs around it still find theirs in the URL.
  def test_a_disabled_tab_leaves_the_url_to_mark_the_current_page
    with_request_url("/workspace") { render_inline(initiative_tabs) }
    assert_no_selector("[aria-current], .tab-active")

    with_request_url("/showcase") { render_inline(initiative_tabs) }
    assert_selector('a.tab-active[href="/showcase"][aria-current="page"]', count: 1)
  end

  # The URL check compared the path only, so tabs that differ in `?tab=` were all current.
  def test_tabs_that_differ_in_their_query_mark_only_the_matching_one
    with_request_url("/showcase?tab=team") { render_inline(query_tabs) }

    assert_equal [ "Team" ], current_tabs
    assert_selector('a.tab-active[aria-current="page"]', count: 1)
  end

  def test_a_parameter_no_tab_names_does_not_count
    with_request_url("/showcase?page=2&tab=team") { render_inline(query_tabs) }

    assert_equal [ "Team" ], current_tabs
  end

  def test_at_the_bare_path_no_query_tab_is_current
    with_request_url("/showcase") { render_inline(query_tabs) }

    assert_no_selector("a[aria-current], a.tab-active")
  end

  # The tab without a query is the default one: current until a sibling's parameter is in the URL.
  def test_a_tab_without_a_query_gives_way_to_a_sibling_that_names_one
    tabs = lambda do
      Bali::Tabs::Component.new.tap do |c|
        c.with_tab(title: "Summary", href: "/showcase")
        c.with_tab(title: "Team", href: "/showcase?tab=team")
      end
    end

    with_request_url("/showcase?tab=team") { render_inline(tabs.call) }
    assert_equal [ "Team" ], current_tabs

    with_request_url("/showcase?page=2") { render_inline(tabs.call) }
    assert_equal [ "Summary" ], current_tabs
  end

  # costa-norte's queue tabs: different paths carrying the listing's filters, the URL with more
  # filters than the tabs carry, a page, and brackets escaped on one side only.
  def test_tabs_carrying_filters_match_the_listing_they_point_to
    with_request_url("/showcase?q%5Bkind_eq%5D=sync&q%5Bowner_role_eq%5D=ops&page=2") do
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Failures", href: "/showcase?q[owner_role_eq]=ops")
        c.with_tab(title: "Findings", href: "/workspace?q[owner_role_eq]=ops")
      end
    end

    assert_equal [ "Failures" ], current_tabs
  end

  # A filter only "Mine" carries, on a link to another listing, is not one the
  # requests listing has to match.
  def test_a_parameter_named_only_by_a_link_to_another_path_does_not_count
    with_request_url("/showcase?q%5Bowner_id_eq%5D=7") do
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Requests", href: "/showcase")
        c.with_tab(title: "Mine", href: "/workspace?q[owner_id_eq]=5")
      end
    end

    assert_equal [ "Requests" ], current_tabs
  end

  def test_the_reason_describes_the_tab_and_feeds_its_tooltip
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Summary", href: "/summary")
      c.with_tab(title: "Approval", href: "/approval", disabled: true, disabled_reason: "Opens once approved",
                 data: { controller: "host-thing" })
    end

    tab = page.find('a[aria-disabled="true"]')
    assert_equal "tooltip host-thing", tab["data-controller"]
    assert_equal "trigger", tab["data-tooltip-target"]
    refute_nil tab["aria-describedby"], "the reason does not describe the tab"
    assert_selector("##{tab['aria-describedby']}[hidden]", text: "Opens once approved", visible: :all)
    assert_match %r{<template data-tooltip-target="content">[^<]*<span[^>]*>Opens once approved</span>}, rendered_content
  end

  # The balloon repeats the hidden description; tippy adds it to `aria-describedby` while open,
  # so unhidden it read the reason twice (Chromium's description, measured).
  def test_the_tooltip_copy_of_the_reason_is_hidden_from_assistive_tech
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Approval", href: "/approval", disabled: true, disabled_reason: "Opens once approved")
    end

    assert_match %r{<template data-tooltip-target="content"><span aria-hidden="true">Opens once approved</span></template>},
                 rendered_content
  end

  def test_a_disabled_tab_without_a_reason_has_no_tooltip
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Approval", href: "/approval", disabled: true)
    end

    assert_no_selector("[data-controller], [aria-describedby], template", visible: :all)
  end

  def test_a_reason_without_disabled_is_ignored
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Approval", href: "/approval", disabled_reason: "Opens once approved")
    end

    assert_selector('a[href="/approval"]:not([aria-disabled])')
    assert_no_text("Opens once approved")
  end

  # A disabled tab renders no link, so leaving out its `href:` must not turn the set into
  # panel tabs or raise the mixed-triggers error.
  def test_a_disabled_tab_needs_no_href_in_a_navigation_set
    raised = begin
      render_inline(Bali::Tabs::Component.new) do |c|
        c.with_tab(title: "Summary", href: "/summary")
        c.with_tab(title: "Approval", disabled: true)
      end
      nil
    rescue ArgumentError => e
      e.message
    end

    assert_nil raised, "a disabled tab without `href:` made the set a mix of links and panels"

    assert_selector('nav a[aria-disabled="true"]', text: "Approval")
    assert_no_selector('[role="tablist"]')
  end

  def test_a_disabled_panel_tab_is_announced_and_never_opens
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Open", active: true) { "Open items" }
      c.with_tab(title: "Archived", active: true, disabled: true) { "Archived items" }
    end

    assert_selector('[role="tab"]#tab-1[aria-disabled="true"][aria-selected="false"][tabindex="-1"]')
    assert_no_selector("#tab-1[data-action], #tab-1[aria-controls], #tab-1.tab-active")
  end

  # Its block is never rendered: no panel to hide, and nothing in it runs.
  def test_a_disabled_panel_tab_renders_no_panel
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Open", active: true) { "Open items" }
      c.with_tab(title: "Archived", disabled: true) { "Archived items" }
    end

    assert_selector('[role="tabpanel"]', count: 1, visible: :all)
    assert_no_selector("#tabpanel-1", visible: :all)
    refute_includes rendered_content, "Archived items"
  end

  # With no tab selected every tab is `tabindex="-1"` and the keyboard cannot enter the list.
  def test_active_on_a_disabled_panel_tab_opens_the_first_enabled_one
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Archived", active: true, disabled: true) { "Archived items" }
      c.with_tab(title: "Open") { "Open items" }
      c.with_tab(title: "Closed") { "Closed items" }
    end

    assert_selector('[role="tab"][aria-selected="true"][tabindex="0"]', count: 1)
    assert_selector('#tab-1[aria-selected="true"][tabindex="0"].tab-active', text: "Open")
    assert_selector('#tabpanel-1[role="tabpanel"]:not(.hidden)', text: "Open items")
  end

  # With no `active:` every tab was `tabindex="-1"` and every panel hidden: no tab stop.
  def test_a_panel_set_without_active_opens_its_first_tab
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Open") { "Open items" }
      c.with_tab(title: "Closed") { "Closed items" }
    end

    assert_selector('[role="tab"][aria-selected="true"][tabindex="0"]', count: 1)
    assert_selector('#tab-0[aria-selected="true"][tabindex="0"].tab-active', text: "Open")
    assert_selector('[role="tabpanel"]:not(.hidden)', count: 1)
    assert_selector("#tabpanel-0:not(.hidden)", text: "Open items")
  end

  def test_a_panel_set_without_active_skips_a_disabled_first_tab
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Archived", disabled: true) { "Archived items" }
      c.with_tab(title: "Open") { "Open items" }
    end

    assert_selector('[role="tab"][aria-selected="true"][tabindex="0"]', count: 1)
    assert_selector('#tab-1[aria-selected="true"]', text: "Open")
    assert_selector('#tabpanel-1[role="tabpanel"]:not(.hidden)', text: "Open items")
  end

  # The tab the caller chose is the one that opens, wherever it sits.
  def test_an_active_tab_further_along_is_the_only_one_open
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Open") { "Open items" }
      c.with_tab(title: "Closed", active: true) { "Closed items" }
    end

    assert_selector('[role="tab"][aria-selected="true"]', count: 1)
    assert_selector('#tab-1[aria-selected="true"]', text: "Closed")
  end

  # In a set of links that would mark another page as the current one.
  def test_active_on_a_disabled_link_marks_no_other_page_current
    render_inline(Bali::Tabs::Component.new) do |c|
      c.with_tab(title: "Approval", href: "/approval", active: true, disabled: true)
      c.with_tab(title: "Summary", href: "/summary", active: false)
    end

    assert_no_selector("[aria-current], .tab-active")
  end

  private

  def current_tabs
    page.all('a[aria-current="page"]').map { |tab| tab.text.squish }
  end

  def query_tabs
    Bali::Tabs::Component.new.tap do |tabs|
      tabs.with_tab(title: "Summary", href: "/showcase?tab=summary")
      tabs.with_tab(title: "Team", href: "/showcase?tab=team")
    end
  end

  def initiative_tabs
    Bali::Tabs::Component.new.tap do |tabs|
      tabs.with_tab(title: "Summary", href: "/landing")
      tabs.with_tab(title: "Discovery", href: "/showcase")
      tabs.with_tab(title: "Approval", href: "/workspace", disabled: true)
    end
  end
end
