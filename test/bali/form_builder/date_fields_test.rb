# frozen_string_literal: true

require "test_helper"

class BaliFormBuilderDateFieldsTest < FormBuilderTestCase
  # #date_group

  def test_date_group_renders_a_label_and_input_within_a_wrapper
    result = builder.date_group(:release_date)
    assert_html(result, "fieldset.fieldset")
  end

  def test_date_group_renders_a_label
    result = builder.date_group(:release_date)
    assert_html(result, "label.fieldset-legend", text: "Release date")
  end

  def test_date_group_renders_a_field_with_datepicker_controller
    result = builder.date_group(:release_date)
    assert_html(result, 'div[data-controller="datepicker"]')
  end

  def test_date_group_renders_a_field_with_datepicker_locale_value
    result = builder.date_group(:release_date)
    assert_html(result, 'div[data-datepicker-locale-value="en"]')
  end

  def test_date_group_renders_an_input
    result = builder.date_group(:release_date)
    assert_html(result, 'input#movie_release_date[name="movie[release_date]"]')
  end

  def test_date_group_with_clear_option_renders_a_clear_button
    result = builder.date_group(:release_date, clear: true)
    assert_html(result, 'button[data-action="datepicker#clear"]')
  end

  def test_date_group_with_clear_option_clear_button_has_aria_label
    result = builder.date_group(:release_date, clear: true)
    assert_html(result, 'button[aria-label="Clear date"]')
  end

  def test_date_group_with_clear_option_renders_clear_icon
    result = builder.date_group(:release_date, clear: true)
    assert_html(result, "button span.icon-component")
  end

  # Outside a `join` the button fell below the field, in a box as wide as the field.
  def test_the_clear_button_is_an_item_of_the_join_beside_the_field
    [ builder.date_group(:release_date, clear: true),
      builder.date_group(:release_date, clear: true, manual: true),
      builder.time_field(:duration, clear: true) ].each do |result|
      assert_html(result, 'div.flatpickr.join > button.join-item[data-action="datepicker#clear"]')
    end
  end

  def test_date_group_with_manual_mode_renders_a_join_wrapper
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, "div.flatpickr.join")
  end

  # A `.fieldset` inside the group's added its own padding-block: in a row of
  # fields the date's caption sat 8px above its neighbours' (#1661).
  def test_date_group_nests_no_fieldset_inside_its_own
    refute_html(builder.date_group(:release_date), "fieldset .fieldset")
    refute_html(builder.datetime_group(:release_date), "fieldset .fieldset")
    refute_html(builder.time_group(:release_date), "fieldset .fieldset")
  end

  # The messages are rows of the group, spaced like every other family's, and
  # not the wrapper's: under `manual:` that put them in the join, between the
  # input and the next-day arrow.
  def test_date_group_renders_its_messages_beside_the_wrapper
    resource.errors.add(:release_date, "is invalid")

    %i[date_group datetime_group time_group].each do |family|
      result = builder.public_send(family, :release_date, help: "Any weekday", manual: family == :date_group)

      assert_html(result, "fieldset > p#movie_release_date_error")
      assert_html(result, "fieldset > p#movie_release_date_help")
      refute_html(result, ".flatpickr p")
    end
  end

  # Outside a group there is no row to give them, and a host that hides the
  # wrapper (SimpleFilters' `hidden`) has to hide them with it.
  def test_date_field_keeps_its_messages_inside_its_wrapper
    resource.errors.add(:release_date, "is invalid")

    %i[date_field datetime_field time_field].each do |family|
      result = builder.public_send(family, :release_date, help: "Any weekday")

      assert_html(result, ".flatpickr p#movie_release_date_error")
      assert_html(result, ".flatpickr p#movie_release_date_help")
    end
  end

  def test_date_group_with_manual_mode_renders_a_previous_date_button
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, 'button[data-action="datepicker#previousDate"]')
  end

  def test_date_group_with_manual_mode_renders_a_next_date_button
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, 'button[data-action="datepicker#nextDate"]')
  end

  def test_date_group_with_manual_mode_previous_button_has_aria_label
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, 'button[aria-label="Previous date"]')
  end

  def test_date_group_with_manual_mode_next_button_has_aria_label
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, 'button[aria-label="Next date"]')
  end

  def test_date_group_with_manual_mode_buttons_have_daisyui_classes
    result = builder.date_group(:release_date, manual: true)
    assert_html(result, "button.btn.btn-ghost.join-item", count: 2)
  end

  def test_date_group_with_manual_mode_raises_on_a_range
    [ "range", :range ].each do |mode|
      error = assert_raises(ArgumentError) { builder.date_group(:release_date, manual: true, mode: mode) }

      assert_match(/manual: steps a single date/, error.message)
    end
  end

  def test_date_group_with_min_date_option_passes_min_date_to_datepicker_controller
    result = builder.date_group(:release_date, min_date: "2024-01-01")
    assert_html(result, 'div[data-datepicker-min-date-value="2024-01-01"]')
  end

  def test_date_group_with_max_date_option_passes_max_date_to_datepicker_controller
    result = builder.date_group(:release_date, max_date: "2024-12-31")
    assert_html(result, 'div[data-datepicker-max-date-value="2024-12-31"]')
  end

  def test_date_group_with_disable_weekends_option_passes_disable_weekends_to_datepicker_controller
    result = builder.date_group(:release_date, disable_weekends: true)
    assert_html(result, 'div[data-datepicker-disable-weekends-value="true"]')
  end

  def test_date_group_with_range_mode_passes_mode_to_datepicker_controller
    result = builder.date_group(:release_date, mode: "range")
    assert_html(result, 'div[data-datepicker-mode-value="range"]')
  end

  def test_date_group_with_range_mode_and_default_values_passes_default_dates_to_datepicker_controller
    result = builder.date_group(:release_date, mode: "range", value: %w[2024-01-01 2024-01-31])
    assert_html(result, "div[data-datepicker-default-dates-value]")
  end

  def test_date_group_with_a_symbol_range_mode_passes_default_dates_to_datepicker_controller
    result = builder.date_group(:release_date, mode: :range, value: %w[2024-01-01 2024-01-31])
    assert_html(result, %(div[data-datepicker-default-dates-value='["2024-01-01","2024-01-31"]']))
  end

  # Under costa-norte's fallback chain, `[:es, :en]`, a translation looked up in `fr` comes back
  # Spanish, while flatpickr writes the range in English.
  def test_date_group_with_a_range_writes_and_splits_it_as_flatpickr_does_in_that_locale
    with_a_host_locale(:fr, chain: %i[es en]) do
      range = builder.date_group(:release_date, mode: "range", value: Date.new(2026, 1, 1)..Date.new(2026, 3, 31))
      text = builder.date_group(:release_date, mode: "range", value: "2026-01-01 to 2026-03-31")

      assert_html(range, 'input[value="2026-01-01 to 2026-03-31"]')
      assert_html(text, %(div[data-datepicker-default-dates-value='["2026-01-01","2026-03-31"]']))
    end
  end

  # Both spellings would render, and a parser keeps the first.
  def test_an_option_replaces_the_same_attribute_written_in_wrapper_options
    result = builder.date_field(:release_date, min_date: "2026-01-01",
                                               wrapper_options: { "data-datepicker-min-date-value": "2025-01-01" })
    assert_html(result, '.flatpickr[data-datepicker-min-date-value="2026-01-01"]')
    assert_equal 1, result.scan("data-datepicker-min-date-value").size

    result = builder.datetime_field(:release_date, time_24hr: true,
                                                   wrapper_options: { "data-datepicker-time24hr-value": false })
    assert_html(result, '.flatpickr[data-datepicker-time24hr-value="true"]')
    assert_equal 1, result.scan("data-datepicker-time24hr-value").size
  end

  # Counted in the markup: two writers of the same key render the attribute twice, and a parser
  # keeps the first one without a word.
  def test_every_date_family_passes_default_date_to_datepicker_controller_once
    %i[date_field datetime_field time_field].each do |helper|
      result = builder.public_send(helper, :release_date, default_date: "2026-01-01")

      assert_html(result, '.flatpickr[data-datepicker-default-date-value="2026-01-01"]')
      assert_equal 1, result.scan("data-datepicker-default-date-value").size, helper
    end
  end

  # flatpickr reads `defaultDate` before the input's value, so a default on a field that holds a
  # date would replace it: on an edit form, the saved one.
  def test_every_date_family_keeps_a_saved_date_over_default_date
    saved = movie_form_builder(Movie.new(release_date: Date.new(2026, 3, 9)))

    %i[date_field datetime_field time_field].each do |helper|
      result = saved.public_send(helper, :release_date, default_date: "2026-01-01")

      assert_html(result, 'input[name="movie[release_date]"][value]')
      refute_html(result, "[data-datepicker-default-date-value]")
    end
  end

  def test_date_group_with_period_option_passes_period_to_datepicker_controller
    result = builder.date_group(:release_date, period: "day")
    assert_html(result, 'div[data-datepicker-period-value="day"]')
  end

  WRAPPED = {
    "date_group with manual:" => [ ->(b, o) { b.date_group(:release_date, manual: true, **o) },
                                   %w[flatpickr join custom-wrapper] ],
    "datetime_group" => [ ->(b, o) { b.datetime_group(:release_date, **o) }, %w[flatpickr custom-wrapper] ],
    "time_field" => [ ->(b, o) { b.time_field(:duration, **o) }, %w[flatpickr custom-wrapper] ],
    # A String key rendered a second `class` attribute, and a parser keeps the first.
    "date_group with a String key" => [ ->(b, _) { b.date_group(:release_date, wrapper_options: { "class" => "custom-wrapper" }) },
                                        %w[flatpickr custom-wrapper] ]
  }.freeze

  def test_a_class_in_wrapper_options_is_added_to_the_wrappers_own
    lost = WRAPPED.filter_map do |name, (render, expected)|
      wrapper = Nokogiri::HTML5.fragment(render.call(builder, { wrapper_options: { class: "custom-wrapper" } }).to_s)
                               .at_css('[data-controller="datepicker"]')
      classes = wrapper["class"].split
      "#{name}: #{classes.inspect}" unless (expected - classes).empty?
    end

    assert_empty lost, "Wrappers that lost a class:\n#{lost.join("\n")}"
  end

  def test_date_group_with_wrapper_options_data_keeps_the_datepicker_data
    result = builder.date_group(:release_date, wrapper_options: { data: { foo: "bar" } })
    assert_html(result, 'div[data-foo="bar"][data-controller="datepicker"][data-datepicker-locale-value="en"]')
  end

  # #date_group typing (allow_input) and placeholder

  def test_date_group_by_default_does_not_render_the_allow_input_attribute
    # Typing is enabled by the controller default, so no attribute is emitted.
    result = builder.date_group(:release_date)
    refute_html(result, "[data-datepicker-allow-input-value]")
  end

  def test_date_group_by_default_sets_a_numeric_placeholder
    result = builder.date_group(:release_date)
    assert_html(result, 'input[placeholder="dd/mm/yyyy"]')
  end

  def test_date_group_with_allow_input_false_renders_the_opt_out_attribute
    result = builder.date_group(:release_date, allow_input: false)
    assert_html(result, 'div[data-datepicker-allow-input-value="false"]')
  end

  def test_date_group_with_allow_input_false_does_not_render_a_placeholder
    result = builder.date_group(:release_date, allow_input: false)
    refute_html(result, "input[placeholder]")
  end

  def test_date_group_with_allow_input_true_renders_the_allow_input_attribute
    result = builder.date_group(:release_date, allow_input: true)
    assert_html(result, 'div[data-datepicker-allow-input-value="true"]')
  end

  def test_date_group_with_explicit_alt_format_sets_a_token_mapped_placeholder
    result = builder.date_group(:release_date, alt_format: "Y-m-d")
    assert_html(result, 'input[placeholder="yyyy-mm-dd"]')
  end

  def test_date_group_with_verbose_alt_format_sets_an_i18n_placeholder
    result = builder.date_group(:release_date, alt_format: "F j, Y")
    assert_html(result, 'input[placeholder="e.g., December 31, 2026"]')
  end

  def test_date_group_with_verbose_alt_format_supports_spanish_locale
    I18n.with_locale(:es) do
      result = builder.date_group(:release_date, alt_format: "F j, Y")
      assert_html(result, 'input[placeholder="ej. diciembre 31, 2026"]')
    end
  end

  # The hint is in the app's language: «yyyy» in a Spanish app was English (#1624).
  def test_date_group_in_spanish_writes_the_year_hint_in_spanish
    I18n.with_locale(:es) do
      assert_html(builder.date_group(:release_date), 'input[placeholder="dd/mm/aaaa"]')
    end
  end

  # Only the year differs: centinela-web (`default_locale :es`) asserts «HH:MM» on its
  # five `time_group … time_24hr: true` (route_schedules_controller_test.rb:173-175,
  # shift_schedules_controller_test.rb:108-109), and `H` and `h` are separate keys.
  def test_datetime_group_in_spanish_keeps_the_time_hint
    I18n.with_locale(:es) do
      assert_html(builder.time_group(:release_date, time_24hr: true), 'input[placeholder="HH:MM"]')
      assert_html(builder.datetime_group(:release_date, time_24hr: true), 'input[placeholder="dd/mm/aaaa HH:MM"]')
      assert_html(builder.datetime_group(:release_date), 'input[placeholder="dd/mm/aaaa hh:MM AM/PM"]')
    end
  end

  def test_date_group_copies_a_format_letter_with_no_hint
    result = builder.date_group(:release_date, alt_format: "D d/m/y")
    assert_html(result, 'input[placeholder="D dd/mm/y"]')
  end

  # The dummy falls back to English on its own; an app without fallbacks did not.
  def test_date_group_takes_the_english_hint_for_a_letter_its_locale_lacks
    fallbacks = I18n.fallbacks
    I18n.fallbacks = I18n::Locale::Fallbacks.new
    I18n.backend.store_translations(:es, bali_view: { form_builder: { date_fields: { placeholder_tokens: { Y: nil } } } })

    I18n.with_locale(:es) do
      assert_html(builder.date_group(:release_date), 'input[placeholder="dd/mm/yyyy"]')
    end
  ensure
    I18n.fallbacks = fallbacks
    I18n.reload!
  end

  # A host's regional locale that overrides one hint takes the others from its own language
  # through the fallback chain, not from English.
  def test_date_group_takes_a_hint_a_regional_locale_lacks_from_its_language
    available = I18n.available_locales
    fallbacks = I18n.fallbacks
    I18n.available_locales = available + [ :"es-MX" ]
    I18n.fallbacks = I18n::Locale::Fallbacks.new(:en)
    I18n.backend.store_translations(:"es-MX", bali_view: { form_builder: { date_fields: { placeholder_tokens: { d: "DD" } } } })

    I18n.with_locale(:"es-MX") do
      assert_html(builder.date_group(:release_date), 'input[placeholder="DD/mm/aaaa"]')
    end
  ensure
    I18n.available_locales = available
    I18n.fallbacks = fallbacks
    I18n.reload!
  end

  def test_date_group_with_explicit_placeholder_keeps_the_explicit_placeholder
    result = builder.date_group(:release_date, placeholder: "Type a date")
    assert_html(result, 'input[placeholder="Type a date"]')
  end

  # #month_group

  def test_month_group_renders_a_fieldset_wrapper
    result = builder.month_group(:release_date)
    assert_html(result, "fieldset.fieldset")
  end

  def test_month_group_renders_a_month_input
    result = builder.month_group(:release_date)
    assert_html(result, 'input[type="month"]')
  end

  # #month_field

  def test_month_field_renders_a_month_input
    result = builder.month_field(:release_date)
    assert_html(result, 'input[type="month"]')
  end

  def test_month_field_applies_daisyui_input_classes
    result = builder.month_field(:release_date)
    assert_html(result, "input.input")
  end

  # constants

  def test_constants_defines_wrapper_class
    assert_equal("flatpickr", Bali::FormBuilder::SharedDateUtils::WRAPPER_CLASS)
  end

  def test_constants_defines_button_class
    assert_equal("btn btn-ghost", Bali::FormBuilder::SharedDateUtils::BUTTON_CLASS)
  end

  def test_constants_defines_join_item_class
    assert_equal("join-item", Bali::FormBuilder::SharedDateUtils::JOIN_ITEM_CLASS)
  end

  def test_constants_freezes_wrapper_class
    assert Bali::FormBuilder::SharedDateUtils::WRAPPER_CLASS.frozen?
  end

  def test_constants_freezes_button_class
    assert Bali::FormBuilder::SharedDateUtils::BUTTON_CLASS.frozen?
  end
end
