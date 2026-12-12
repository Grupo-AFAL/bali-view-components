# frozen_string_literal: true

require "test_helper"

class BaliDeleteLinkComponentTest < ComponentTestCase
  def setup
    @options = { href: "/delete-url" }
  end

  def component
    Bali::DeleteLink::Component.new(**@options)
  end

  def test_renders_a_delete_link
    render_inline(component)
    assert_selector("button.text-soft-error.btn-ghost", text: "Delete")
    assert_selector("[data-turbo-confirm='Are you sure?']")
    assert_selector("[action='/delete-url']")
  end

  def test_overrides_the_link_name
    @options.merge!(name: "Cancel")
    render_inline(component)
    assert_selector("button.text-soft-error.btn-ghost", text: "Cancel")
  end

  def test_overrides_the_link_confirm_message
    @options.merge!(confirm: "Continue?")
    render_inline(component)
    assert_selector("[data-turbo-confirm='Continue?']")
  end

  def test_add_a_css_class_to_the_link
    @options.merge!(class: "btn-lg")
    render_inline(component)
    assert_selector("button.text-soft-error.btn-ghost.btn-lg")
  end

  def test_raises_an_error_without_model_or_href
    @options.merge!(href: nil)
    assert_raises(Bali::DeleteLink::Component::MissingURL) { render_inline(component) }
  end

  def test_renders_a_delete_link_with_custom_form_classes
    @options.merge!(form_class: "bg-success")
    render_inline(component)
    assert_selector("button.text-soft-error.btn-ghost", text: "Delete")
    # `form_class:` ADDS, as its documentation says: the default stays put alongside.
    assert_selector("form.bali-delete-link-form.bg-success")
  end

  # Taking the form out of the box tree is ASKED for, with `form_class:`, and not inferred from
  # `plain:` (#868): that keyword is what the API says it is —a button without the `.btn` box— and it
  # travels far from any menu, so gating it there loaded it with a second meaning its documentation
  # does not announce.
  def test_plain_alone_does_not_take_the_form_out_of_the_box_tree
    @options.merge!(plain: true)
    render_inline(component)
    assert_selector("form.bali-delete-link-form")
    assert_no_selector("form.contents")
  end

  # A Dropdown's `method: :delete` item; test/bali/theme_contrast_test.rb measures the pair.
  def test_plain_keeps_the_soft_red_without_the_btn_box
    @options.merge!(plain: true)
    render_inline(component)
    assert_selector("button.text-soft-error:not(.btn)", text: "Delete")
  end

  def test_form_class_is_what_takes_the_form_out_of_the_box_tree
    @options.merge!(form_class: "contents")
    render_inline(component)
    assert_selector("form.contents")
  end

  # The default lives in @layer components, not as a utility on the element, so the call site's
  # utility beats it. As utilities they tied, and the compiled sheet broke the tie: measured,
  # `.contents` is emitted BEFORE `.inline-block`, so `class="inline-block contents"` renders
  # inline-block and `form_class` did nothing.
  def test_the_default_form_display_is_not_a_utility_on_the_element
    render_inline(component)
    assert_selector("form.bali-delete-link-form")
    assert_no_selector("form.inline-block")
  end
  Bali::DeleteLink::Component::SIZES.each do |size, css_class|
    next if css_class.blank?

  define_method("test_sizes_applies_#{size}_#{size}_class") do
    @options.merge!(size: size)
    render_inline(component)
    assert_selector("button.btn.#{css_class}")
  end
  end

  def test_icon_renders_with_icon_when_icon_true
    @options.merge!(icon: true)
    render_inline(component)
    assert_selector("button .icon-component")
    assert_selector("button", text: "Delete")
  end

  def test_icon_does_not_render_icon_by_default
    render_inline(component)
    assert_no_selector(".icon-component")
  end

  # `icon:` said whether and `icon_name:` said which; now one keyword says both. The
  # `icon_name:` shim lives in test/bali/deprecated_icon_name_test.rb, with the other six.
  def test_icon_accepts_an_icon_name
    @options.merge!(icon: "x")
    render_inline(component)
    assert_selector("button .icon-component")
  end

  Bali::ButtonTaxonomy::VARIANTS.each do |variant, css_class|
    define_method("test_variants_applies_#{variant}") do
      @options.merge!(variant: variant)
      render_inline(component)
      assert_selector("button.btn.#{css_class}")
    end
  end

  def test_variants_keeps_the_destructive_red_only_where_the_variant_has_no_colour
    render_inline(Bali::DeleteLink::Component.new(**@options))
    assert_selector("button.btn-ghost.text-soft-error")

    @options.merge!(variant: :error)
    render_inline(component)
    assert_selector("button.btn-error")
    assert_no_selector("button.text-error, button.text-soft-error")
  end

  def test_styles_applies_outline
    @options.merge!(style: :outline)
    render_inline(component)
    assert_selector("button.btn.btn-outline")
  end

  def test_sizes_accepts_xl_which_the_private_table_did_not_have
    @options.merge!(size: :xl)
    render_inline(component)
    assert_selector("button.btn.btn-xl")
  end

  def test_skip_confirm_skips_confirmation_when_skip_confirm_true
    @options.merge!(skip_confirm: true)
    render_inline(component)
    assert_no_selector("[data-turbo-confirm]")
    assert_no_selector("[data-bali-confirm-variant]")
  end

  def test_renders_styled_confirm_data_attributes
    render_inline(component)
    assert_selector("form[data-turbo-confirm='Are you sure?']")
    assert_selector("form[data-bali-confirm-variant='danger']")
    assert_selector("form[data-bali-confirm-title='Confirm deletion']")
    assert_selector("form[data-bali-confirm-accept='Delete']")
    assert_selector("form[data-bali-confirm-cancel='Cancel']")
  end

  # The dialog reads the button that submits before its form, so the caller's labels go on
  # the button and win over the defaults the form keeps.
  def test_data_puts_the_callers_dialog_labels_on_the_button_beside_the_forms_defaults
    @options.merge!(data: { bali_confirm_title: "Remove assignment", bali_confirm_accept: "Remove",
                            bali_confirm_variant: "warning" })
    render_inline(component)
    assert_selector("form[data-bali-confirm-title='Confirm deletion'][data-bali-confirm-variant='danger'] " \
                    "button[data-bali-confirm-title='Remove assignment'][data-bali-confirm-accept='Remove']" \
                    "[data-bali-confirm-variant='warning']")
  end

  # Inside another form the parser drops a `<form>` start tag, and the `</form>` that follows
  # closes the outer form early. `page` comes from `Capybara.HTML`, which empties every
  # `<template>`; the fragment `render_inline` returns keeps the form inside it.
  def test_in_form_renders_the_button_without_a_form_around_it
    @options.merge!(in_form: true)
    fragment = render_inline(component)

    assert_no_selector("form button", visible: :all)
    button = page.find("button[type='submit'][data-controller='detached-form'][data-action='detached-form#placeForm']")
    form = template_form(fragment)
    assert_equal button[:form], form[:id]
    assert_equal "/delete-url", form[:action]
    assert form.at_css("input[name='_method'][value='delete']")
  end

  def test_in_form_carries_the_confirm_on_its_form
    @options.merge!(in_form: true)
    form = template_form(render_inline(component))

    assert_equal "Are you sure?", form["data-turbo-confirm"]
    assert_equal "danger", form["data-bali-confirm-variant"]
  end

  def test_in_form_turns_turbo_on_for_its_button_unless_the_caller_says
    @options.merge!(in_form: true)
    render_inline(component)
    assert_selector("button[data-turbo='true']")

    @options.merge!(data: { turbo: false })
    render_inline(component)
    assert_selector("button[data-turbo='false']")
  end

  # The default's `<form>` is `inline-block`; without it a `flex` button took the whole row.
  def test_plain_in_form_stays_inline
    @options.merge!(plain: true, in_form: true)
    render_inline(component)
    assert_selector("button.inline-flex:not(.flex)")
  end

  def test_in_form_keeps_the_hosts_data_beside_its_controller
    @options.merge!(in_form: true, data: { controller: "tracker", action: "click->tracker#log" })
    render_inline(component)

    assert_selector("button[data-controller='detached-form tracker']" \
                    "[data-action='detached-form#placeForm click->tracker#log']")
  end

  def test_authorization_does_not_render_when_authorized_false
    @options.merge!(authorized: false)
    render_inline(component)
    assert_no_selector("button")
    assert_no_selector("form")
  end

  def test_authorization_renders_when_authorized_true_default
    render_inline(component)
    assert_selector("button")
  end

  def test_block_content_uses_block_content_as_name
    render_inline(component) { "Remove Item" }
    assert_selector("button", text: "Remove Item")
  end

  def test_with_active_record_model_renders_a_delete_link
    render_inline(component)
    assert_selector("button.text-soft-error.btn-ghost", text: "Delete")
    assert_selector("[action='/delete-url']")
  end

  def test_with_active_record_model_overrides_the_default_model_href
    @options.merge!(href: "/delete-url")
    render_inline(component)
    assert_selector("[action='/delete-url']")
  end

  # HTML has no `disabled` attribute on an anchor, so `<a disabled>` was paint with nothing
  # behind it: the accessibility tree saw an ordinary piece of text.
  def test_when_disabled_renders_a_button_marked_aria_disabled_and_not_an_anchor
    @options.merge!(disabled: true)
    render_inline(component)
    assert_selector('button[aria-disabled="true"]', text: "Delete")
    assert_no_selector("a")
    assert_no_selector("[disabled]")
  end

  # Focusable on purpose: `disabled` (or `tabindex="-1"`) would take the button out of the
  # tab order, and with it the hover card that is the only place the reason is written.
  def test_when_disabled_stays_reachable_by_keyboard
    @options.merge!(disabled: true, disabled_hover_url: "/why-not")
    render_inline(component)
    assert_no_selector("button[tabindex]")
    assert_no_selector("button[disabled]")
    assert_selector("[data-hovercard-url-value='/why-not'] button")
  end

  def test_when_disabled_applies_btn_disabled_class
    @options.merge!(disabled: true)
    render_inline(component)
    assert_selector("button.btn-disabled")
  end

  def test_when_disabled_preserves_custom_classes
    @options.merge!(disabled: true, class: "custom-class")
    render_inline(component)
    assert_selector("button.btn-disabled.custom-class")
  end

  def test_when_disabled_still_draws_its_icon
    @options.merge!(disabled: true, icon: true)
    render_inline(component)
    assert_selector("button .icon-component")
  end

  private

  def template_form(fragment)
    fragment.at_css("button > template[data-detached-form-target='template'] > form")
  end
end
