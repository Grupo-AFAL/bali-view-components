# frozen_string_literal: true

require "test_helper"

class BaliLocationsMapComponentTest < ComponentTestCase
  def setup
    Bali.google_maps.api_key = "test-key"
    @component = Bali::LocationsMap::Component.new
  end

  def teardown
    Bali.google_maps.api_key = nil
  end

  def test_constants_has_frozen_base_classes
    assert(Bali::LocationsMap::Component::BASE_CLASSES.frozen?)
  end

  def test_constants_has_frozen_map_classes
    assert(Bali::LocationsMap::Component::MAP_CLASSES.frozen?)
  end

  def test_constants_defines_default_center_coordinates
    assert_equal(32.5036383, Bali::LocationsMap::Component::DEFAULT_CENTER_LAT)
    assert_equal(-117.0308968, Bali::LocationsMap::Component::DEFAULT_CENTER_LNG)
  end

  def test_default_rendering_renders_with_base_classes
    render_inline(@component)
    assert_selector("div.locations-map-component")
    assert_selector("div.flex")
  end

  def test_default_rendering_renders_the_map_target_div
    render_inline(@component)
    assert_selector('div.location-map[data-locations-map-target="map"]')
  end

  def test_map_class_lands_on_the_map
    render_inline(Bali::LocationsMap::Component.new(map_class: "h-56 rounded-box"))

    assert_selector('div.location-map.h-56.rounded-box[data-locations-map-target="map"]')
    assert_no_selector(".locations-map-component.h-56")
  end

  def test_cards_class_and_locations_class_land_on_their_columns
    render_inline(Bali::LocationsMap::Component.new(cards_class: "lg:flex-[2] overflow-y-auto",
                                                    locations_class: "lg:flex-[3]")) do |c|
      c.with_card(latitude: 1.0, longitude: 2.0) { "Card" }
      c.with_location(latitude: 1.0, longitude: 2.0)
    end

    assert_selector(".locations-map-component--cards.overflow-y-auto")
    assert_selector('.locations-map-component--cards[class~="lg:flex-[2]"]')
    assert_selector('.locations-map-component--locations[class~="lg:flex-[3]"]')
    assert_no_selector('.locations-map-component[class~="lg:flex-[2]"]')
  end

  def test_columns_keep_their_classes_without_cards_class
    render_inline(Bali::LocationsMap::Component.new) do |c|
      c.with_card(latitude: 1.0, longitude: 2.0) { "Card" }
    end

    assert_selector('.locations-map-component--cards[class="locations-map-component--cards flex-1 mr-3 max-md:mr-0"]')
  end

  def test_default_rendering_includes_stimulus_controller_data_attributes
    render_inline(@component)
    assert_selector('[data-controller="locations-map"]')
  end

  def test_default_rendering_passes_default_center_values_to_controller
    render_inline(@component)
    assert_selector("[data-locations-map-center-latitude-value='32.5036383']")
    assert_selector("[data-locations-map-center-longitude-value='-117.0308968']")
  end

  def test_custom_center_coordinates_uses_custom_center_coordinates
    render_inline(Bali::LocationsMap::Component.new(center_latitude: 40.7128, center_longitude: -74.0060))
    assert_selector("[data-locations-map-center-latitude-value='40.7128']")
    assert_selector("[data-locations-map-center-longitude-value='-74.006']")
  end

  def test_zoom_parameter_passes_zoom_value_to_controller
    render_inline(Bali::LocationsMap::Component.new(zoom: 15))
    assert_selector("[data-locations-map-zoom-value='15']")
  end

  def test_clustered_parameter_passes_clustering_value_to_controller
    render_inline(Bali::LocationsMap::Component.new(clustered: true))
    assert_selector('[data-locations-map-enable-clustering-value="true"]')
  end

  def test_fit_to_locations_defaults_to_false
    render_inline(@component)
    assert_selector('[data-locations-map-fit-to-locations-value="false"]')
  end

  def test_fit_to_locations_parameter_passes_value_to_controller
    render_inline(Bali::LocationsMap::Component.new(fit_to_locations: true))
    assert_selector('[data-locations-map-fit-to-locations-value="true"]')
  end

  def test_with_custom_location_marker_renders_marker_data_attributes
    render_inline(@component) do |c|
      c.with_location(
        latitude: 10, longitude: 10, color: "gray", border_color: "black",
        glyph_color: "black", label: "label"
      )
    end
    assert_selector('span[data-marker-label="label"]')
    assert_selector('span[data-marker-color="gray"]')
    assert_selector('span[data-marker-border-color="black"]')
    assert_selector('span[data-marker-glyph-color="black"]')
  end

  def test_with_custom_location_marker_renders_location_with_icon_url
    render_inline(@component) do |c|
      c.with_location(
        latitude: 10, longitude: 10,
        icon_url: "https://example.com/marker.png"
      )
    end
    assert_selector('span[data-marker-url="https://example.com/marker.png"]')
  end

  def test_with_location_without_info_view_does_not_render_template_element
    render_inline(@component) do |c|
      c.with_location(latitude: 10, longitude: 10)
    end
    assert_selector('span[data-locations-map-target="location"]')
    assert_no_selector("template", visible: false)
  end

  def test_with_location_with_info_view_renders_template_element_with_info_view_content
    render_inline(@component) do |c|
      c.with_location(latitude: 10, longitude: 10) do |location|
        location.with_info_view { "Info content" }
      end
    end
    assert_selector('span[data-locations-map-target="location"]')
    assert_selector("template", visible: false)
  end

  # Google paints the info window white on a dark map too. A <template>'s content is not
  # in the document Capybara queries, so these read the HTML.
  def test_info_view_content_is_in_the_light_theme
    previous = Bali.themes
    Bali.themes = { light: "afal", dark: "afal-dark" }
    render_info_view
    assert_match(%r{<template [^>]*>\s*<div data-theme="afal">Info content</div>}, rendered_content)
  ensure
    Bali.themes = previous
  end

  def test_info_view_content_carries_no_theme_when_the_app_declares_none
    previous = Bali.themes
    Bali.themes = nil
    render_info_view
    assert_match(%r{<template [^>]*>.*Info content}m, rendered_content)
    refute_match(/data-theme/, rendered_content)
  ensure
    Bali.themes = previous
  end

  def test_with_cards_renders_cards_and_locations_layout
    render_inline(@component) do |c|
      c.with_card(latitude: 10, longitude: 10) { "Card content" }
      c.with_location(latitude: 10, longitude: 10)
    end
    assert_selector("div.locations-map-component--cards")
    assert_selector("div.locations-map-component--locations")
    assert_selector("div.locations-map-component--card")
  end

  def test_with_cards_renders_card_with_daisyui_classes
    render_inline(@component) do |c|
      c.with_card(latitude: 10, longitude: 10) { "Card" }
      c.with_location(latitude: 10, longitude: 10)
    end
    assert_selector("div.card")
    assert_selector("div.card-border")
    assert_selector("div.bg-base-100")
  end

  def test_with_cards_passes_card_data_attributes_for_map_interaction
    render_inline(@component) do |c|
      c.with_card(latitude: 10.5, longitude: 20.5) { "Card" }
      c.with_location(latitude: 10.5, longitude: 20.5)
    end
    assert_selector('div[data-locations-map-target="card"]')
    assert_selector('div[data-latitude="10.5"]')
    assert_selector('div[data-longitude="20.5"]')
  end

  # A card with coordinates opens its marker (focusCard in index.js), from a click or the keyboard.
  def test_card_with_coordinates_is_wired_to_its_marker
    render_inline(@component) do |c|
      c.with_card(latitude: 10.5, longitude: 20.5) { "Card" }
      c.with_location(latitude: 10.5, longitude: 20.5)
    end

    card = page.find('div[data-locations-map-target="card"]')
    assert_equal("0", card[:tabindex])
    assert_equal(
      %w[click->locations-map#focusCard keydown.enter->locations-map#focusCard
         keydown.space->locations-map#focusCard],
      card["data-action"].split
    )
    assert_includes(card[:class].split, "focus-visible:outline-2")
    assert_includes(card[:class].split, "cursor-pointer")
  end

  # No `role="button"`: it would hide the links and buttons inside the card from assistive tech.
  def test_card_takes_no_button_role
    render_inline(@component) do |c|
      c.with_card(latitude: 10.5, longitude: 20.5) { "Card" }
    end

    assert_no_selector("[role]")
    assert_no_selector("[aria-current]")
  end

  def test_card_without_coordinates_stays_a_plain_card
    render_inline(@component) do |c|
      c.with_card { "Card" }
      c.with_card(latitude: 10.5) { "Half a point" }
    end

    assert_selector('div[data-locations-map-target="card"]', count: 2)
    assert_no_selector("[tabindex]")
    assert_no_selector("[data-action]")
    assert_no_selector(".cursor-pointer")
  end

  def test_card_keeps_the_hosts_actions_and_data
    data = { action: "click->other#run", testid: "card" }

    render_inline(@component) do |c|
      c.with_card(latitude: 10.5, longitude: 20.5, data: data) { "Card" }
    end

    card = page.find('[data-testid="card"]')
    assert_includes(card["data-action"].split, "click->other#run")
    assert_includes(card["data-action"].split, "click->locations-map#focusCard")
    assert_equal("click->other#run", data[:action], "the host's hash is left as it was")
  end

  def test_card_takes_the_hosts_tabindex
    render_inline(@component) do |c|
      c.with_card(latitude: 10.5, longitude: 20.5, tabindex: -1) { "Card" }
    end

    assert_selector('[data-locations-map-target="card"][tabindex="-1"]')
  end

  def test_options_passthrough_accepts_custom_classes
    render_inline(Bali::LocationsMap::Component.new(class: "custom-class"))
    assert_selector("div.locations-map-component.custom-class")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::LocationsMap::Component.new(data: { testid: "map-component" }))
    assert_selector('[data-testid="map-component"]')
  end

  private

  def render_info_view
    render_inline(@component) do |c|
      c.with_location(latitude: 10, longitude: 10) do |location|
        location.with_info_view { "Info content" }
      end
    end
  end
end
