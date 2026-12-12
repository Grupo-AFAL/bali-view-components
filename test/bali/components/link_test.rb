# frozen_string_literal: true

require "test_helper"

class BaliLinkComponentTest < ComponentTestCase
  def test_default_renders_a_basic_link
    render_inline(Bali::Link::Component.new(name: "Click me!", href: "#"))
    assert_selector("a", text: "Click me!")
    assert_selector('a[href="#"]')
  end

  def test_default_renders_with_daisyui_link_class
    render_inline(Bali::Link::Component.new(name: "Click me!", href: "#"))
    assert_selector("a.link")
  end

  def test_default_includes_inline_flex_for_icon_alignment
    render_inline(Bali::Link::Component.new(name: "Click me!", href: "#"))
    assert_selector("a.inline-flex")
  end
  Bali::Link::Component::VARIANTS.each_key do |variant|
    define_method("test_variants_renders_#{variant}_variant") do
      render_inline(Bali::Link::Component.new(name: "Click", href: "#", variant: variant))
      assert_selector("a.btn.#{Bali::Link::Component::VARIANTS[variant]}", text: "Click")
      assert_selector('a[href="#"]')
    end
  end

  def test_sizes_renders_small_button
    render_inline(Bali::Link::Component.new(name: "Small", href: "#", variant: :primary, size: :sm))
    assert_selector("a.btn.btn-sm")
  end

  def test_sizes_renders_large_button
    render_inline(Bali::Link::Component.new(name: "Large", href: "#", variant: :primary, size: :lg))
    assert_selector("a.btn.btn-lg")
  end

  def test_sizes_ignores_size_without_variant
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", size: :lg))
    assert_no_selector("a.btn-lg")
    assert_selector("a.link")
  end

  def test_styles_renders_outline_style
    render_inline(Bali::Link::Component.new(name: "Outline", href: "#", variant: :primary, style: :outline))
    assert_selector("a.btn.btn-primary.btn-outline")
  end

  def test_styles_renders_soft_style
    render_inline(Bali::Link::Component.new(name: "Soft", href: "#", variant: :primary, style: :soft))
    assert_selector("a.btn.btn-primary.btn-soft")
  end

  def test_styles_applies_style_as_button_when_used_without_variant
    render_inline(Bali::Link::Component.new(name: "Outline", href: "#", style: :outline))
    assert_selector("a.btn.btn-outline")
    assert_no_selector("a.link")
  end

  def test_styles_combines_style_with_size
    render_inline(Bali::Link::Component.new(name: "Small Outline", href: "#", variant: :primary, style: :outline, size: :sm))
    assert_selector("a.btn.btn-primary.btn-outline.btn-sm")
  end

  def test_with_icon_slot_renders_icon_via_slot
    render_inline(Bali::Link::Component.new(name: "Click", href: "#")) do |c|
      c.with_icon("star")
    end
    assert_selector("a", text: "Click")
    assert_selector("span.icon-component")
  end

  def test_with_icon_slot_renders_icon_with_button_variant
    render_inline(Bali::Link::Component.new(name: "Click", href: "#", variant: :primary)) do |c|
      c.with_icon("star")
    end
    assert_selector("a.btn", text: "Click")
    assert_selector("span.icon-component")
  end

  def test_with_icon_keyword_renders_the_icon
    render_inline(Bali::Link::Component.new(name: "Click", href: "#", icon: "star"))
    assert_selector("span.icon-component")
  end

  def test_with_icon_right_slot_renders_icon_on_the_right
    render_inline(Bali::Link::Component.new(name: "Next", href: "#", variant: :primary)) do |c|
      c.with_icon_right("chevron-right")
    end
    assert_selector("a.btn", text: "Next")
    assert_selector("span.icon-component")
  end

  def test_active_indicator_when_current_path_is_active_does_not_add_the_active_class_when_active_is_false
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/items", active: false))
    assert_no_selector("a.active")
  end

  def test_active_indicator_when_current_path_is_active_adds_the_active_class_when_active_is_true
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/items", active: true))
    assert_selector("a.active")
  end

  def test_active_indicator_when_current_path_is_active_adds_the_active_class_when_active_is_nil_auto_detect
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/items"))
    assert_selector("a.active")
  end

  def test_active_indicator_when_current_path_is_not_active_adds_the_active_class_when_active_is_true_forced
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/movies", active: true))
    assert_selector("a.active")
  end

  def test_active_indicator_when_current_path_is_not_active_does_not_add_the_active_class_when_active_is_false
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/movies", active: false))
    assert_no_selector("a.active")
  end

  def test_active_indicator_when_current_path_is_not_active_does_not_add_the_active_class_when_active_is_nil_auto_detect
    render_inline(Bali::Link::Component.new(name: "Link", href: "/items", active_path: "/movies"))
    assert_no_selector("a.active")
  end

  def test_a_non_get_method_still_renders_turbo_method_and_warns_it_is_deprecated
    assert_deprecated(%r{`method: :post` \(href: /items/7\) is deprecated.*Bali::Button::Component}, Bali.deprecator) do
      render_inline(Bali::Link::Component.new(name: "Delete", href: "/items/7", method: :post))
    end
    assert_selector('a[data-turbo-method="post"]', text: "Delete")
  end

  def test_method_parameter_renders_data_method_for_get_requests
    assert_not_deprecated(Bali.deprecator) do
      render_inline(Bali::Link::Component.new(name: "Fetch", href: "#", method: :get))
    end
    assert_selector("a.link", text: "Fetch")
    assert_no_selector('a[data-turbo-method="get"]')
    assert_selector('a[data-method="get"]')
  end

  def test_disabled_adds_btn_disabled_class_when_disabled_with_variant
    render_inline(Bali::Link::Component.new(name: "Disabled", href: "/", variant: :primary, disabled: true))
    assert_selector("a.btn-disabled")
    assert_no_selector("a[href]")
  end

  def test_disabled_does_not_add_btn_disabled_class_for_plain_disabled_link
    render_inline(Bali::Link::Component.new(name: "Disabled", href: "/", disabled: true))
    assert_no_selector("a.btn-disabled")
    assert_no_selector("a[href]")
  end

  # Without `href` an `<a>` is generic and `disabled` is not an attribute it has: neither
  # tells assistive technology the link is there and unavailable.
  def test_disabled_is_announced_as_an_unavailable_link
    render_inline(Bali::Link::Component.new(name: "Download", href: "/report.csv", disabled: true))
    assert_selector('a[role="link"][aria-disabled="true"]:not([href])', text: "Download")
    assert_selector("a[disabled]", text: "Download")
  end

  def test_disabled_keeps_the_callers_aria
    aria = { describedby: "download-reason" }
    render_inline(Bali::Link::Component.new(name: "Download", href: "/report.csv", variant: :primary,
                                            disabled: true, aria: aria))
    assert_selector('a.btn-disabled[aria-disabled="true"][aria-describedby="download-reason"]')
    assert_equal({ describedby: "download-reason" }, aria)
  end

  def test_an_enabled_link_has_no_role_or_aria_disabled
    render_inline(Bali::Link::Component.new(name: "Download", href: "/report.csv"))
    assert_selector('a[href="/report.csv"]:not([role]):not([aria-disabled])')
  end

  def test_plain_mode_renders_with_flex_classes_for_menu_items
    render_inline(Bali::Link::Component.new(name: "Menu Item", href: "#", plain: true))
    assert_selector("a.flex.items-center.gap-2")
    assert_no_selector("a.link")
  end

  def test_authorization_renders_when_authorized
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", authorized: true))
    assert_selector("a", text: "Link")
  end

  def test_authorization_does_not_render_when_not_authorized
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", authorized: false))
    assert_no_selector("a")
  end

  def test_custom_options_passthrough_accepts_custom_classes
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", class: "custom-class"))
    assert_selector("a.custom-class")
  end

  def test_custom_options_passthrough_accepts_data_attributes
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", data: { testid: "test-link" }))
    assert_selector('a[data-testid="test-link"]')
  end

  def test_custom_options_passthrough_accepts_id_attribute
    render_inline(Bali::Link::Component.new(name: "Link", href: "#", id: "my-link"))
    assert_selector("a#my-link")
  end

  def test_content_block_renders_custom_content
    render_inline(Bali::Link::Component.new(href: "#", variant: :primary)) do
      "Custom Content"
    end
    assert_selector("a.btn", text: "Custom Content")
  end

  # `<a type="primary">` is valid HTML, so letting `type:` fall through to **options would
  # have rendered an attribute nobody asked for instead of the colour they did ask for.
  def test_removed_type_parameter_is_rejected_and_names_its_replacement
    error = assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "Button", href: "#", type: :primary)
    end
    assert_match(/no longer accepts `type:`/, error.message)
    assert_match(/Use `variant:`/, error.message)
  end

  def test_removed_type_parameter_is_rejected_even_alongside_a_variant
    assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "Button", href: "#", variant: :error, type: :primary)
    end
  end

  # Neither Turbo nor the confirm dialog reads a `confirm` attribute, and a GET link sends
  # nothing they could hold for a question.
  def test_confirm_on_a_get_link_is_rejected
    [ nil, :get ].each do |method|
      error = assert_raises(ArgumentError) do
        Bali::Link::Component.new(name: "Export", href: "/export", method: method, confirm: "Export it?")
      end
      assert_match(/takes no `confirm:` on a GET link/, error.message)
    end
  end

  def test_a_blank_confirm_on_a_get_link_is_neither_rejected_nor_painted
    [ nil, "" ].each do |confirm|
      render_inline(Bali::Link::Component.new(name: "Export", href: "/export", confirm: confirm))

      assert_selector("a[href='/export']:not([confirm])")
    end
  end

  # Only a GET is refused; a non-GET link is left as it was. Silenced: a non-GET Link is
  # deprecated on its own (#1765), which is not what this test is about.
  def test_confirm_on_a_non_get_link_is_not_rejected
    Bali.deprecator.silence do
      render_inline(Bali::Link::Component.new(name: "Archive", href: "/archive", method: :patch,
                                              confirm: "Archive it?"))
    end

    assert_selector("a[href='/archive']")
  end

  def test_variants_rejects_a_style_name_and_names_the_keyword_that_takes_it
    error = assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "Button", href: "#", variant: :outline)
    end
    assert_match(/Use style: :outline/, error.message)
  end

  def test_variants_rejects_an_unknown_name
    error = assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "Button", href: "#", variant: :chartreuse)
    end
    assert_match(/unknown variant :chartreuse/, error.message)
  end

  # Responsive (icon-only on mobile)

  def test_responsive_adds_btn_square_class_with_icon_and_variant
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary, icon: "plus"))
    assert_selector("a.btn.max-sm\\:btn-square")
  end

  def test_responsive_wraps_name_in_hidden_span
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary, icon: "plus"))
    assert_selector("a span.max-sm\\:hidden", text: "New")
  end

  def test_responsive_adds_aria_label
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary, icon: "plus"))
    assert_selector('a[aria-label="New"]')
  end

  def test_responsive_false_renders_normally
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary, icon: "plus", responsive: false))
    assert_no_selector("a.max-sm\\:btn-square")
    assert_no_selector("a span.max-sm\\:hidden")
    assert_no_selector("a[aria-label]")
  end

  def test_a_button_styled_link_with_an_icon_puts_the_name_in_btn_label
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary, icon: "plus", responsive: false))
    assert_selector("a > span.btn-label", exact_text: "New")

    render_inline(Bali::Link::Component.new(name: "New", href: "#", icon: "plus"))
    assert_no_selector("a span.btn-label")
  end

  def test_responsive_without_icon_does_not_add_btn_square
    render_inline(Bali::Link::Component.new(name: "New", href: "#", variant: :primary))
    assert_no_selector("a.max-sm\\:btn-square")
  end

  def test_responsive_without_variant_does_not_add_btn_square
    render_inline(Bali::Link::Component.new(name: "New", href: "#", icon: "plus"))
    assert_no_selector("a.max-sm\\:btn-square")
  end

  # `modal: { id:, local: true }` opens a modal already rendered on the page — the action
  # switches from `modal#open` (fetch the href) to `modal#openLocal` (dispatch by name).
  def test_modal_local_switches_the_action_and_names_the_overlay
    render_inline(Bali::Link::Component.new(name: "Edit health", href: "/health/edit",
                                            modal: { id: "health-modal", local: true }))

    assert_selector("a[data-action~='modal#openLocal'][data-modal-id='health-modal']" \
                    "[data-turbo='false']", text: "Edit health")
    assert_no_selector("a[data-action~='modal#open']")
  end

  # Without `local:`, `id:` addresses the modal the fetched content opens into — the
  # `data-modal-id` the controller already read; it just had to be written by hand before.
  def test_modal_remote_with_id_addresses_the_overlay_it_fetches_into
    render_inline(Bali::Link::Component.new(name: "New", href: "/new",
                                            modal: { id: "side-modal" }))

    assert_selector("a[data-action~='modal#open'][data-modal-id='side-modal']")
    assert_no_selector("a[data-action~='modal#openLocal']")
  end

  # A local open without an id would broadcast to every modal on the page (#854).
  def test_modal_local_without_id_raises
    error = assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "x", href: "/x", modal: { local: true })
    end

    assert_match(/requires an `id:`/, error.message)
  end

  def test_drawer_local_mirrors_the_modal_contract
    render_inline(Bali::Link::Component.new(name: "Notes", href: "/notes",
                                            drawer: { id: "notes-drawer", local: true }))

    assert_selector("a[data-action~='drawer#openLocal'][data-drawer-id='notes-drawer']")

    assert_raises(ArgumentError) do
      Bali::Link::Component.new(name: "x", href: "/x", drawer: { local: true })
    end
  end

  def test_icon_only_renders_no_empty_span
    render_inline(Bali::Link::Component.new(icon: "plus", href: "#", variant: :primary))
    assert_selector("a svg")
    assert_no_selector("a span.max-sm\\:hidden")
  end
end
