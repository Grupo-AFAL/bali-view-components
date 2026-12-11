# frozen_string_literal: true

require "test_helper"

class BaliRevealComponentTest < ComponentTestCase
  def setup
    @component = Bali::Reveal::Component.new
  end

  def test_rendering_renders_with_hidden_content
    render_inline(@component)
    assert_selector("div.reveal-component")
    assert_no_selector("div.reveal-component.is-revealed")
  end

  def test_rendering_renders_with_opened_content
    render_inline(Bali::Reveal::Component.new(opened: true))
    assert_selector("div.reveal-component")
    assert_selector("div.reveal-component.is-revealed")
  end

  def test_rendering_renders_reveal_content_container
    render_inline(@component) { "Hidden content" }
    assert_selector("div.reveal-content", text: "Hidden content")
  end

  # #1672 — shut and open are rules in reveal/index.css. As `hidden
  # group-[.is-revealed]:block` on the box, the open state beat a host's
  # `lg:contents` on specificity inside @layer utilities.
  def test_content_display_is_not_an_inline_utility
    render_inline(Bali::Reveal::Component.new(opened: true)) { "Content" }
    assert_selector("div.reveal-content")
    refute_selector("div.reveal-content.hidden")
    refute_selector("div.reveal-content[class*='group-']")
  end

  # The same move for the trigger: an inline `flex` beat the `display: none`
  # that `open_from:` sets in the sheet.
  def test_trigger_display_is_not_an_inline_utility
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector("button.reveal-trigger")
    refute_selector("button.reveal-trigger.flex")
  end

  def test_open_from_marks_the_root_with_its_breakpoint
    render_inline(Bali::Reveal::Component.new(open_from: :lg)) { "Content" }
    assert_selector("div.reveal-component.reveal-open-from-lg")
  end

  def test_open_from_takes_a_string_too
    render_inline(Bali::Reveal::Component.new(open_from: "2xl")) { "Content" }
    assert_selector("div.reveal-component.reveal-open-from-2xl")
  end

  def test_without_open_from_the_root_has_no_breakpoint_class
    render_inline(@component) { "Content" }
    refute_selector("div.reveal-component[class*='reveal-open-from']")
  end

  def test_open_from_rejects_an_unknown_breakpoint
    error = assert_raises(ArgumentError) { Bali::Reveal::Component.new(open_from: :tablet) }
    assert_match(/open_from :tablet/, error.message)
  end

  def test_rendering_includes_reveal_stimulus_controller
    render_inline(@component)
    assert_selector('div[data-controller~="reveal"]')
  end

  def test_options_passthrough_accepts_custom_classes
    render_inline(Bali::Reveal::Component.new(class: "custom-class"))
    assert_selector("div.reveal-component.custom-class")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::Reveal::Component.new(data: { testid: "reveal-test" }))
    assert_selector('div[data-testid="reveal-test"]')
  end

  def test_options_passthrough_accepts_id_attribute
    render_inline(Bali::Reveal::Component.new(id: "my-reveal"))
    assert_selector("div#my-reveal.reveal-component")
  end

  def test_trigger_renders_trigger_with_title
    render_inline(@component) do |c|
      c.with_trigger do |trigger|
        trigger.with_title do
          '<div class="reveal-title">Click here</div>'.html_safe
        end
      end
    end
    assert_selector('button.reveal-trigger[type="button"][data-action="click->reveal#toggle"]')
    assert_selector("div.reveal-title", text: "Click here")
    assert_selector(".icon-component")
  end

  def test_trigger_is_a_button_pointing_at_the_content_it_controls
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    controls = page.find("button.reveal-trigger")["aria-controls"]
    refute_nil(controls)
    assert_selector("div.reveal-content##{controls}")
  end

  def test_trigger_reuses_the_component_id_for_the_content_id
    render_inline(Bali::Reveal::Component.new(id: "my-reveal")) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector('button.reveal-trigger[aria-controls="my-reveal-content"]')
    assert_selector("div.reveal-content#my-reveal-content")
  end

  def test_trigger_is_a_stimulus_target_so_the_controller_can_sync_aria_expanded
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector('button.reveal-trigger[data-reveal-target="trigger"]')
  end

  def test_trigger_reports_collapsed_when_the_component_is_closed
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector('button.reveal-trigger[aria-expanded="false"]')
  end

  def test_trigger_reports_expanded_when_the_component_is_opened
    render_inline(Bali::Reveal::Component.new(opened: true)) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector('button.reveal-trigger[aria-expanded="true"]')
  end

  def test_trigger_renders_border_at_bottom_by_default
    render_inline(@component) do |c|
      c.with_trigger do |trigger|
        trigger.with_title { "Click here" }
      end
    end
    assert_selector("button.reveal-trigger.border-b")
  end

  def test_trigger_hides_border_when_show_border_is_false
    render_inline(@component) do |c|
      c.with_trigger(show_border: false) do |trigger|
        trigger.with_title { "Click here" }
      end
    end
    assert_no_selector("button.reveal-trigger.border-b")
  end

  def test_trigger_accepts_custom_icon_class
    render_inline(@component) do |c|
      c.with_trigger(icon_class: "text-primary") do |trigger|
        trigger.with_title { "Click here" }
      end
    end
    assert_selector(".trigger-icon.text-primary")
  end

  def test_trigger_rotates_icon_when_revealed
    render_inline(@component) do |c|
      c.with_trigger do |trigger|
        trigger.with_title { "Click here" }
      end
    end
    # Icon starts rotated and unrotates when parent has is-revealed
    assert_selector(".trigger-icon.rotate-\\[270deg\\]")
  end

  # #1148 — the trigger's default spacing lives in reveal/index.css, inside
  # @layer components, and no longer as utilities in this attribute. Written
  # here, `pb-6`/`mb-6` land in @layer utilities alongside whatever the host
  # writes, where only source order breaks the tie — and Tailwind emits each
  # spacing family in ascending order, so Bali's 6 always sorted after the
  # host's 0. See app/components/bali/reveal/index.css for the measurement.
  def test_trigger_spacing_is_not_an_inline_utility
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    refute_selector("button.reveal-trigger.pb-6")
    refute_selector("button.reveal-trigger.mb-6")
  end

  def test_trigger_spacing_from_the_host_arrives_without_a_competing_default
    render_inline(@component) do |c|
      c.with_trigger(class: "pb-0 mb-0") { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector("button.reveal-trigger.pb-0.mb-0")
    refute_selector("button.reveal-trigger.pb-6")
    refute_selector("button.reveal-trigger.mb-6")
  end

  # Same defect, same fix: `mb-8` on the content was an inline utility too.
  def test_content_spacing_is_not_an_inline_utility
    render_inline(@component) { "Hidden content" }
    assert_selector("div.reveal-content")
    refute_selector("div.reveal-content.mb-8")
  end

  # Moving `mb-8` into the sheet only helps if something can reach that element:
  # the content box takes no slot options, so it gets a `content_class:` hook.
  def test_content_accepts_a_host_class_that_beats_the_default_gap
    render_inline(Bali::Reveal::Component.new(content_class: "mb-0")) { "Hidden content" }
    assert_selector("div.reveal-content.mb-0", text: "Hidden content")
    assert_no_selector("[content_class]")
  end

  # #1148 — the twin of the spacing defect, two lines below it in the same file.
  # `ICON_BASE_CLASSES` used to concatenate `h-3.5` with the caller's
  # `icon_class` in one attribute, so both landed in @layer utilities and only
  # emission order decided: `.h-2` is emitted before `.h-3.5`, so a caller
  # asking for a smaller chevron lost exactly like `pb-0` did (`h-6` won by
  # luck, being emitted later). The default now lives in `.trigger-icon`,
  # inside @layer components.
  def test_trigger_icon_height_is_not_an_inline_utility
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector(".trigger-icon")
    refute_selector(".trigger-icon.h-3\\.5")
  end

  def test_trigger_icon_class_below_the_default_height_arrives_uncontested
    render_inline(@component) do |c|
      c.with_trigger(icon_class: "h-2") { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector(".trigger-icon.h-2")
    refute_selector(".trigger-icon.h-3\\.5")
  end

  # The rotation stays an inline utility on purpose: its own state variant
  # (`group-[.is-revealed]:rotate-0`) has to sit in the same layer to beat it.
  def test_trigger_icon_keeps_its_rotation_utilities_inline
    render_inline(@component) do |c|
      c.with_trigger { |trigger| trigger.with_title { "Click here" } }
    end
    assert_selector(".trigger-icon.rotate-\\[270deg\\]")
  end

  def test_constants_has_frozen_base_classes
    assert(Bali::Reveal::Component::BASE_CLASSES.frozen?)
  end

  def test_constants_has_frozen_opened_class
    assert(Bali::Reveal::Component::OPENED_CLASS.frozen?)
  end
end
