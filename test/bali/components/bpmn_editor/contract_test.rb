# frozen_string_literal: true

require "test_helper"

# Lists Ruby validates and the island reads: each one is written on both
# sides, each side naming the other, and this test keeps them equal. It reads
# the JavaScript source, so a constant renamed there fails here.
class BaliBpmnEditorContractTest < ActiveSupport::TestCase
  ROOT = Bali::Engine.root.join("app/components/bali/bpmn_editor")

  def js_list(file, constant)
    source = ROOT.join(file).read
    body = source[/export const #{constant} = \[([^\]]*)\]/m, 1] or flunk "#{constant} not found in #{file}"
    body.scan(/'([^']+)'/).flatten
  end

  # Component#i18n_table_tag writes the strings table once per render;
  # islandStrings (i18n.js) finds it by the same attribute, and index.js reads
  # the key the editors carry.
  def test_the_strings_table_is_found_by_the_attribute_ruby_writes
    html = ApplicationController.render(Bali::BpmnEditor::Component.new(data: {}), layout: false)
    attribute = html[/<script type="application\/json" (data-[\w-]+)="\h{16}"/, 1] or flunk "no strings table in #{html[0, 200]}"

    assert_includes ROOT.join("i18n.js").read, %([#{attribute}="${key}"])
    assert_match(/data-bpmn-editor-i18n-key-value="\h{16}"/, html)
    assert_match(/^\s+i18nKey: \{ type: String/, ROOT.join("index.js").read)
  end

  # `full_page:`: the island finds «Exit» and the status slots in the
  # header Ruby renders, by the attributes both sides name.
  def test_the_page_header_is_found_by_the_attributes_ruby_writes
    component = Bali::BpmnEditor::Component
    html = ApplicationController.render(component.new(data: {}, full_page: { title: "Flow", close_url: "/flows" }), layout: false)
    source = ROOT.join("hooks/usePageExit.js").read

    assert_includes html, %(#{component::PAGE_EXIT_ATTRIBUTE}="")
    assert_includes html, %(#{component::PAGE_SAVE_STATUS_ATTRIBUTE}="")
    assert_includes html, %(#{component::PAGE_STATUS_ATTRIBUTE}="")
    assert_includes source, %(export const PAGE_EXIT_SELECTOR = '[#{component::PAGE_EXIT_ATTRIBUTE}]')
    assert_includes source, %(export const PAGE_SAVE_STATUS_SELECTOR = '[#{component::PAGE_SAVE_STATUS_ATTRIBUTE}]')
    assert_includes source, %(export const PAGE_STATUS_SELECTOR = '[#{component::PAGE_STATUS_ATTRIBUTE}]')
    assert_match(/data-bpmn-editor-full-page-value="true"/, html)
    assert_match(/^\s+fullPage: \{ type: Boolean, default: false \}/, ROOT.join("index.js").read)
  end

  # `review: { compare_bar: }` (Component#review_compare_bar), read by CompareView.
  def test_compare_bar_keys
    assert_equal Bali::BpmnEditor::Component::COMPARE_BAR_KEYS.map(&:to_s), js_list("chrome/CompareView.jsx", "COMPARE_BAR_KEYS")
  end

  # Ruby writes `bordered` only when false; the island's default is the frame.
  def test_bordered_defaults_to_the_frame_on_both_sides
    html = ApplicationController.render(Bali::BpmnEditor::Component.new(data: {}, bordered: false), layout: false)

    assert_includes html, %(data-bpmn-editor-bordered-value="false")
    assert_match(/^\s+bordered: \{ type: Boolean, default: true \}/, ROOT.join("index.js").read)
    assert_includes ROOT.join("BpmnEditor.jsx").read, "fullPage = false, bordered = true"
  end

  def test_edge_types
    assert_equal Bali::BpmnEditor::Data::EDGE_TYPES, js_list("model/catalog.js", "EDGE_TYPES")
  end

  def test_label_positions_and_orientations
    assert_equal Bali::BpmnEditor::Data::LABEL_POSITIONS, js_list("model/labels.js", "LABEL_POSITIONS")
    assert_equal Bali::BpmnEditor::Data::LABEL_ORIENTATIONS, js_list("model/labels.js", "LABEL_ORIENTATIONS")
  end

  def test_navigable_schemes
    assert_equal Bali::BpmnEditor::Data::NAVIGABLE_SCHEMES, js_list("model/urls.js", "NAVIGABLE_SCHEMES")
  end

  def test_lane_kinds
    assert_equal Bali::BpmnEditor::Data::LANE_KINDS, js_list("model/document.js", "LANE_KINDS")
  end

  def test_field_types
    assert_equal Bali::BpmnEditor::Component::FIELD_TYPES, js_list("chrome/PropertiesPanel.jsx", "FIELD_TYPES")
  end

  def test_controls_and_their_defaults
    body = ROOT.join("BpmnEditor.jsx").read[/export const CONTROLS = \{([^}]*)\}/m, 1] or flunk "CONTROLS not found in BpmnEditor.jsx"
    js = body.scan(/(\w+): (true|false)/).to_h { |key, shown| [ key.to_sym, shown == "true" ] }

    assert_equal Bali::BpmnEditor::Component::CONTROLS, js
    assert_match(/^\s+controls: \{ type: Object, default: \{\} \}/, ROOT.join("index.js").read)
  end

  def test_the_title_values
    index = ROOT.join("index.js").read
    assert_includes index, "title: { type: String"
    assert_includes index, "titleBadge: { type: String"
    assert_includes ROOT.join("component.rb").read, "Island value `title` in index.js"
  end

  def test_orientations
    assert_equal Bali::BpmnEditor::Data::ORIENTATIONS, js_list("model/geometry.js", "ORIENTATIONS")
  end

  def test_activity_shapes
    assert_equal Bali::BpmnEditor::Data::ACTIVITY_SHAPES, js_list("model/geometry.js", "ACTIVITY_SHAPES")
  end

  def test_legend_swatches
    assert_equal Bali::BpmnEditor::Component::LEGEND_SWATCHES, js_list("chrome/Legend.jsx", "LEGEND_SWATCHES")
  end

  def test_layouts
    assert_equal Bali::BpmnEditor::Component::LAYOUTS.map(&:to_s), js_list("model/layout.js", "LAYOUTS")
  end

  def test_the_default_page_is_the_islands_letter
    letter = ROOT.join("model/page.js").read[/export const LETTER = \{([^}]*)\}/, 1] or flunk "LETTER not found in page.js"
    js = letter.scan(/(\w+): ('[^']*'|[\d.]+)/).to_h { |key, value| [ key.to_sym, value.start_with?("'") ? value.delete("'") : value.to_f ] }

    assert_equal Bali::BpmnEditor::Component::DEFAULT_PAGE.transform_values { |v| v.is_a?(Numeric) ? v.to_f : v }, js
  end

  # The rule options are the keys the rules read through ctx.option / ruleOption.
  def test_rule_options
    read = Dir[ROOT.join("model/**/*.js")].flat_map do |file|
      File.read(file).scan(/(?:\.option\(|ruleOption\(\w+, )'(\w+)'/).flatten
    end

    assert_equal Bali::BpmnEditor::Component::RULE_OPTIONS.map(&:to_s).sort, read.uniq.sort
  end

  def test_compare_matches
    assert_equal Bali::BpmnEditor::Component::COMPARE_MATCHES.map(&:to_s), js_list("model/diff.js", "COMPARE_MATCHES")
  end

  # `compare_open: true` crosses as "true" and the island picks its default view.
  def test_compare_modes
    assert_equal Bali::BpmnEditor::Component::COMPARE_MODES.map(&:to_s), js_list("model/compare.js", "COMPARE_MODES")
    assert_match(/compareOpen: \{ type: String, default: '' \}/, ROOT.join("index.js").read)
    assert_match(/compareIndex: \{ type: Number, default: 0 \}/, ROOT.join("index.js").read)
    assert_match(/if \(value === true \|\| value === 'true'\) return DEFAULT_COMPARE_MODE/, ROOT.join("model/compare.js").read)
  end

  # The comparison's events, with the detail the guide documents for each.
  def test_compare_events
    guide = Bali::Engine.root.join("docs/api/bpmn-editor.md").read

    assert_match(/'bali-bpmn:compare': \(event\) => \{ if \(onCompare\) onCompare\(event\.detail\) \}/, ROOT.join("model/hostEvents.js").read)
    assert_match(/requestedComparison \(current, detail, count\)[\s\S]*detail\.index[\s\S]*detail\.mode/, ROOT.join("model/compare.js").read)
    assert_includes guide, "`bali-bpmn:compare` (`{ index, mode }`"
    assert_match(/emit\('compare-change', \{ open: [^,]+, index: [^,]+, mode: [^}]+\}\)/, ROOT.join("BpmnEditor.jsx").read)
    assert_includes guide, "| `bali-bpmn:compare-change` | `{ open, index, mode }`"
  end

  # What the controller keeps before the island listens is what the island handles.
  def test_the_queued_host_events_are_listened_for
    queued = js_list("hostEventQueue.js", "QUEUED_HOST_EVENTS")
    hook = ROOT.join("model/hostEvents.js").read

    assert_equal %w[bali-bpmn:select bali-bpmn:badges bali-bpmn:compare bali-bpmn:export], queued
    queued.each { |name| assert_includes hook, "'#{name}': " }
    assert_match(/takeHostEvents: this\.hostEvents\.take/, ROOT.join("index.js").read)
    assert_includes Bali::Engine.root.join("docs/api/bpmn-editor.md").read, "| `bali-bpmn:ready` | `{}`"
  end

  def test_wheel_zooms
    assert_equal Bali::BpmnEditor::Component::WHEEL_ZOOMS, js_list("BpmnEditor.jsx", "WHEEL_ZOOMS")
    assert_match(/wheelZoom: \{ type: String, default: 'auto' \}/, ROOT.join("index.js").read)
  end

  def test_the_badge_toggle_label_has_one_limit
    assert_equal Bali::BpmnEditor::Component::BADGE_TOGGLE_MAX,
                 ROOT.join("chrome/BadgeSwitch.jsx").read[/export const BADGE_TOGGLE_MAX = (\d+)/, 1].to_i
    assert_match(/badgeToggleLabel: \{ type: String, default: '' \}/, ROOT.join("index.js").read)
  end

  def test_chromes
    assert_equal Bali::BpmnEditor::Component::CHROMES.map(&:to_s), js_list("BpmnEditor.jsx", "CHROMES")
  end

  def test_appearance
    source = ROOT.join("model/appearance.js").read

    assert_equal Bali::BpmnEditor::Data::APPEARANCE_COLLECTIONS.map(&:to_s), js_list("model/appearance.js", "APPEARANCE_COLLECTIONS")
    assert_equal Bali::BpmnEditor::Data::APPEARANCE_KEYS.map(&:to_s), js_list("model/appearance.js", "APPEARANCE_KEYS")
    assert_equal Bali::BpmnEditor::Data::BADGE_MAX, source[/export const BADGE_MAX = (\d+)/, 1].to_i
  end

  def test_the_default_min_zoom_is_the_fits_floor
    floor = ROOT.join("canvas/fit.js").read[/export const MIN_FIT_ZOOM = ([\d.]+)/, 1] or flunk "MIN_FIT_ZOOM not found in fit.js"
    controller = ROOT.join("index.js").read[/minZoom: \{ type: Number, default: ([\d.]+) \}/, 1] or flunk "minZoom not found in index.js"

    assert_equal Bali::BpmnEditor::Component::DEFAULT_MIN_ZOOM, floor.to_f
    assert_equal Bali::BpmnEditor::Component::DEFAULT_MIN_ZOOM, controller.to_f
  end

  # `badges:` and `badge_toggle:` cross only when false (component_test pins
  # that), so the island's own defaults have to be true, as Ruby's are.
  def test_badges_default_to_shown_on_both_sides
    source = ROOT.join("index.js").read
    ruby = Bali::BpmnEditor::Component.instance_method(:initialize).parameters

    assert_match(/badges: \{ type: Boolean, default: true \}/, source)
    assert_match(/badgeToggle: \{ type: Boolean, default: true \}/, source)
    assert_match(/badges = true, badgeToggle = true/, ROOT.join("BpmnEditor.jsx").read)
    assert_includes ruby, [ :key, :badges ]
    assert_includes ruby, [ :key, :badge_toggle ]
  end

  # `rules: false` travels as the `validate` value (a Stimulus Object value
  # reads only objects) and the controller turns it back into `rules: false`.
  def test_rules_false_crosses_as_the_validate_value
    source = ROOT.join("index.js").read

    assert_match(/validate: \{ type: Boolean, default: true \}/, source)
    assert_match(/if \(validate === false\) return false/, source)
    assert_match(/if \(config === false\) return false/, ROOT.join("model/rules/engine.js").read)
  end

  # `rules: :structure` arrives as { profile: "structure" } and the controller
  # hands the island the profile's name, which the engine reads.
  def test_rule_profiles
    assert_equal Bali::BpmnEditor::Component::RULE_PROFILES.map(&:to_s), js_list("model/rules/engine.js", "RULE_PROFILES")
    assert_equal Bali::BpmnEditor::Component::STRUCTURE_PROFILE, js_list("model/rules/engine.js", "STRUCTURE_PROFILE")
    assert_match(/if \(rules && rules\.profile\) return String\(rules\.profile\)/, ROOT.join("index.js").read)
  end

  # The field limits Component#field_limits! validates are the keys the island reads.
  def test_field_limits
    input = ROOT.join("chrome/FieldInput.jsx").read

    assert_includes input, "MAXLENGTH_TYPES / RANGE_TYPES"
    assert_equal Bali::BpmnEditor::Component::MAXLENGTH_TYPES.size, input.scan("maxLength={field.maxlength}").size
    assert_equal Bali::BpmnEditor::Component::RANGE_TYPES.size, input.scan("min={field.min} max={field.max}").size
    assert_includes ROOT.join("chrome/PropertiesPanel.jsx").read, "maxLength={documentationField && documentationField.maxlength}"
    assert_includes ROOT.join("BpmnEditor.jsx").read, "documentationField={fields && fields.documentation}"
  end
end
