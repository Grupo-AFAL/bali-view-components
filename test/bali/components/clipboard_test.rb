# frozen_string_literal: true

require "test_helper"

class BaliClipboardComponentTest < ComponentTestCase
  def setup
    @component = Bali::Clipboard::Component.new
  end

  def test_basic_rendering_renders_clipboard_component_with_inline_flex_layout
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Click button to copy me!")
    end
    assert_selector("div.clipboard-component.inline-flex")
    assert_selector('div.clipboard-component[data-controller="clipboard"]')
  end

  def test_basic_rendering_renders_trigger_button_with_daisyui_btn_classes
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
    end
    assert_selector("button.btn.btn-ghost.clipboard-trigger", text: "Copy")
    assert_selector('button[data-clipboard-target="button"]')
    assert_selector('button[data-action="click->clipboard#copy"]')
    assert_selector('button[type="button"]')
  end

  def test_basic_rendering_renders_source_with_appropriate_container_styling
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Click button to copy me!")
    end
    assert_selector("div.clipboard-source.bg-base-200", text: "Click button to copy me!")
    assert_selector('div[data-clipboard-target="source"]')
  end

  def test_success_content_renders_default_success_content_with_translation
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
    end
    assert_selector("span.clipboard-success-content.hidden", text: "Copied!")
    assert_selector('span[data-clipboard-target="successContent"]')
  end

  def test_success_content_renders_custom_success_content_when_provided
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
      c.with_success_content("Done!")
    end
    assert_selector("span.clipboard-success-content", text: "Done!")
    assert_no_text("Copied!")
  end

  def test_success_content_renders_success_content_with_block
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
      c.with_success_content { "Custom success" }
    end
    assert_selector("span.clipboard-success-content", text: "Custom success")
  end

  def test_block_content_renders_trigger_with_block_content
    render_inline(@component) do |c|
      c.with_trigger { "Block trigger" }
      c.with_source("Text")
    end
    assert_selector("button.clipboard-trigger", text: "Block trigger")
  end

  def test_block_content_renders_source_with_block_content
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source { "Block source" }
    end
    assert_selector("div.clipboard-source", text: "Block source")
  end

  def test_options_passthrough_accepts_custom_classes
    render_inline(Bali::Clipboard::Component.new(class: "custom-class")) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
    end
    assert_selector("div.clipboard-component.custom-class")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::Clipboard::Component.new(data: { testid: "clipboard" })) do |c|
      c.with_trigger("Copy")
      c.with_source("Text")
    end
    assert_selector('div[data-testid="clipboard"]')
  end

  def test_options_passthrough_passes_custom_classes_to_trigger
    render_inline(@component) do |c|
      c.with_trigger("Copy", class: "my-trigger")
      c.with_source("Text")
    end
    assert_selector("button.clipboard-trigger.my-trigger")
  end

  def test_options_passthrough_passes_custom_classes_to_source
    render_inline(@component) do |c|
      c.with_trigger("Copy")
      c.with_source("Text", class: "my-source")
    end
    assert_selector("div.clipboard-source.my-source")
  end

  def test_accessibility_labels_an_icon_only_trigger
    render_inline(@component) do |c|
      c.with_trigger { copy_icon }
      c.with_source("Text")
    end
    assert_selector('button[aria-label="Copy to clipboard"]')
  end

  def test_accessibility_names_a_text_trigger_by_its_text
    render_inline(@component) do |c|
      c.with_trigger("Copy the code", square: false)
      c.with_source("Text")
    end
    assert_selector("button.clipboard-trigger:not([aria-label])", text: "Copy the code")
  end

  def test_accessibility_names_a_block_trigger_by_its_text
    render_inline(@component) do |c|
      c.with_trigger { "Copy the code" }
      c.with_source("Text")
    end
    assert_selector("button.clipboard-trigger:not([aria-label])", text: "Copy the code")
  end

  def test_accessibility_names_a_trigger_by_its_screen_reader_text
    render_inline(@component) do |c|
      c.with_trigger { '<svg aria-hidden="true"></svg><span class="sr-only">Copy the code</span>'.html_safe }
      c.with_source("Text")
    end
    assert_selector("button.clipboard-trigger:not([aria-label])")
  end

  def test_accessibility_keeps_a_host_label_given_through_the_aria_hash
    render_inline(@component) do |c|
      c.with_trigger(aria: { label: "Copy API key" }) { copy_icon }
      c.with_source("abc123")
    end
    assert_selector('button[aria-label="Copy API key"]')
    assert_equal 1, rendered_content.scan("aria-label=").size, rendered_content
  end

  def test_accessibility_allows_custom_aria_label_on_trigger
    render_inline(@component) do |c|
      c.with_trigger("Copy", "aria-label": "Copy API key")
      c.with_source("abc123")
    end
    assert_selector('button[aria-label="Copy API key"]')
  end

  def test_value_reaches_the_controller_as_written
    render_inline(Bali::Clipboard::Component.new(value: "Coffee\t2\nTea\t1\n")) do |c|
      c.with_trigger("Copy the text")
    end
    assert_equal "Coffee\t2\nTea\t1\n", page.find(".clipboard-component")["data-clipboard-value-value"]
  end

  # Rails writes a data value that is not a string as JSON: a Date was copied with its quotes.
  def test_value_is_copied_as_its_text
    render_inline(Bali::Clipboard::Component.new(value: Date.new(2026, 12, 11))) do |c|
      c.with_trigger("Copy the date")
    end
    assert_equal "2026-12-11", page.find(".clipboard-component")["data-clipboard-value-value"]
  end

  # The button would copy nothing: the controller reads the value, then the source.
  def test_without_a_value_or_a_source_raises
    error = assert_raises(ArgumentError) do
      render_inline(Bali::Clipboard::Component.new) { |c| c.with_trigger("Copy") }
    end
    assert_includes error.message, "value:"
    assert_includes error.message, "with_source"
  end

  def test_leaves_the_callers_data_hash_alone
    data = { testid: "copy-code" }
    render_inline(Bali::Clipboard::Component.new(value: "WEEKL2", data: data)) { |c| c.with_trigger("Copy") }
    assert_selector('div[data-controller="clipboard"][data-testid="copy-code"]')
    assert_equal({ testid: "copy-code" }, data)
  end

  def test_trigger_leaves_the_callers_data_hash_alone
    data = { testid: "copy-button" }
    render_inline(Bali::Clipboard::Component.new(value: "WEEKL2")) { |c| c.with_trigger("Copy", data: data) }
    assert_selector('button[data-clipboard-target="button"][data-testid="copy-button"]')
    assert_equal({ testid: "copy-button" }, data)
  end

  def test_source_leaves_the_callers_data_hash_alone
    data = { testid: "copy-source" }
    render_inline(Bali::Clipboard::Component.new) do |c|
      c.with_trigger("Copy")
      c.with_source("WEEKL2", data: data)
    end
    assert_selector('div[data-clipboard-target="source"][data-testid="copy-source"]')
    assert_equal({ testid: "copy-source" }, data)
  end

  def test_success_content_leaves_the_callers_data_hash_alone
    data = { testid: "copied" }
    render_inline(Bali::Clipboard::Component.new(value: "WEEKL2")) do |c|
      c.with_trigger("Copy")
      c.with_success_content("Done!", data: data)
    end
    assert_selector('span[data-clipboard-target="successContent"][data-testid="copied"]')
    assert_equal({ testid: "copied" }, data)
  end

  def test_base_classes_constants_defines_base_classes_on_main_component
    assert_includes(Bali::Clipboard::Component::BASE_CLASSES, "clipboard-component")
    assert_includes(Bali::Clipboard::Component::BASE_CLASSES, "inline-flex")
  end

  def test_base_classes_constants_defines_base_classes_on_source_component
    assert_includes(Bali::Clipboard::Source::Component::BASE_CLASSES, "clipboard-source")
    assert_includes(Bali::Clipboard::Source::Component::BASE_CLASSES, "bg-base-200")
  end

  def test_base_classes_constants_defines_base_classes_on_trigger_component
    assert_includes(Bali::Clipboard::Trigger::Component::BASE_CLASSES, "btn")
    assert_includes(Bali::Clipboard::Trigger::Component::BASE_CLASSES, "clipboard-trigger")
  end

  def test_base_classes_constants_defines_base_classes_on_success_content_component
    assert_includes(Bali::Clipboard::SuccessContent::Component::BASE_CLASSES, "hidden")
  end

  private

  def copy_icon
    vc_test_controller.view_context.render(Bali::Icon::Component.new("copy", size: :small))
  end
end
