# frozen_string_literal: true

require "test_helper"

class BaliPaginationComponentTest < ComponentTestCase
  def setup
    # Pagy 43.x uses Pagy::Offset class with `limit` instead of `items`
    @pagy = Pagy::Offset.new(count: 100, page: 3, limit: 10)
  end

  def test_renders_pagination_with_multiple_pages
    render_inline(Bali::Pagination::Component.new(pagy: @pagy))
    assert_selector("nav.pagy-nav-daisyui")
    assert_selector(".join")
    assert_selector(".join-item.btn", minimum: 5)
  end

  def test_renders_previous_and_next_buttons
    render_inline(Bali::Pagination::Component.new(pagy: @pagy))
    assert_selector("a.join-item", text: "«")
    assert_selector("a.join-item", text: "»")
  end

  # A bare `btn-active` passed this test while the current page looked IDENTICAL to the rest: in
  # daisyUI 5 it barely darkens a plain `btn`. The marker has to be the same one the rest of Bali
  # uses for "this is the selected thing" (`ViewSwitch::View`).
  def test_marks_current_page_as_active
    render_inline(Bali::Pagination::Component.new(pagy: @pagy))
    assert_selector("button.btn-active.btn-primary[aria-current='page']", text: "3")
    assert_no_selector("a.btn-primary")
  end

  def test_does_not_render_when_only_one_page
    single_page = Pagy::Offset.new(count: 5, page: 1, limit: 10)
    render_inline(Bali::Pagination::Component.new(pagy: single_page))
    assert_no_selector("nav")
  end

  # #1615: the page past the end of a one-page list renders empty; « is how you get back.
  def test_renders_the_way_back_from_an_out_of_range_page_of_a_one_page_list
    out_of_range = Pagy::Offset.new(count: 3, page: 5, limit: 25)
    render_inline(Bali::Pagination::Component.new(pagy: out_of_range, url: "/movies"))
    assert_selector("a.join-item[href='/movies?page=1']", text: "«")
  end

  def test_disables_previous_button_on_first_page
    first_page = Pagy::Offset.new(count: 100, page: 1, limit: 10)
    render_inline(Bali::Pagination::Component.new(pagy: first_page))
    assert_selector("button.btn-disabled[disabled]", text: "«")
  end

  def test_disables_next_button_on_last_page
    last_page = Pagy::Offset.new(count: 100, page: 10, limit: 10)
    render_inline(Bali::Pagination::Component.new(pagy: last_page))
    assert_selector("button.btn-disabled[disabled]", text: "»")
  end

  def test_applies_size_classes
    render_inline(Bali::Pagination::Component.new(pagy: @pagy, size: :sm))
    assert_selector(".btn-sm")
  end

  def test_applies_variant_classes
    render_inline(Bali::Pagination::Component.new(pagy: @pagy, variant: :outline))
    assert_selector(".btn-outline")
  end

  def test_links_to_the_given_url
    render_inline(Bali::Pagination::Component.new(pagy: @pagy, url: "/movies?q=batman"))
    assert_selector("a.join-item[href='/movies?q=batman&page=4']", text: "4")
  end

  # #654: with no anchor, paginating a section halfway down the page jumps to the top.
  def test_appends_the_fragment_to_every_link
    render_inline(Bali::Pagination::Component.new(pagy: @pagy, url: "/movies", fragment: "#results"))
    assert_selector("a.join-item[href='/movies?page=4#results']", text: "4")
    assert_selector("a.join-item[href='/movies?page=2#results']", text: "«")
  end

  # #654: without this there is no paginating inside a Turbo Frame.
  def test_passes_data_attributes_to_every_link
    render_inline(Bali::Pagination::Component.new(pagy: @pagy, data: { turbo_frame: "movies" }))
    assert_selector("a.join-item[data-turbo-frame='movies']", minimum: 3)
  end
end
