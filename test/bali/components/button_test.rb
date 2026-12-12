# frozen_string_literal: true

require "test_helper"

class BaliButtonComponentTest < ComponentTestCase
  def test_basic_rendering_renders_a_button_element_with_btn_class
    render_inline(Bali::Button::Component.new) { "Click me" }
    assert_selector("button.btn")
    assert_button("Click me")
  end

  def test_basic_rendering_renders_with_type_button_by_default
    render_inline(Bali::Button::Component.new) { "Click me" }
    assert_selector('button[type="button"]')
  end

  def test_basic_rendering_renders_with_type_submit_when_specified
    render_inline(Bali::Button::Component.new(type: :submit)) { "Submit" }
    assert_selector('button[type="submit"]')
  end

  def test_basic_rendering_renders_with_name_parameter
    render_inline(Bali::Button::Component.new(name: "Click me"))
    assert_button("Click me")
  end

  def test_basic_rendering_prefers_name_over_block_content
    render_inline(Bali::Button::Component.new(name: "Name wins")) { "Block content" }
    assert_button("Name wins")
    assert_no_text("Block content")
  end

  %i[primary secondary accent info success warning error ghost link neutral].each do |variant|
    define_method("test_variants_renders_#{variant}_variant") do
      render_inline(Bali::Button::Component.new(variant: variant)) { "Button" }
      assert_selector("button.btn.btn-#{variant}")
    end
  end

  Bali::ButtonTaxonomy::STYLES.each do |style, css_class|
    define_method("test_styles_renders_#{style}_style") do
      render_inline(Bali::Button::Component.new(style: style)) { "Button" }
      assert_selector("button.btn.#{css_class}")
    end
  end

  def test_styles_compose_with_a_variant_and_a_size
    render_inline(Bali::Button::Component.new(variant: :error, style: :outline, size: :sm))
    assert_selector("button.btn.btn-error.btn-outline.btn-sm")
  end

  def test_variants_rejects_a_style_name_and_names_the_keyword_that_takes_it
    error = assert_raises(ArgumentError) { Bali::Button::Component.new(variant: :outline) }
    assert_match(/variant: :outline is a fill, not a colour/, error.message)
    assert_match(/Use style: :outline/, error.message)
  end

  def test_styles_rejects_a_variant_name_and_names_the_keyword_that_takes_it
    error = assert_raises(ArgumentError) { Bali::Button::Component.new(style: :primary) }
    assert_match(/Use variant: :primary/, error.message)
  end

  def test_variants_rejects_an_unknown_name_and_lists_the_valid_ones
    error = assert_raises(ArgumentError) { Bali::Button::Component.new(variant: :chartreuse) }
    assert_match(/unknown variant :chartreuse/, error.message)
    assert_match(/:primary/, error.message)
  end

  def test_variants_rejects_a_bulma_name_and_names_its_replacement
    error = assert_raises(ArgumentError) { Bali::Button::Component.new(variant: :danger) }
    assert_match(/Bulma name removed in v3/, error.message)
    assert_match(/Use variant: :error/, error.message)
  end

  def test_sizes_renders_xs_size
    render_inline(Bali::Button::Component.new(size: :xs)) { "Button" }

    assert_selector("button.btn.btn-xs")
  end

  def test_sizes_renders_sm_size
    render_inline(Bali::Button::Component.new(size: :sm)) { "Button" }

    assert_selector("button.btn.btn-sm")
  end

  def test_sizes_renders_lg_size
    render_inline(Bali::Button::Component.new(size: :lg)) { "Button" }

    assert_selector("button.btn.btn-lg")
  end

  def test_sizes_renders_xl_size
    render_inline(Bali::Button::Component.new(size: :xl)) { "Button" }

    assert_selector("button.btn.btn-xl")
  end

  def test_sizes_renders_md_size_without_extra_class
    render_inline(Bali::Button::Component.new(size: :md)) { "Button" }
    assert_selector("button.btn")
    assert_no_selector("button.btn-md")
  end

  def test_disabled_state_renders_with_disabled_attribute
    render_inline(Bali::Button::Component.new(disabled: true)) { "Disabled" }
    assert_selector("button.btn.btn-disabled[disabled]")
  end

  def test_loading_state_renders_with_loading_spinner
    render_inline(Bali::Button::Component.new(loading: true)) { "Loading" }
    assert_selector("button.btn")
    assert_selector("button .loading-spinner")
  end

  # `.loading` on the <button> is the bug this used to assert. In daisyUI 5 the class
  # IS the spinner — `aspect-ratio: 1`, a six-unit width and `background-color:
  # currentColor` masked by the spinner SVG — so it collapsed the button to a square
  # and painted it as the spinner, label and all (#839). The spinner belongs inside.
  def test_loading_state_leaves_the_button_box_alone
    render_inline(Bali::Button::Component.new(loading: true)) { "Loading" }
    assert_no_selector("button.loading")
    assert_selector("button > .loading.loading-spinner")
  end

  # The old `.loading` carried `pointer-events: none`, so a loading button was already
  # unclickable — by accident of the class that was breaking its box. Now it is said
  # out loud, and it also stops the button from being submitted or focused.
  def test_loading_state_disables_the_button_and_says_it_is_busy
    render_inline(Bali::Button::Component.new(loading: true)) { "Loading" }
    assert_selector("button[disabled][aria-busy='true']")
  end

  def test_icons_renders_with_icon_keyword
    render_inline(Bali::Button::Component.new(icon: "plus")) { "Add" }
    assert_selector("button.btn")
    # Icon component should be rendered
  end

  def test_icons_renders_with_icon_slot
    render_inline(Bali::Button::Component.new) do |button|
      button.with_icon("check")
      "Save"
    end
    assert_selector("button.btn")
  end

  def test_icons_renders_with_icon_right_slot
    render_inline(Bali::Button::Component.new) do |button|
      button.with_icon_right("arrow-right")
      "Next"
    end
    assert_selector("button.btn")
  end

  def test_custom_attributes_passes_data_attributes
    render_inline(Bali::Button::Component.new(data: { action: "modal#close" })) { "Close" }
    assert_selector('button.btn[data-action="modal#close"]')
  end

  def test_custom_attributes_merges_custom_classes
    render_inline(Bali::Button::Component.new(class: "w-full")) { "Full Width" }
    assert_selector("button.btn.w-full")
  end

  # Responsive (icon-only on mobile)

  def test_responsive_adds_btn_square_class_with_icon
    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus"))
    assert_selector("button.btn.max-sm\\:btn-square")
  end

  def test_responsive_wraps_name_in_hidden_span
    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus"))
    assert_selector("button span.max-sm\\:hidden", text: "Add")
  end

  def test_responsive_adds_aria_label
    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus"))
    assert_selector('button[aria-label="Add"]')
  end

  def test_responsive_false_renders_normally
    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus", responsive: false))
    assert_no_selector("button.max-sm\\:btn-square")
    assert_no_selector("button span.max-sm\\:hidden")
    assert_no_selector("button[aria-label]")
  end

  # `.is-icon-only` (index.css) hides `.btn-label`: every icon-and-name button
  # has one, responsive or not, so a host can turn any of them icon-only.
  def test_an_icon_and_a_name_put_the_name_in_btn_label
    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus", responsive: false))
    assert_selector("button > span.btn-label", exact_text: "Add")
    assert_no_selector("button span.max-sm\\:hidden")

    render_inline(Bali::Button::Component.new(name: "Add", icon: "plus"))
    assert_selector("button > span.btn-label.max-sm\\:hidden", exact_text: "Add")

    render_inline(Bali::Button::Component.new(name: "Add"))
    assert_no_selector("button span.btn-label")
  end

  def test_responsive_without_icon_does_not_add_btn_square
    render_inline(Bali::Button::Component.new(name: "Add"))
    assert_no_selector("button.max-sm\\:btn-square")
  end

  # The trigger for a modal rendered on the same page, mirrored from Bali::Link's
  # `modal: { id:, local: true }` for the case with no href at all.
  def test_modal_local_opens_a_prerendered_modal_by_name
    render_inline(Bali::Button::Component.new(name: "Edit health",
                                              modal: { id: "health-modal", local: true }))

    assert_selector("button[data-action~='modal#openLocal'][data-modal-id='health-modal']",
                    text: "Edit health")
  end

  def test_modal_local_composes_with_an_existing_action
    render_inline(Bali::Button::Component.new(name: "x", modal: { id: "m", local: true },
                                              data: { action: "thing#track" }))

    assert_selector("button[data-action='modal#openLocal thing#track']")
  end

  # A button has no href to fetch, so the remote mode stays on Bali::Link.
  def test_modal_on_a_button_rejects_the_remote_mode
    error = assert_raises(ArgumentError) do
      Bali::Button::Component.new(name: "x", modal: true)
    end

    assert_match(/only the local mode/, error.message)
  end

  # A local open without an id would broadcast to every modal on the page (#854).
  def test_modal_local_without_id_raises
    assert_raises(ArgumentError) do
      Bali::Button::Component.new(name: "x", modal: { local: true })
    end
  end

  def test_drawer_local_mirrors_the_modal_contract
    render_inline(Bali::Button::Component.new(name: "Notes",
                                              drawer: { id: "notes-drawer", local: true }))

    assert_selector("button[data-action~='drawer#openLocal'][data-drawer-id='notes-drawer']")
  end

  def test_icon_only_renders_no_empty_span
    render_inline(Bali::Button::Component.new(icon: "plus"))
    assert_selector("button svg")
    assert_no_selector("button span.max-sm\\:hidden")
  end

  def test_icon_only_with_block_shows_the_block
    render_inline(Bali::Button::Component.new(icon: "plus")) { "Label" }
    assert_text("Label")
  end

  def test_href_submits_a_form_of_its_own_with_method_and_params
    render_inline(Bali::Button::Component.new(name: "Confirm", href: "/verdicts", method: :patch,
                                              params: { verdict: "confirmed" }, size: :sm, icon: "check"))

    assert_selector("form.contents[action='/verdicts'][method='post']")
    assert_selector("form input[type='hidden'][name='_method'][value='patch']", visible: :all)
    assert_selector("form input[type='hidden'][name='verdict'][value='confirmed']", visible: :all)
    assert_selector("form > button.btn.btn-sm[type='submit'] svg")
    assert_selector("form > button", text: "Confirm")
  end

  def test_href_gives_the_button_its_aria_and_data
    render_inline(Bali::Button::Component.new(name: "Confirm", href: "/verdicts", method: :delete,
                                              aria: { pressed: true },
                                              data: { turbo_confirm: "Sure?", bali_confirm_variant: "warning" }))

    assert_selector("form input[name='_method'][value='delete']", visible: :all)
    assert_selector("form > button[aria-pressed='true'][data-turbo-confirm='Sure?']" \
                    "[data-bali-confirm-variant='warning']")
  end

  # A caller's class replaces `contents` rather than joining it: two display utilities on one
  # element are settled by the compiled sheet's order, not by who wrote theirs.
  def test_href_form_class_replaces_contents
    render_inline(Bali::Button::Component.new(name: "Go", href: "/x", method: :post, form_class: "inline-block"))

    assert_selector("form.inline-block:not(.contents)")
  end

  def test_href_needs_a_form_method
    [ nil, :get ].each do |verb|
      error = assert_raises(ArgumentError) { Bali::Button::Component.new(name: "x", href: "/x", method: verb) }
      assert_match(/Bali::Link/, error.message)
    end
  end

  def test_href_does_not_open_an_overlay
    assert_raises(ArgumentError) do
      Bali::Button::Component.new(name: "x", href: "/x", method: :post, modal: { id: "m", local: true })
    end
  end

  # afal-apps submits an outer form this way (`_deletion_zone.html.erb`).
  def test_without_href_form_stays_an_attribute_of_the_button
    render_inline(Bali::Button::Component.new(name: "Delete", type: :submit, form: "meeting_deletion"))

    assert_selector("button[type='submit'][form='meeting_deletion']")
    assert_no_selector("form", visible: :all)
  end

  # `page` comes from `Capybara.HTML`, which empties every `<template>`; the fragment
  # `render_inline` returns keeps the form inside it.
  def test_in_form_renders_no_form_around_the_button
    fragment = render_inline(Bali::Button::Component.new(name: "Back to automatic", href: "/health", method: :patch,
                                                         params: { project: { clear: "1" } }, in_form: true))

    assert_no_selector("form button", visible: :all)
    button = page.find("button[type='submit'][data-controller='detached-form']" \
                       "[data-action='detached-form#placeForm'][data-turbo='true']")
    form = fragment.at_css("button > template[data-detached-form-target='template'] > form")
    assert_equal button[:form], form[:id]
    assert_equal "/health", form[:action]
    assert form.at_css("input[name='_method'][value='patch']"), form.to_html
    assert form.at_css("input[type='hidden'][name='project[clear]'][value='1']"), form.to_html
  end

  # afal-apps puts its confirm on the form (`minute/_redraft.html.erb`): `form:` is `button_to`'s.
  def test_href_passes_form_options_to_the_form
    render_inline(Bali::Button::Component.new(name: "Redraft", href: "/drafts", method: :post,
                                              form: { data: { turbo_confirm: "Redraft?" } }))

    assert_selector("form.contents[data-turbo-confirm='Redraft?'] > button[type='submit']")
  end

  def test_href_takes_the_form_class_from_form_too
    render_inline(Bali::Button::Component.new(name: "Go", href: "/x", method: :post, form: { class: "my-form" }))

    assert_selector("form.my-form:not(.contents) > button:not([form_class])")
  end

  # A record passed as a param is sent as its id by `button_to`; the `in_form:` shape sends the same.
  def test_in_form_sends_params_as_button_to_does
    person = Object.new
    def person.to_param = "7"
    fragment = render_inline(Bali::Button::Component.new(name: "Yes, it is Ana", href: "/voices", method: :post,
                                                         params: { person_id: person }, in_form: true))

    form = fragment.at_css("button > template[data-detached-form-target='template'] > form")
    assert_equal "7", form.at_css("input[name='person_id']")&.[](:value), form.to_html
  end

  def test_in_form_keeps_the_form_options
    fragment = render_inline(Bali::Button::Component.new(name: "Redraft", href: "/drafts", method: :post, in_form: true,
                                                         form: { data: { turbo_confirm: "Redraft?" } }))

    form = fragment.at_css("button > template[data-detached-form-target='template'] > form")
    assert_equal "Redraft?", form["data-turbo-confirm"], form.to_html
  end

  def test_form_keywords_without_href_raise
    [ { method: :post }, { params: { a: 1 } }, { in_form: true }, { form_class: "contents" } ].each do |keywords|
      error = assert_raises(ArgumentError, keywords.inspect) { Bali::Button::Component.new(name: "x", **keywords) }
      assert_match(/go with `href:`/, error.message)
    end
  end

  # afal-apps `meetings/meetings/_line_people.html.erb`: one submit per person, sending its id.
  def test_input_name_is_the_html_name_of_the_button
    render_inline(Bali::Button::Component.new(name: "Ana García", input_name: "person_id", value: 7, type: :submit))

    assert_selector("button[type='submit'][name='person_id'][value='7']", text: "Ana García")
  end
end
