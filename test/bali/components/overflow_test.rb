# frozen_string_literal: true

require "test_helper"

class BaliOverflowComponentTest < ComponentTestCase
  def test_the_button_controls_the_box
    render_inline(Bali::Overflow::Component.new(id: "minutes")) { "Content" }

    assert_selector(".overflow-component#minutes[data-controller='overflow'] > .overflow-content#minutes-content",
                    text: "Content")
    assert_selector("button[aria-controls='minutes-content'][aria-expanded='false'][data-action='overflow#open']",
                    text: "Show all")
  end

  def test_the_button_says_what_the_caller_asks
    render_inline(Bali::Overflow::Component.new(show_all: "See the whole transcript")) { "Content" }

    assert_button("See the whole transcript")
  end

  def test_the_button_is_translated
    I18n.with_locale(:es) { render_inline(Bali::Overflow::Component.new) { "Content" } }

    assert_button("Ver todo")
  end

  def test_content_class_lands_on_the_box
    render_inline(Bali::Overflow::Component.new(content_class: "max-h-40")) { "Content" }

    assert_selector(".overflow-content.max-h-40")
  end

  def test_host_options_compose_with_the_component
    render_inline(Bali::Overflow::Component.new(class: "mt-4", data: { controller: "search" })) { "Content" }

    assert_selector(".overflow-component.mt-4[data-controller='overflow search']")
  end

  def test_the_box_is_a_named_region_with_a_tab_stop
    render_inline(Bali::Overflow::Component.new(id: "minutes")) { "Content" }
    assert_selector("#minutes-content[role='region'][tabindex='0'][aria-label='Scrollable content']")

    render_inline(Bali::Overflow::Component.new(id: "minutes", aria_label: "Transcript")) { "Content" }
    assert_selector("#minutes-content[role='region'][aria-label='Transcript']")
  end

  def test_actions_class_lands_on_the_button_row
    render_inline(Bali::Overflow::Component.new(actions_class: "lg:hidden")) { "Content" }

    assert_selector(".overflow-actions.lg\\:hidden button")
  end
end
