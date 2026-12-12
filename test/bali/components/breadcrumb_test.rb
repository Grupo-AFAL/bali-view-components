# frozen_string_literal: true

require "test_helper"

class BaliBreadcrumbComponentTest < ComponentTestCase
  def test_basic_rendering_renders_breadcrumb_with_daisyui_classes
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home")
      c.with_item(name: "Section", href: "/home/section")
      c.with_item(name: "Page")
    end
    assert_selector("nav.breadcrumbs.text-sm")
    assert_selector('li a[href="/home"]', text: "Home")
    assert_selector('li a[href="/home/section"]', text: "Section")
    assert_selector("li span", text: "Page")
  end

  def test_basic_rendering_renders_active_item_as_non_clickable_span
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Page", href: "/page", active: true)
    end
    assert_selector("li span.cursor-default", text: "Page")
  end

  def test_basic_rendering_auto_activates_item_when_href_is_nil
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Current Page")
    end
    assert_selector("li span.cursor-default", text: "Current Page")
    assert_no_selector("li a")
  end

  def test_accessibility_has_aria_label_on_nav_element
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home")
    end
    assert_selector('nav[aria-label="Breadcrumb"]')
  end

  def test_accessibility_adds_aria_current_page_to_active_item
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home")
      c.with_item(name: "Current Page")
    end
    assert_selector('li span[aria-current="page"]', text: "Current Page")
  end

  def test_accessibility_marks_only_the_last_crumb_as_current_when_another_has_no_link
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Settings", icon: "settings")
      c.with_item(name: "Warehouses", icon: "warehouse")
    end
    assert_selector('[aria-current="page"]', count: 1)
    assert_selector('li:last-child span[aria-current="page"]', text: "Warehouses")
    assert_selector("li:first-child span.cursor-default:not([aria-current])", text: "Settings")
  end

  def test_accessibility_never_marks_an_item_with_active_false_as_current
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home")
      c.with_item(name: "Archive", active: false)
    end
    assert_selector("li span", text: "Archive")
    assert_no_selector("[aria-current]")
  end

  def test_accessibility_marks_no_crumb_as_current_when_the_last_one_links
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Movies", href: "/movies")
      c.with_item(name: "The Matrix", href: "/movies/1")
    end
    assert_selector('li a[href="/movies/1"]', text: "The Matrix")
    assert_no_selector("[aria-current]")
  end

  def test_accessibility_adds_aria_current_page_to_explicitly_active_item
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Page", href: "/page", active: true)
    end
    assert_selector('li span[aria-current="page"]', text: "Page")
  end

  def test_wires_the_breadcrumb_controller_to_the_scrolling_nav
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home")
    end
    assert_selector('nav.overflow-x-auto[data-controller="breadcrumb"]' \
                    '[data-action="scroll->breadcrumb#update"]')
  end

  def test_with_icons_renders_breadcrumb_items_with_icons
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home", icon: "home")
    end
    assert_selector("li a", text: "Home")
    assert_selector("li a svg")
  end

  def test_with_icons_renders_icon_on_non_link_items
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Current", icon: "home")
    end
    assert_selector("li span", text: "Current")
    assert_selector("li span svg")
  end

  def test_custom_classes_merges_custom_classes_on_container
    render_inline(Bali::Breadcrumb::Component.new(class: "my-custom-class")) do |c|
      c.with_item(name: "Home", href: "/home")
    end
    assert_selector("nav.breadcrumbs.my-custom-class")
  end

  def test_custom_classes_merges_custom_classes_on_item
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home", class: "item-custom")
    end
    assert_selector("li.item-custom")
  end

  def test_item_options_reach_the_list_item
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Home", href: "/home", id: "crumb-home", data: { step: "1" }, class: "item-custom")
      c.with_item(name: "Projects", id: "crumb-current", aria: { describedby: "trail-note" })
    end
    assert_selector('li#crumb-home.item-custom[data-step="1"] > a[href="/home"]')
    assert_selector('li#crumb-current[aria-describedby="trail-note"] > span[aria-current="page"]')
  end

  def test_url_and_path_warn_to_use_href_and_stay_off_the_list_item
    %i[url path].each do |key|
      assert_deprecated(/Item\(#{key}:\) is not an option.*use `href:`/, Bali.deprecator) do
        render_inline(Bali::Breadcrumb::Component.new) do |c|
          c.with_item(name: "Catalog", key => "/catalog")
          c.with_item(name: "Search")
        end
      end
      assert_selector("li", text: "Catalog")
      assert_no_selector("li[#{key}]")
    end
  end

  def test_an_item_with_href_warns_nothing
    assert_not_deprecated(Bali.deprecator) do
      render_inline(Bali::Breadcrumb::Component.new) { |c| c.with_item(name: "Catalog", href: "/catalog") }
    end
  end

  # The box breadcrumb/index.css caps: a long name ends in «…» there, so its title carries it whole.
  def test_long_names_puts_each_name_in_a_box_titled_with_it
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Budget 2027 for Finance", href: "/budgets/2027")
      c.with_item(name: "Review")
    end
    assert_selector('li a > .breadcrumb-label[title="Budget 2027 for Finance"]', text: "Budget 2027 for Finance")
    assert_selector('li [aria-current="page"] > .breadcrumb-label[title="Review"]', text: "Review")
  end

  def test_long_names_takes_a_title_of_the_callers_own
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Q3", href: "/q3", title: "Third quarter of 2027")
    end
    assert_selector('li a .breadcrumb-label[title="Third quarter of 2027"]', text: "Q3")
  end

  def test_long_names_titles_a_markup_name_with_its_text
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "<em>Tom</em> &amp; Jerry".html_safe, href: "/shows/1")
    end
    assert_selector('.breadcrumb-label[title="Tom & Jerry"] em', text: "Tom")
  end

  def test_long_names_draws_no_box_for_a_crumb_that_is_only_an_icon
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "", href: "/home", icon: "home")
      c.with_item(name: "Settings")
    end
    assert_selector("li:first-child a svg")
    assert_no_selector("li:first-child .breadcrumb-label")
  end

  def test_link_behavior_renders_as_link_when_href_provided_and_not_active
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Section", href: "/section")
    end
    assert_selector('li a[href="/section"]', text: "Section")
    assert_selector("li a.no-underline")
  end

  def test_link_behavior_renders_as_span_when_active_even_with_href
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Section", href: "/section", active: true)
    end
    assert_selector("li span", text: "Section")
    assert_no_selector("li a")
  end

  def test_link_behavior_allows_explicit_active_false_to_keep_link_behavior
    render_inline(Bali::Breadcrumb::Component.new) do |c|
      c.with_item(name: "Current", active: false, href: "/current")
    end
    assert_selector('li a[href="/current"]', text: "Current")
  end
end
