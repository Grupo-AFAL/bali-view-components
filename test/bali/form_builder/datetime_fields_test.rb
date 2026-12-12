# frozen_string_literal: true

require "test_helper"

class BaliFormBuilderDatetimeFieldsTest < FormBuilderTestCase
  # DatetimeFields::DATETIME_WRAPPER_OPTIONS

  def test_datetimefields_datetime_wrapper_options_is_frozen
    assert Bali::FormBuilder::DatetimeFields::DATETIME_WRAPPER_OPTIONS.frozen?
  end

  def test_datetimefields_datetime_wrapper_options_has_enable_time_set_to_true
    assert_equal(
      true,
      Bali::FormBuilder::DatetimeFields::DATETIME_WRAPPER_OPTIONS[:'data-datepicker-enable-time-value']
    )
  end

  # #datetime_group

  def test_datetime_group_renders_a_label_and_input_within_a_wrapper
    result = builder.datetime_group(:release_date)
    assert_html(result, ".fieldset")
  end

  def test_datetime_group_renders_a_label
    result = builder.datetime_group(:release_date)
    assert_html(result, "label.fieldset-legend", text: "Release date")
  end

  def test_datetime_group_renders_a_field_with_a_datepicker_controller
    result = builder.datetime_group(:release_date)
    assert_html(result, '.flatpickr[data-controller="datepicker"]')
  end

  def test_datetime_group_renders_a_field_with_datepicker_time_enabled
    result = builder.datetime_group(:release_date)
    assert_html(result, '.flatpickr[data-datepicker-enable-time-value="true"]')
  end

  def test_datetime_group_renders_a_field_with_datepicker_locale_value
    result = builder.datetime_group(:release_date)
    assert_html(result, '.flatpickr[data-datepicker-locale-value="en"]')
  end

  def test_datetime_group_renders_an_input
    result = builder.datetime_group(:release_date)
    assert_html(result, 'input#movie_release_date[name="movie[release_date]"]')
  end

  # The `datetime_select_group` alias this used to cover is gone rather than
  # deprecated — none of the eight host applications called it. Its removal is
  # asserted in deprecated_names_test.rb alongside the other six.

  # #datetime_field

  def test_datetime_field_renders_a_field_with_a_datepicker_controller
    result = builder.datetime_field(:release_date)
    assert_html(result, '.flatpickr[data-controller="datepicker"]')
  end

  def test_datetime_field_renders_a_field_with_datepicker_time_enabled
    result = builder.datetime_field(:release_date)
    assert_html(result, '.flatpickr[data-datepicker-enable-time-value="true"]')
  end

  def test_datetime_field_renders_a_field_with_datepicker_locale_value
    result = builder.datetime_field(:release_date)
    assert_html(result, '.flatpickr[data-datepicker-locale-value="en"]')
  end

  def test_datetime_field_renders_an_input
    result = builder.datetime_field(:release_date)
    assert_html(result, 'input#movie_release_date[name="movie[release_date]"]')
  end

  def test_datetime_field_does_not_mutate_the_passed_options_hash
    original_options = { class: "my-class" }
    options_copy = original_options.dup
    builder.datetime_field(:release_date, original_options)
    assert_equal(options_copy, original_options)
  end

  def test_datetime_field_with_existing_wrapper_options_merges_with_datetime_wrapper_options
    result = builder.datetime_field(:release_date, wrapper_options: { 'data-custom': "value" })
    assert_html(result, '.flatpickr[data-custom="value"]')
    assert_html(result, '.flatpickr[data-datepicker-enable-time-value="true"]')
  end

  # #1399: the time options reached `time_field` only, so `datetime_group :at, time_24hr: true`
  # rendered a 12-hour clock.
  def test_datetime_field_with_time_24hr_renders_the_time24hr_value
    result = builder.datetime_field(:release_date, time_24hr: true)
    assert_html(result, '.flatpickr[data-datepicker-time24hr-value="true"]')
  end

  def test_datetime_group_with_time_24hr_sets_a_24_hour_placeholder
    result = builder.datetime_group(:release_date, time_24hr: true)
    assert_html(result, 'input[placeholder="dd/mm/yyyy HH:MM"]')
  end

  def test_datetime_field_takes_every_time_option_time_field_takes
    Bali::FormBuilder::TimeFields::OPTION_TO_DATA_ATTRIBUTE.each do |option, attribute|
      result = builder.datetime_field(:release_date, option => "08:00")
      assert_html(result, %(.flatpickr[#{attribute}="08:00"]))
    end
  end

  # #datetime_group typing (allow_input) and placeholder

  def test_datetime_group_by_default_does_not_render_the_allow_input_attribute
    result = builder.datetime_group(:release_date)
    refute_html(result, "[data-datepicker-allow-input-value]")
  end

  def test_datetime_group_by_default_sets_a_numeric_placeholder
    result = builder.datetime_group(:release_date)
    assert_html(result, 'input[placeholder="dd/mm/yyyy hh:MM AM/PM"]')
  end

  def test_datetime_group_with_allow_input_false_renders_the_opt_out_attribute
    result = builder.datetime_group(:release_date, allow_input: false)
    assert_html(result, '.flatpickr[data-datepicker-allow-input-value="false"]')
  end

  def test_datetime_group_with_allow_input_false_does_not_render_a_placeholder
    result = builder.datetime_group(:release_date, allow_input: false)
    refute_html(result, "input[placeholder]")
  end

  def test_datetime_group_with_allow_input_true_renders_the_allow_input_attribute
    result = builder.datetime_group(:release_date, allow_input: true)
    assert_html(result, '.flatpickr[data-datepicker-allow-input-value="true"]')
  end

  def test_datetime_group_with_explicit_alt_format_sets_a_token_mapped_placeholder
    result = builder.datetime_group(:release_date, alt_format: "d/m/Y H:i")
    assert_html(result, 'input[placeholder="dd/mm/yyyy HH:MM"]')
  end

  def test_datetime_group_with_verbose_alt_format_sets_an_i18n_placeholder
    result = builder.datetime_group(:release_date, alt_format: "F j, Y H:i")
    assert_html(result, 'input[placeholder="e.g., December 31, 2026"]')
  end

  def test_datetime_group_with_explicit_placeholder_keeps_the_explicit_placeholder
    result = builder.datetime_group(:release_date, placeholder: "Type a date and time")
    assert_html(result, 'input[placeholder="Type a date and time"]')
  end
end
