# frozen_string_literal: true

require "test_helper"

class BaliTagComponentTest < ComponentTestCase
  # Without a link the pill is phrasing content, so it can sit in a <label> next to its
  # checkbox (Opina's project chips), where a <div> is invalid HTML.
  def test_basic_rendering_renders_a_span_badge_with_text
    render_inline(Bali::Tag::Component.new(text: "Hello"))
    assert_selector("span.badge", text: "Hello")
  end

  def test_basic_rendering_renders_as_a_link_when_href_is_provided
    render_inline(Bali::Tag::Component.new(text: "Click me", href: "/path"))
    assert_selector('a.badge[href="/path"]', text: "Click me")
  end

  # The hook `app/components/bali/tag/index.css` styles. Losing it takes the
  # nowrap of #655 with it, and nothing else in the markup would change.
  def test_basic_rendering_carries_the_tag_component_css_hook
    render_inline(Bali::Tag::Component.new(text: "Hello"))
    assert_selector("span.badge.tag-component")
  end

  def test_colors_applies_daisyui_color_classes
    render_inline(Bali::Tag::Component.new(text: "Tag", color: :primary))
    assert_selector("span.badge.badge-primary")
  end

  def test_colors_accepts_a_string
    render_inline(Bali::Tag::Component.new(text: "Tag", color: "primary"))
    assert_selector("span.badge.badge-primary")
  end

  def test_colors_rejects_a_removed_bulma_name_and_names_the_replacement
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", color: :danger)
    end
    assert_includes error.message, "color :danger"
    assert_includes error.message, "color: :error"
  end

  def test_colors_rejects_every_removed_bulma_name
    { danger: ":error", link: ":primary", black: ":neutral", dark: ":neutral",
      light: ":ghost", white: ":ghost" }.each do |removed, replacement|
      error = assert_raises(ArgumentError) do
        Bali::Tag::Component.new(text: "Tag", color: removed)
      end
      assert_includes error.message, "color: #{replacement}"
    end
  end

  def test_colors_rejects_an_unknown_name_and_lists_the_valid_ones
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", color: :fuchsia)
    end
    assert_includes error.message, "unknown color :fuchsia"
    assert_includes error.message, ":primary"
  end

  def test_sizes_applies_daisyui_size_classes
    render_inline(Bali::Tag::Component.new(text: "Tag", size: :lg))
    assert_selector("span.badge.badge-lg")
  end

  def test_sizes_supports_all_daisyui_sizes
    %i[xs sm md lg xl].each do |size|
      render_inline(Bali::Tag::Component.new(text: "Tag", size: size))
      assert_selector("span.badge.badge-#{size}")
    end
  end

  def test_sizes_rejects_a_removed_bulma_name_and_names_the_replacement
    { small: ":sm", medium: ":md", large: ":lg", normal: ":md" }.each do |removed, replacement|
      error = assert_raises(ArgumentError) do
        Bali::Tag::Component.new(text: "Tag", size: removed)
      end
      assert_includes error.message, "size #{removed.inspect}"
      assert_includes error.message, "size: #{replacement}"
    end
  end

  def test_sizes_rejects_an_unknown_name
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", size: :huge)
    end
    assert_includes error.message, "unknown size :huge"
  end

  def test_styles_applies_outline_style
    render_inline(Bali::Tag::Component.new(text: "Tag", style: :outline))
    assert_selector("span.badge.badge-outline")
  end

  def test_styles_applies_soft_style
    render_inline(Bali::Tag::Component.new(text: "Tag", style: :soft))
    assert_selector("span.badge.badge-soft")
  end

  def test_styles_applies_dash_style
    render_inline(Bali::Tag::Component.new(text: "Tag", style: :dash))
    assert_selector("span.badge.badge-dash")
  end

  # `style:` is the variant, so a CSS string used to look the variant up, find
  # nothing and render a plain pill.
  def test_styles_rejects_a_css_string_and_lists_the_variants
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", style: "opacity: .5")
    end
    assert_includes error.message, 'unknown style :"opacity: .5"'
    assert_includes error.message, "Valid: :outline, :soft, :dash."
  end

  def test_styles_accepts_a_string_variant_and_nil
    render_inline(Bali::Tag::Component.new(text: "Tag", style: "soft"))
    assert_selector("span.badge.badge-soft")

    render_inline(Bali::Tag::Component.new(text: "Tag", style: nil))
    assert_selector("span.badge:not(.badge-outline):not(.badge-soft):not(.badge-dash)")
  end

  def test_styles_combines_style_with_color
    render_inline(Bali::Tag::Component.new(text: "Tag", style: :outline, color: :primary))
    assert_selector("span.badge.badge-outline.badge-primary")
  end

  # Without this it lands in **options and renders as a `light="true"`
  # attribute, which is exactly the silent no-op the removal is undoing.
  def test_light_is_rejected_and_names_its_replacement
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", light: true)
    end
    assert_includes error.message, "no longer accepts `light:`"
    assert_includes error.message, "style: :outline"
  end

  def test_light_is_rejected_even_when_false
    assert_raises(ArgumentError) { Bali::Tag::Component.new(text: "Tag", light: false) }
  end

  def test_custom_color_applies_custom_background_color_with_contrasting_text
    render_inline(Bali::Tag::Component.new(text: "Tag", custom_color: "#ff0000"))
    assert_selector('span.badge[style*="background-color: #ff0000"]')
    assert_selector('span.badge[style*="color:"]')
  end

  # #1373: summing R+G+B put black on this blue, 4.06:1 where white gives 5.17.
  def test_custom_color_picks_the_text_colour_with_the_higher_contrast_ratio
    render_inline(Bali::Tag::Component.new(text: "Tag", custom_color: "#535BEB"))
    assert_selector('span.badge[style="background-color: #535BEB; color: #fff"]')
  end

  def test_text_color_wins_over_the_one_custom_color_picks
    render_inline(Bali::Tag::Component.new(text: "Tag", custom_color: "#3b82f6", text_color: "#fff"))
    assert_selector('span.badge[style="background-color: #3b82f6; color: #fff"]')
  end

  def test_text_color_must_be_a_hex
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Tag", custom_color: "#3b82f6", text_color: "white")
    end
    assert_includes error.message, "text_color"
    refute_includes error.message, "`color:`", "`color:` is the badge, not the text"
  end

  def test_rounded_applies_rounded_full_class_when_rounded_is_true
    render_inline(Bali::Tag::Component.new(text: "Tag", rounded: true))
    assert_selector("span.badge.rounded-full")
  end

  def test_rounded_does_not_apply_rounded_full_class_when_rounded_is_false
    render_inline(Bali::Tag::Component.new(text: "Tag", rounded: false))
    assert_no_selector("span.badge.rounded-full")
  end

  def test_html_attribute_passthrough_passes_additional_attributes_to_the_element
    render_inline(Bali::Tag::Component.new(text: "Tag", data: { testid: "my-tag" }))
    assert_selector('span.badge[data-testid="my-tag"]')
  end

  def test_html_attribute_passthrough_merges_custom_classes_with_component_classes
    render_inline(Bali::Tag::Component.new(text: "Tag", class: "my-custom-class"))
    assert_selector("span.badge.my-custom-class")
  end

  def test_icon_keyword_renders_the_icon_before_the_text
    render_inline(Bali::Tag::Component.new(text: "Done", icon: "check"))
    assert_selector("span.badge span.icon-component svg")
    html = page.native.to_html
    assert_operator html.index("icon-component"), :<, html.index("Done")
  end

  # The keyword glyph is drawn at the pill's font-size: a default 16px icon is
  # as tall as the whole `badge-xs` pill, so it would touch both edges.
  def test_icon_keyword_sizes_the_glyph_to_the_pill
    render_inline(Bali::Tag::Component.new(text: "Done", icon: "check", size: :xs))
    assert_selector('.icon-component[style*="--bali-icon-size: 10px"]')
  end

  def test_icon_keyword_without_a_size_uses_the_md_glyph
    render_inline(Bali::Tag::Component.new(text: "Done", icon: "check"))
    assert_selector('.icon-component[style*="--bali-icon-size: 14px"]')
  end

  def test_icon_slot_wins_over_the_keyword
    render_inline(Bali::Tag::Component.new(text: "Done", icon: "check")) do |tag|
      tag.with_icon("star", class: "slot-icon")
    end
    assert_selector("span.icon-component.slot-icon", count: 1)
    assert_selector("span.icon-component", count: 1)
  end

  # `text-overflow` does not reach the anonymous text of the `inline-flex` badge, so the label
  # needs a box of its own; the hook class is what tag/index.css caps at the container's width.
  def test_truncate_puts_the_label_in_a_box_of_its_own_with_the_whole_text_in_its_title
    render_inline(Bali::Tag::Component.new(text: "Restaurant alarms in SmartSuite", truncate: true))
    assert_selector('span.badge.is-truncated > span.truncate[title="Restaurant alarms in SmartSuite"]',
                    text: "Restaurant alarms in SmartSuite")
  end

  def test_truncate_leaves_the_icon_outside_the_box_it_cuts
    render_inline(Bali::Tag::Component.new(text: "Done", icon: "check", truncate: true))
    assert_selector("span.badge > span.icon-component + span.truncate", text: "Done")
  end

  def test_truncate_keeps_a_title_of_the_callers_own
    render_inline(Bali::Tag::Component.new(text: "ana@afal.mx", title: "Ana García", truncate: true))
    assert_selector('span.badge[title="Ana García"] > span.truncate:not([title])', text: "ana@afal.mx")
  end

  # How a host writes a title that only some tags have: `title: (t(".primary") if primary?)`.
  def test_truncate_titles_the_label_when_the_callers_title_is_nil
    render_inline(Bali::Tag::Component.new(text: "Restaurant alarms", title: nil, truncate: true))
    assert_selector('span.badge:not([title]) > span.truncate[title="Restaurant alarms"]')
  end

  def test_truncate_titles_a_block_label_with_its_text
    render_inline(Bali::Tag::Component.new(truncate: true)) do
      "<b>Tom</b> &amp; Jerry".html_safe
    end
    assert_selector('span.truncate[title="Tom & Jerry"] b', text: "Tom")
  end

  def test_without_truncate_the_label_is_the_badge_text
    render_inline(Bali::Tag::Component.new(text: "Hello"))
    assert_no_selector(".is-truncated")
    assert_no_selector("span.badge span")
  end

  # The other half of this contract is tag/index.js, which reads the value and sends it in
  # `bali:tag:remove`; cypress/e2e/tag-remove.cy.js drives it.
  def test_removable_draws_a_button_named_after_the_tag_and_wires_the_tag_controller
    render_inline(Bali::Tag::Component.new(text: "Ana García", value: "ana@example.com", removable: true))
    assert_selector('span.badge[data-controller="tag"][data-tag-value-value="ana@example.com"]')
    assert_selector('span.badge > button[type="button"][data-action="tag#remove"]' \
                    '[aria-label="Remove Ana García"] svg')
  end

  def test_removable_sends_the_label_when_there_is_no_value
    render_inline(Bali::Tag::Component.new(text: "ana@example.com", removable: true))
    assert_selector('span.badge[data-tag-value-value="ana@example.com"]')
  end

  def test_removable_names_its_button_in_the_current_locale
    I18n.with_locale(:es) do
      render_inline(Bali::Tag::Component.new(text: "Ana García", removable: true))
    end
    assert_selector('button[aria-label="Quitar Ana García"]')
  end

  def test_removable_keeps_the_callers_data_and_leaves_its_hash_alone
    data = { controller: "chips", opening_chip: "ana@example.com" }
    render_inline(Bali::Tag::Component.new(text: "Ana", removable: true, data: data))
    assert_selector('span.badge[data-controller="tag chips"][data-opening-chip="ana@example.com"]')
    assert_equal({ controller: "chips", opening_chip: "ana@example.com" }, data)
  end

  def test_removable_and_truncate_cut_the_label_and_never_the_button
    render_inline(Bali::Tag::Component.new(text: "Ana García", removable: true, truncate: true))
    assert_selector("span.badge > span.truncate + button.tag-remove")
  end

  def test_removable_refuses_a_link
    error = assert_raises(ArgumentError) do
      Bali::Tag::Component.new(text: "Ana", href: "/people/1", removable: true)
    end
    assert_includes error.message, "<button>"
  end

  def test_without_removable_there_is_no_button_and_no_controller
    render_inline(Bali::Tag::Component.new(text: "Ana"))
    assert_no_selector("button")
    assert_no_selector("[data-controller]")
  end

  def test_for_resolves_color_icon_and_i18n_label_from_the_map
    I18n.backend.store_translations(:en, tickets: { statuses: { active: "Active!" } })
    render_inline(Bali::Tag.for(:active,
                                map: { active: { color: :success, icon: "check" } },
                                i18n_scope: "tickets.statuses"))
    assert_selector("span.badge.badge-success span.icon-component svg")
    assert_selector("span.badge", text: "Active!")
  ensure
    I18n.backend.reload!
  end

  def test_for_humanizes_the_value_without_an_i18n_scope
    render_inline(Bali::Tag.for(:in_review, map: { in_review: :info }))
    assert_selector("span.badge.badge-info", text: "In review")
  end

  def test_for_matches_string_map_keys_and_string_values
    render_inline(Bali::Tag.for(:urgent, map: { "urgent" => :error }))
    assert_selector("span.badge.badge-error", text: "Urgent")

    render_inline(Bali::Tag.for("urgent", map: { urgent: :error }))
    assert_selector("span.badge.badge-error", text: "Urgent")
  end

  def test_for_raises_on_an_unmapped_value_without_a_default
    error = assert_raises(ArgumentError) do
      Bali::Tag.for(:unknown, map: { active: :success })
    end
    assert_includes error.message, ":unknown"
    assert_includes error.message, "default"
  end

  def test_for_uses_the_default_entry_for_an_unmapped_value
    render_inline(Bali::Tag.for(:legacy, map: { active: :success }, default: :ghost))
    assert_selector("span.badge.badge-ghost", text: "Legacy")
  end

  def test_for_entry_text_overrides_the_label
    render_inline(Bali::Tag.for(nil, map: {}, default: { color: :ghost, text: "—" }))
    assert_selector("span.badge.badge-ghost", text: "—")
  end

  def test_for_passes_tag_options_through_and_the_entry_wins_on_conflict
    render_inline(Bali::Tag.for(:active,
                                map: { active: { color: :success } },
                                size: :xs, rounded: true, color: :error))
    assert_selector("span.badge.badge-success.badge-xs.rounded-full")
    assert_no_selector(".badge-error")
  end
end
