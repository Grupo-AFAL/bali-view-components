# frozen_string_literal: true

require "test_helper"

class TestPathHelperComponent
  include Bali::PathHelper
end

class BaliPathHelperTest < ActiveSupport::TestCase
  def setup
    @helper = TestPathHelperComponent.new
  end

  # active_extra_path? — String prefix

  def test_active_extra_path_matches_a_string_prefix_on_a_nested_route
    assert @helper.active_extra_path?("/departments/1/merges", "/departments/1/merges/new")
  end

  def test_active_extra_path_does_not_match_an_unrelated_sibling_sub_resource
    refute @helper.active_extra_path?("/departments/1/merges", "/departments/1/source_links/new")
  end

  # active_extra_path? — avoids :starts_with over-matching

  def test_active_extra_path_avoids_starts_with_over_matching
    matcher = %r{\A/departments/\d+/(merges|source_links)}
    # A precise matcher keeps the item active on its own sub-resources...
    assert @helper.active_extra_path?(matcher, "/departments/1/merges/new")
    # ...but does NOT light up on a sibling sub-resource that a plain
    # `:starts_with "/departments"` would wrongly catch.
    refute @helper.active_extra_path?(matcher, "/departments/1/reports")
  end

  # active_extra_path? — Regexp

  def test_active_extra_path_matches_a_regexp
    assert @helper.active_extra_path?(%r{\A/departments/\d+/merges}, "/departments/42/merges/new")
  end

  def test_active_extra_path_returns_false_when_regexp_does_not_match
    refute @helper.active_extra_path?(%r{\A/departments/\d+/merges}, "/dashboard")
  end

  # active_extra_path? — Array of mixed matchers

  def test_active_extra_path_matches_any_matcher_in_an_array
    matchers = [ "/departments/1/merges", %r{/source_links} ]
    assert @helper.active_extra_path?(matchers, "/departments/1/merges/new")
    assert @helper.active_extra_path?(matchers, "/departments/1/source_links/new")
  end

  def test_active_extra_path_returns_false_when_no_array_matcher_matches
    matchers = [ "/departments/1/merges", %r{/source_links} ]
    refute @helper.active_extra_path?(matchers, "/dashboard")
  end

  # active_extra_path? — Proc / lambda

  def test_active_extra_path_calls_a_proc_with_the_current_path
    matcher = ->(current_path) { current_path.start_with?("/departments/") && current_path.include?("/merges") }
    assert @helper.active_extra_path?(matcher, "/departments/1/merges/new")
    refute @helper.active_extra_path?(matcher, "/departments/1/edit")
  end

  # active_extra_path? — normalization matches active_path? (strip query and .html)

  def test_active_extra_path_strips_query_string_before_matching
    assert @helper.active_extra_path?("/departments/1/merges", "/departments/1/merges/new?tab=details")
  end

  def test_active_extra_path_strips_trailing_html_before_matching
    assert @helper.active_extra_path?("/departments/1/merges/new", "/departments/1/merges/new.html")
  end

  # active_extra_path? — blank / nil handling

  def test_active_extra_path_returns_false_when_active_when_is_nil
    refute @helper.active_extra_path?(nil, "/departments/1/merges/new")
  end

  def test_active_extra_path_returns_false_when_active_when_is_a_blank_string
    refute @helper.active_extra_path?("", "/departments/1/merges/new")
  end

  def test_active_extra_path_returns_false_when_active_when_is_an_empty_array
    refute @helper.active_extra_path?([], "/departments/1/merges/new")
  end

  def test_active_extra_path_returns_false_when_current_path_is_nil
    refute @helper.active_extra_path?("/departments", nil)
  end

  # current_link?

  SCOPES = [ "/inbox", "/inbox?scope=team", "/inbox?scope=done" ].freeze

  def current_scopes(url)
    SCOPES.select { |href| @helper.current_link?(href, url, among: SCOPES) }
  end

  def test_current_link_tells_apart_links_that_differ_in_their_query
    assert_equal [ "/inbox?scope=team" ], current_scopes("/inbox?scope=team")
  end

  def test_current_link_ignores_a_parameter_no_link_names
    assert_equal [ "/inbox?scope=done" ], current_scopes("/inbox?scope=done&page=2")
  end

  def test_current_link_without_a_query_is_the_current_one_at_the_bare_path
    assert_equal [ "/inbox" ], current_scopes("/inbox")
  end

  def test_current_link_reads_an_escaped_query
    filters = [ "/inbox?q[kind_eq]=sync", "/inbox?q[kind_eq]=manual" ]

    assert @helper.current_link?(filters.first, "/inbox?q%5Bkind_eq%5D=sync", among: filters)
    refute @helper.current_link?(filters.last, "/inbox?q%5Bkind_eq%5D=sync", among: filters)
  end

  def test_current_link_ignores_a_parameter_named_only_by_a_link_to_another_path
    links = [ "/requests", "/mine?q[owner_id_eq]=5" ]

    assert @helper.current_link?("/requests", "/requests?q[owner_id_eq]=7", among: links)
  end

  # `anchor:` in a path helper puts the fragment after the query.
  def test_current_link_reads_the_query_before_an_anchor
    links = [ "/inbox?scope=team#list", "/inbox?scope=done#list" ]

    assert @helper.current_link?(links.first, "/inbox?scope=team", among: links)
    refute @helper.current_link?(links.last, "/inbox?scope=team", among: links)
  end

  def test_current_link_needs_the_same_path
    refute @helper.current_link?("/inbox?scope=team", "/archive?scope=team", among: SCOPES)
  end
end
