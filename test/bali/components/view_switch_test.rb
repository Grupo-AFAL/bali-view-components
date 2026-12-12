# frozen_string_literal: true

require "test_helper"

class BaliViewSwitchComponentTest < ComponentTestCase
  def render_switch(**component_options)
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views", **component_options)) do |switch|
      switch.with_view(name: "List", icon: "list", href: "/projects/list", active: true)
      switch.with_view(name: "Board", icon: "grid-2x2", href: "/projects/board")
    end
  end

  def test_renders_a_join_group_with_role_and_aria_label
    render_switch
    assert_selector("div.view-switch-component.join[role='group'][aria-label='Views']")
  end

  def test_renders_one_link_per_view
    render_switch
    assert_selector("a.btn.join-item", count: 2)
    assert_selector("a[href='/projects/list']", text: "List")
    assert_selector("a[href='/projects/board']", text: "Board")
  end

  def test_active_view_gets_primary_classes_and_aria_current_page
    render_switch
    assert_selector("a.btn-active.btn-primary[href='/projects/list'][aria-current='page']")
  end

  def test_inactive_view_gets_outline_classes_and_no_aria_current
    render_switch
    assert_selector("a.btn-outline[href='/projects/board']:not([aria-current])")
    assert_no_selector("a.btn-active[href='/projects/board']")
  end

  def test_renders_an_icon_per_view
    render_switch
    assert_selector("a[href='/projects/list'] span.icon-component svg")
  end

  def test_labeled_views_add_gap_between_icon_and_text
    render_switch
    assert_selector("a[href='/projects/list'][class*='gap-1.5']")
    assert_no_selector("a.btn-square")
  end

  def test_default_size_is_sm
    render_switch
    assert_selector("a.btn.btn-sm", count: 2)
  end

  def test_size_md_adds_no_size_class
    render_switch(size: :md)
    assert_selector("a.btn", count: 2)
    assert_no_selector("a.btn-sm")
  end

  def test_size_xs_is_applied
    render_switch(size: :xs)
    assert_selector("a.btn.btn-xs", count: 2)
  end

  def test_active_is_autodetected_from_the_request_path
    with_request_url "/admin/studios" do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
        switch.with_view(name: "List", icon: "list", href: "/admin/movies")
        switch.with_view(name: "Board", icon: "grid-2x2", href: "/admin/studios")
      end
    end
    assert_selector("a.btn-active.btn-primary[href='/admin/studios'][aria-current='page']")
    assert_selector("a.btn-outline[href='/admin/movies']:not([aria-current])")
  end

  def test_autodetection_ignores_the_query_string
    with_request_url "/admin/studios?page=2" do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
        switch.with_view(name: "Board", icon: "grid-2x2", href: "/admin/studios")
      end
    end
    assert_selector("a.btn-active.btn-primary[aria-current='page']")
  end

  def test_explicit_active_false_overrides_autodetection
    with_request_url "/admin/studios" do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
        switch.with_view(name: "Board", icon: "grid-2x2", href: "/admin/studios", active: false)
      end
    end
    assert_selector("a.btn-outline:not([aria-current])")
    assert_no_selector("a.btn-active")
  end

  # The selector of the guide: on the path alone both windows were the current one.
  def test_views_that_differ_in_their_query_mark_only_the_matching_one
    render_months_window("/admin/studios?months=24")

    assert_equal [ "24 months" ], current_views
  end

  def test_the_view_without_a_query_is_the_current_one_at_the_bare_path
    render_months_window("/admin/studios")

    assert_equal [ "12 months" ], current_views
  end

  def test_a_parameter_no_view_names_does_not_count
    render_months_window("/admin/studios?months=24&page=2")

    assert_equal [ "24 months" ], current_views
  end

  def test_autodetection_reads_a_request_for_the_html_format
    with_request_url "/admin/studios.html" do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
        switch.with_view(name: "Board", href: "/admin/studios")
      end
    end

    assert_selector("a.btn-active[aria-current='page']", text: "Board")
  end

  def test_icon_only_renders_square_buttons_without_text
    render_switch(icon_only: true)
    assert_selector("a.btn-square", count: 2)
    assert_no_text("List")
    assert_no_text("Board")
  end

  def test_icon_only_uses_the_name_as_native_tooltip_and_accessible_label
    render_switch(icon_only: true)
    assert_selector("a[href='/projects/list'][title='List'][aria-label='List']")
    assert_selector("a[href='/projects/board'][title='Board'][aria-label='Board']")
  end

  def test_responsive_icon_only_keeps_the_label_in_the_dom_and_collapses_it_below_sm
    render_switch(icon_only: :responsive)
    assert_selector("a[href='/projects/list'] span.max-sm\\:hidden", text: "List")
    assert_selector("a.max-sm\\:btn-square", count: 2)
    assert_no_selector("a.btn-square")
  end

  def test_responsive_icon_only_names_the_button_at_every_size
    # The text is hidden by CSS, so the accessible name has to travel ALWAYS: without this, mobile is
    # left with icon-only buttons and no name.
    render_switch(icon_only: :responsive)
    assert_selector("a[href='/projects/list'][title='List'][aria-label='List']")
    assert_selector("a[href='/projects/board'][title='Board'][aria-label='Board']")
  end

  def test_icon_is_optional
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Months")) do |switch|
      switch.with_view(name: "12 months", href: "/plan?months=12", active: true)
      switch.with_view(name: "24 months", href: "/plan?months=24")
    end
    assert_selector("a.btn.join-item", count: 2)
    assert_no_selector("span.icon-component")
    assert_selector("a[href='/plan?months=12']", text: "12 months")
  end

  def test_selector_mode_marks_the_active_view_with_aria_current_true
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Months", mode: :selector)) do |switch|
      switch.with_view(name: "12 months", href: "/plan?months=12", active: true)
      switch.with_view(name: "24 months", href: "/plan?months=24")
    end
    assert_selector("a.btn-active.btn-primary[href='/plan?months=12'][aria-current='true']")
    assert_selector("a.btn-outline[href='/plan?months=24']:not([aria-current])")
  end

  def test_selector_mode_never_emits_aria_pressed
    # aria-pressed on a link is the antipattern v3 withdrew: the browser discards it on role=link.
    # Selector mode expresses the active one with aria-current.
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Months", mode: :selector)) do |switch|
      switch.with_view(name: "12 months", href: "/plan?months=12", active: true)
      switch.with_view(name: "24 months", href: "/plan?months=24")
    end
    assert_no_selector("[aria-pressed]")
  end

  def test_navigation_mode_is_the_default_and_keeps_aria_current_page
    render_switch(mode: :navigation)
    assert_selector("a[href='/projects/list'][aria-current='page']")
  end

  def test_view_options_passthrough_supports_turbo_action
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
      switch.with_view(name: "List", icon: "list", href: "/projects/list",
                       active: true, data: { turbo_action: "replace" })
    end
    assert_selector("a[data-turbo-action='replace']")
  end

  def test_view_class_passthrough_is_appended_to_button_classes
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Views")) do |switch|
      switch.with_view(name: "List", icon: "list", href: "/projects/list",
                       active: true, class: "custom-view")
    end
    assert_selector("a.btn.join-item.custom-view")
  end

  def test_container_options_passthrough
    render_inline(Bali::ViewSwitch::Component.new(
      aria_label: "Views", class: "shrink-0", data: { testid: "switch" }
    )) do |switch|
      switch.with_view(name: "List", icon: "list", href: "/projects/list", active: true)
    end
    assert_selector("div.view-switch-component.join.shrink-0[data-testid='switch']")
  end

  def render_place_switch(**component_options)
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Where Ana will be", param: "participant[place]",
                                                  **component_options)) do |switch|
      switch.with_option(name: "Automatic", value: "", active: true)
      switch.with_option(name: "Room", value: "room")
      switch.with_option(name: "Remote", value: "remote")
    end
  end

  # A value that is saved travels in a form, not in a link: each option is a submit button of
  # the host's form, carrying the switch's field name and its own value.
  def test_options_are_submit_buttons_carrying_the_param_and_their_value
    render_place_switch

    assert_selector("div.view-switch-component.join[role='group'] > button.btn.join-item", count: 3)
    assert_selector("button[type='submit'][name='participant[place]'][value='room']", text: "Room")
    assert_selector("button[type='submit'][name='participant[place]'][value='remote']", text: "Remote")
    assert_no_selector("a")
  end

  def test_an_empty_value_still_renders_the_value_attribute
    render_place_switch

    assert_selector("button[name='participant[place]'][value='']", text: "Automatic")
  end

  def test_the_saved_option_is_pressed_and_the_others_are_not
    render_place_switch

    assert_selector("button[aria-pressed='true']", count: 1)
    assert_selector("button.btn-active.btn-primary[aria-pressed='true']", text: "Automatic")
    assert_selector("button.btn-outline[aria-pressed='false']", count: 2)
    assert_no_selector("[aria-current]")
  end

  def test_options_take_the_size_and_icon_only_of_the_switch
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Layout", param: :layout, size: :xs,
                                                  icon_only: true)) do |switch|
      switch.with_option(name: "List", icon: "list", value: "list", active: true)
    end

    assert_selector("button.btn-xs.btn-square[title='List'][aria-label='List'] span.icon-component")
    assert_no_text("List")
  end

  def test_option_html_options_pass_through
    render_inline(Bali::ViewSwitch::Component.new(aria_label: "Place", param: :place)) do |switch|
      switch.with_option(name: "Room", value: "room", class: "custom-option", form: "place_form")
    end

    assert_selector("button.btn.join-item.custom-option[form='place_form']")
  end

  def test_options_without_a_param_raise
    error = assert_raises(ArgumentError) do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Place")) do |switch|
        switch.with_option(name: "Room", value: "room")
      end
    end

    assert_includes(error.message, "param:")
  end

  def test_views_and_options_cannot_share_a_switch
    error = assert_raises(ArgumentError) do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Place", param: :place)) do |switch|
        switch.with_view(name: "List", href: "/list")
        switch.with_option(name: "Room", value: "room")
      end
    end

    assert_includes(error.message, "with_view")
    assert_includes(error.message, "with_option")
  end

  private

  def render_months_window(url)
    with_request_url(url) do
      render_inline(Bali::ViewSwitch::Component.new(aria_label: "Months window", mode: :selector)) do |switch|
        switch.with_view(name: "12 months", href: "/admin/studios")
        switch.with_view(name: "24 months", href: "/admin/studios?months=24")
      end
    end
  end

  def current_views
    page.all("a[aria-current]").map { |view| view.text.squish }
  end
end
