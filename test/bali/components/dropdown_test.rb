# frozen_string_literal: true

require "test_helper"

class BaliDropdownComponentTest < ComponentTestCase
  def setup
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item 1" }
      c.with_item(href: "#") { "Item 2" }
    end
  end

  def test_renders_dropdown_container_with_daisyui_classes
    assert_selector(".dropdown")
  end

  def test_renders_trigger_button
    assert_selector(".btn", text: "Trigger")
  end

  def test_renders_dropdown_content_with_menu_class
    assert_selector(".dropdown-content.menu")
  end

  def test_renders_items_in_list_format
    assert_selector("li", count: 2)
  end

  # daisyUI's own default, and ActionsDropdown's, against Dropdown's old `:right`. The two
  # components had different defaults for the same menu; this is the one that survived.
  def test_alignments_defaults_to_start
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".dropdown.dropdown-start")
    assert_no_selector(".dropdown-end")
  end

  Bali::Dropdown::Component::ALIGNMENTS.each do |key, css|
    define_method("test_alignments_renders_#{key}") do
      render_inline(Bali::Dropdown::Component.new(align: key)) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(href: "#") { "Item" }
      end
      assert_selector(".dropdown.#{css}")
    end
  end

  Bali::Dropdown::Component::DIRECTIONS.each do |key, css|
    define_method("test_directions_renders_#{key}") do
      render_inline(Bali::Dropdown::Component.new(direction: key)) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(href: "#") { "Item" }
      end
      assert_selector(".dropdown.#{css}")
    end
  end

  def test_the_two_axes_compose
    render_inline(Bali::Dropdown::Component.new(direction: :top, align: :end)) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".dropdown.dropdown-top.dropdown-end")
  end

  # `align: :left` used to mean "no class at all" and `:left` is now a DIRECTION, where it
  # means a menu opening sideways. Resolving it quietly would have moved the menu.
  Bali::Dropdown::Component::MOVED_ALIGNMENTS.each do |key, replacement|
    define_method("test_alignments_rejects_the_v2_spelling_#{key}") do
      error = assert_raises(ArgumentError) do
        Bali::Dropdown::Component.new(align: key)
      end
      assert_includes(error.message, replacement)
    end
  end

  def test_unknown_values_raise_naming_the_valid_ones
    error = assert_raises(ArgumentError) { Bali::Dropdown::Component.new(direction: :sideways) }
    assert_includes(error.message, ":top, :bottom, :left, :right")

    error = assert_raises(ArgumentError) { Bali::Dropdown::Component.new(width: :huge) }
    assert_includes(error.message, ":sm, :md, :lg, :xl")
  end

  # A toolbar control's chrome had to be written by hand at the call site because the enum did not
  # name it: `button`, `icon` and `ghost`, none of them bordered.
  def test_trigger_outline_variant
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger(variant: :outline) { "Columns" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector("[data-dropdown-target='trigger'].btn.btn-outline")
  end

  def test_hoverable_adds_dropdown_hover_class_when_hoverable
    render_inline(Bali::Dropdown::Component.new(hoverable: true)) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".dropdown.dropdown-hover")
  end

  # A hover dropdown used to be the one shape with NO controller, so daisyUI opened it from
  # CSS and its trigger went on reporting `aria-expanded="false"` with the menu on screen.
  def test_hoverable_keeps_the_controller
    render_inline(Bali::Dropdown::Component.new(hoverable: true)) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector('.dropdown.dropdown-hover[data-controller="dropdown"]')
  end

  Bali::Dropdown::Component::WIDTHS.each do |key, css|
    define_method("test_width_#{key}") do
      render_inline(Bali::Dropdown::Component.new(width: key)) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(href: "#") { "Item" }
      end
      assert_selector(".dropdown-content.#{css}")
    end
  end

  def test_width_defaults_to_md
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".dropdown-content.w-52")
  end

  def test_wide_raises_naming_its_replacement
    error = assert_raises(ArgumentError) { Bali::Dropdown::Component.new(wide: true) }
    assert_includes(error.message, "width: :xl")
  end

  def test_custom_content_renders_custom_html_content
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.tag.li { c.tag.span("Custom content", class: "custom-class") }
    end
    assert_selector("li span.custom-class", text: "Custom content")
  end

  def test_trigger_component_renders_with_tabindex_for_focus_behavior
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector('[tabindex="0"]', text: "Trigger")
  end

  def test_trigger_component_renders_with_role_button_for_accessibility
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector('[role="button"]', text: "Trigger")
  end

  def test_trigger_component_supports_icon_variant
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger(variant: :icon) { "Icon" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".btn.btn-ghost.btn-circle", text: "Icon")
  end

  def test_trigger_component_supports_ghost_variant
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger(variant: :ghost) { "Ghost" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".btn.btn-ghost", text: "Ghost")
  end

  def test_trigger_component_supports_custom_variant_with_no_btn_class
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger(variant: :custom, class: "my-custom-class") { "Custom" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector(".my-custom-class", text: "Custom")
    assert_no_selector(".btn", text: "Custom")
  end

  def test_accessibility_renders_menu_with_aria_label
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector('ul[role="menu"][aria-label="Dropdown menu"]')
  end

  def test_accessibility_renders_items_with_proper_roles
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item 1" }
      c.with_item(href: "#") { "Item 2" }
    end
    assert_selector('li[role="none"]', count: 2)
    assert_selector('a[role="menuitem"]', count: 2)
  end

  def test_accessibility_renders_trigger_with_aria_haspopup_and_aria_expanded
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "#") { "Item" }
    end
    assert_selector('[aria-haspopup="true"][aria-expanded="false"]', text: "Trigger")
  end

  def test_title_item_renders_a_menu_title_and_not_a_menuitem
    # A heading GROUPS items; counted as a navigable option, the screen reader announces one option
    # more than there are.
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(tag: :title, name: "Export filtered")
      c.with_item(href: "/movies.csv") { "CSV" }
    end

    assert_selector("span.menu-title", text: "Export filtered")
    assert_selector('[role="menuitem"]', count: 1)
    # A generic span is NOT a child `role="menu"` admits (only menuitem/group/separator).
    # Presentational stops it counting as an invalid child without taking the text away from an
    # `aria-describedby` pointing at it.
    assert_selector('span.menu-title[role="presentation"]')
  end

  # `with_item(method: :delete)` used to hand `method:` straight to DeleteLink, which has no
  # such keyword: it landed in **options and came out as `<button method="delete">`, an
  # attribute a browser ignores. The verb travels in the `button_to` DeleteLink builds.
  def test_a_delete_item_does_not_paint_a_method_attribute
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Delete", href: "/movies/1", method: :delete)
    end

    assert_no_selector("[method='delete']")
    assert_selector("form[method='post'] input[name='_method'][value='delete']", visible: :all)
    assert_selector("button[role='menuitem']", text: "Delete")
    assert_selector("button.text-soft-error[role='menuitem']", text: "Delete")
  end

  # daisyUI paints the item on `.menu li > *`, so the <form> `button_to` wraps the button in
  # became the item and the button inside it a second, smaller one: Delete measured 192x49
  # with a 168x37 hover box inside it, against Edit's single 192x37. The form has to be out
  # of the box tree for the menu to have one metric.
  def test_a_delete_item_leaves_the_button_as_the_menu_item
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Delete", href: "/movies/1", method: :delete)
    end

    # The Dropdown ASKS for it with `form_class:`; it does not infer it from `plain:` (#868).
    assert_selector("li > form.contents", visible: :all)
  end

  def test_icon_is_one_keyword_for_both_kinds_of_item
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Edit", href: "/e", icon: "pencil")
      c.with_item(name: "Delete", href: "/d", method: :delete, icon: "trash")
    end

    assert_selector("a[role='menuitem'] svg")
    assert_selector("button[role='menuitem'] svg")
  end

  # The `icon_name:` shim lives in test/bali/deprecated_icon_name_test.rb, with the other six.

  # `name:` and `icon:` on a button item used to be painted as HTML attributes, so the only
  # way to label one was a block.
  def test_a_button_item_takes_a_name_and_an_icon
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(tag: :button, name: "Duplicate", icon: "copy",
                  data: { action: "thing#duplicate" })
    end

    assert_selector("button[role='menuitem'][type='button'][data-action='thing#duplicate'] svg")
    assert_selector("button[role='menuitem']", text: "Duplicate")
    assert_no_selector("button[name='Duplicate']")
  end

  # The menu is rendered in the same place, with the same roles, in both modes. What tells
  # the controller to portal it is one Stimulus value; the markup is not a second shape.
  def test_popover_mode_changes_a_value_and_not_the_markup
    render_inline(Bali::Dropdown::Component.new(popover: true)) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Edit", href: "/e")
    end

    assert_selector("div.dropdown[data-dropdown-popover-value='true']")
    assert_selector("div.dropdown > ul[role='menu'].dropdown-content.menu")
  end

  def test_popover_defaults_to_false
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Edit", href: "/e")
    end

    assert_selector("[data-dropdown-popover-value='false']")
  end

  # tippy's vocabulary for the same two axes. `center` is tippy's unsuffixed placement.
  def test_tippy_placement_follows_the_two_axes
    {
      {} => "bottom-start",
      { align: :end } => "bottom-end",
      { align: :center } => "bottom",
      { direction: :top, align: :end } => "top-end",
      { direction: :left } => "left-start",
      { direction: :right, align: :center } => "right"
    }.each do |kwargs, expected|
      render_inline(Bali::Dropdown::Component.new(**kwargs)) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(name: "Edit", href: "/e")
      end

      assert_selector("[data-dropdown-placement-value='#{expected}']")
    end
  end

  def test_a_menu_of_only_titles_does_not_render
    # A menu of nothing but headings is not a menu: it would expose a button that opens no option to
    # choose.
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(tag: :title, name: "Export filtered")
    end

    assert_no_selector(".dropdown")
  end

  # The `<li>` itself and empty: daisyUI draws the rule on `.menu li:empty`.
  def test_a_divider_is_an_empty_separator_between_two_items
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "/edit") { "Edit" }
      c.with_item(tag: :divider)
      c.with_item(href: "/retire") { "Retire" }
    end

    assert_selector('ul[role="menu"] > li[role="none"] + li[role="separator"]:empty + li[role="none"]')
    assert_selector('[role="menuitem"]', count: 2)
  end

  def test_an_unauthorized_divider_is_left_out_like_any_item
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(href: "/edit") { "Edit" }
      c.with_item(tag: :divider, authorized: false)
      c.with_item(href: "/retire") { "Retire" }
    end

    assert_no_selector('[role="separator"]')
    assert_no_selector("[authorized]")
  end

  def test_a_menu_of_only_dividers_does_not_render
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(tag: :divider)
      c.with_item(href: "/retire", authorized: false) { "Retire" }
    end

    assert_no_selector(".dropdown")
  end

  # The divider sits before an item `authorized:` may leave out, as a call site writes it.
  def test_a_divider_with_no_item_on_one_side_is_dropped
    [
      [ %i[divider edit], [ "Edit" ] ],
      [ %i[edit divider], [ "Edit" ] ],
      [ %i[edit divider retire], [ "Edit" ] ],
      [ %i[retire divider edit], [ "Edit" ] ],
      [ %i[edit divider retire divider archive], [ "Edit", nil, "Archive" ] ]
    ].each do |order, expected|
      render_inline(Bali::Dropdown::Component.new) do |c|
        c.with_trigger { "Trigger" }
        order.each do |item|
          case item
          when :divider then c.with_item(tag: :divider)
          when :retire then c.with_item(href: "/retire", authorized: false) { "Retire" }
          else c.with_item(href: "/#{item}") { item.to_s.capitalize }
          end
        end
      end

      rendered = page.all('ul[role="menu"] > li').map { |li| li[:role] == "separator" ? nil : li.text.strip }
      assert_equal expected, rendered, "with #{order.inspect}"
    end
  end

  # A POST item is a real `button_to`, like the `:delete` item and for the reason #829
  # already paid for: an `<a data-turbo-method>` degrades to GET without JS and is a link
  # that mutates state. Announced markup change in v3.1 (#641).
  def test_a_post_item_renders_a_button_to_with_the_item_classes
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Approve", href: "/approve", method: :post, icon: "check")
    end

    assert_selector("li > form.contents[action='/approve'][method='post']", visible: :all)
    assert_selector("form > button[type='submit'][role='menuitem']", text: "Approve")
    assert_selector("button[role='menuitem'] svg")
    assert_no_selector("a[data-turbo-method]")
  end

  # Same trick as the delete item: the verb travels as the `_method` override inside the
  # form `button_to` builds, never as a `method="patch"` attribute a browser ignores.
  def test_a_patch_item_travels_as_a_method_override
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Advance", href: "/advance", method: :patch)
    end

    assert_selector("form[method='post'] input[name='_method'][value='patch']", visible: :all)
    assert_no_selector("[method='patch']")
  end

  # #1715: `confirm:` was painted as a `confirm` attribute on the button, which neither Turbo
  # nor the confirm dialog reads, and the POST went out without asking.
  def test_a_post_item_asks_its_confirm_on_the_form_like_a_delete_item
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Publish", href: "/publish", method: :post, confirm: "Publish it?",
                  data: { bali_confirm_title: "Publish", bali_confirm_accept: "Publish" })
    end

    assert_selector("form[action='/publish'][data-turbo-confirm='Publish it?']", visible: :all)
    assert_selector("button[data-bali-confirm-title='Publish'][data-bali-confirm-accept='Publish']")
    assert_no_selector("[confirm]")
  end

  # The `form: { data: }` a host already passes (afal-apps asks its POST items that way) keeps
  # reaching the form next to the question, and a POST item has no default question the way
  # DeleteLink has one.
  def test_a_post_item_merges_its_confirm_into_the_form_data_it_is_given
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Pause", href: "/pause", method: :post, confirm: "Pause it?",
                  form: { data: { bali_confirm_accept: "Pause" } })
      c.with_item(name: "Refresh", href: "/refresh", method: :post)
    end

    assert_selector("form[action='/pause'][data-turbo-confirm='Pause it?'][data-bali-confirm-accept='Pause']",
                    visible: :all)
    assert_selector("form[action='/refresh']:not([data-turbo-confirm])", visible: :all)
  end

  def test_a_post_item_keeps_the_question_its_form_data_already_asks
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Pause", href: "/pause", method: :post, confirm: "Pause it?",
                  form: { data: { turbo_confirm: "Pause all of it?" } })
    end

    assert_selector("form[action='/pause'][data-turbo-confirm='Pause all of it?']", visible: :all)
  end

  # A GET item and a `tag: :button` item send no request Turbo could hold for a question:
  # `confirm:` was painted as a `confirm` attribute nobody reads, and the click went ahead.
  def test_confirm_on_a_get_item_raises_naming_the_items_that_ask
    error = assert_raises(ArgumentError) do
      render_inline(Bali::Dropdown::Component.new) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(name: "Export", href: "/export", confirm: "Export it?")
      end
    end

    assert_match(/method: :post/, error.message)
  end

  def test_confirm_on_a_button_item_raises
    assert_raises(ArgumentError) do
      render_inline(Bali::Dropdown::Component.new) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(name: "Copy", tag: :button, confirm: "Copy it?")
      end
    end
  end

  # As on a POST item, a blank `confirm:` asks nothing, so a call site can pass one conditionally;
  # and it is not painted either.
  def test_a_blank_confirm_on_a_get_or_button_item_asks_nothing
    [ nil, "" ].each do |confirm|
      render_inline(Bali::Dropdown::Component.new) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(name: "Export", href: "/export", confirm: confirm)
        c.with_item(name: "Copy", tag: :button, confirm: confirm)
      end

      assert_selector("a[href='/export']:not([confirm])")
      assert_selector("button[role='menuitem']:not([confirm])", text: "Copy")
    end
  end

  # `with_secondary_action` and `sign_out:` build their items through `with_item`.
  def test_confirm_on_a_get_secondary_action_raises
    assert_raises(ArgumentError) do
      render_inline(Bali::FormPage::Component.new(title: "New Movie")) do |page|
        page.with_secondary_action(name: "Export", href: "/export", confirm: "Export it?")
        page.with_body { "Form" }
      end
    end
  end

  # An item that only opens a local overlay navigates nowhere: without an href the `<a>`
  # is not even focusable, so the item is a real `<button>` (the ActionItem).
  def test_a_local_modal_item_without_href_is_a_real_button
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Edit health", icon: "heart-pulse",
                  modal: { id: "health-modal", local: true })
    end

    assert_selector("button[role='menuitem'][type='button']" \
                    "[data-action~='modal#openLocal'][data-modal-id='health-modal']",
                    text: "Edit health")
    assert_selector("button[role='menuitem'] svg")
  end

  def test_a_local_drawer_item_without_href_is_a_real_button
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Notes", drawer: { id: "notes-drawer", local: true })
    end

    assert_selector("button[role='menuitem']" \
                    "[data-action~='drawer#openLocal'][data-drawer-id='notes-drawer']")
  end

  # With an href the item stays a link — the local overlay rides on top of the navigation
  # fallback, exactly as `modal:` has always ridden on a Link.
  def test_a_local_modal_item_with_href_stays_a_link
    render_inline(Bali::Dropdown::Component.new) do |c|
      c.with_trigger { "Trigger" }
      c.with_item(name: "Edit health", href: "/health/edit",
                  modal: { id: "health-modal", local: true })
    end

    assert_selector("a[href='/health/edit']" \
                    "[data-action~='modal#openLocal'][data-modal-id='health-modal']")
  end

  # A local open without an id would broadcast to every overlay on the page (#854).
  def test_a_local_item_without_id_raises
    assert_raises(ArgumentError) do
      render_inline(Bali::Dropdown::Component.new) do |c|
        c.with_trigger { "Trigger" }
        c.with_item(name: "x", modal: { local: true })
      end
    end
  end
end
