# frozen_string_literal: true

require "test_helper"

# The component tests render the class, not the previews; requesting each one over HTTP is
# the only path where a broken preview shows.
class OverflowPreviewsTest < ActionDispatch::IntegrationTest
  PREVIEWS = {
    "default" => 12,
    "default?items=2" => 2,
    "default?show_all=See+everything" => 12,
    "custom_height" => 30,
    "important_height" => 40
  }.freeze

  def test_every_overflow_preview_renders_its_items
    PREVIEWS.each do |path, items|
      get "/lookbook/preview/bali/overflow/#{path}"
      assert_response :ok, "/lookbook/preview/bali/overflow/#{path} did not render"
      assert_select ".overflow-component > .overflow-content li", { count: items }, "#{path} rendered the wrong number of items"
    end
  end
end
