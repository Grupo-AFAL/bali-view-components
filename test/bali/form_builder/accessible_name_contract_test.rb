# frozen_string_literal: true

require "test_helper"

# The accessibility contract every `*_group` owes its caller:
#
#   1. the caption names the control — a `<label for>` reaching an id that is
#      really in the document, or a `<legend>` over a group whose controls carry
#      names of their own;
#   2. nothing in the group repeats an id, not even when a second form for the
#      same model sits on the same page;
#   3. a field with an error says so on the control (`aria-invalid`) and points
#      `aria-describedby` at ids that exist.
#
# Swept over every family rather than sampled, because the whole point of
# deriving ids from `field_id` in one place is that no family can opt out.
class BaliFormBuilderAccessibleNameContractTest < FormBuilderTestCase
  # Every group helper, and how the control inside it is expected to get its
  # name. Four legitimate shapes, spelled out rather than inferred:
  #
  #   "an_id"          a `<label for>` reaching that id, which must be in the
  #                    document — the ~18 families wrapping one labelable control;
  #   { labelled_by: "an_id" }
  #                    that same `<label for>`, plus an `aria-labelledby` on the
  #                    control naming the caption: for a widget that hides the
  #                    control and draws its own, copying only that attribute
  #                    across. With the `for` alone SlimSelect's combobox read out
  #                    "Combobox" (#1253); the `for` stays, its click opens the list;
  #   :legend          a `<legend>` over a group whose several controls carry
  #                    names of their own, or a widget no `for` can reach;
  #   :wrapping_label  the control sits inside a `<label>` that contributes text,
  #                    so the implicit association names it. This is how a
  #                    checkbox and a toggle are normally labelled, and it is
  #                    why those two render no `<legend>` unless asked: a second
  #                    caption does not replace the name, it concatenates with
  #                    it, and the control read out "Indie Indie".
  GROUPS = {
    "text_group" => [ ->(b) { b.text_group(:name) }, "movie_name" ],
    "email_group" => [ ->(b) { b.email_group(:name) }, "movie_name" ],
    "url_group" => [ ->(b) { b.url_group(:name) }, "movie_name" ],
    "password_group" => [ ->(b) { b.password_group(:name) }, "movie_name" ],
    "number_group" => [ ->(b) { b.number_group(:budget) }, "movie_budget" ],
    "month_group" => [ ->(b) { b.month_group(:release_date) }, "movie_release_date" ],
    "text_area_group" => [ ->(b) { b.text_area_group(:synopsis) }, "movie_synopsis" ],
    "date_group" => [ ->(b) { b.date_group(:release_date) }, "movie_release_date" ],
    "datetime_group" => [ ->(b) { b.datetime_group(:release_date) },
                               "movie_release_date" ],
    "time_group" => [ ->(b) { b.time_group(:duration) }, "movie_duration" ],
    "currency_group" => [ ->(b) { b.currency_group(:budget) }, "movie_budget" ],
    "percentage_group" => [ ->(b) { b.percentage_group(:budget) }, "movie_budget" ],
    "search_group" => [ ->(b) { b.search_group(:name) }, "movie_name" ],
    "step_number_group" => [ ->(b) { b.step_number_group(:duration) },
                                  "movie_duration" ],
    "file_group" => [ ->(b) { b.file_group(:name) }, "movie_name" ],
    "select_group" => [ ->(b) { b.select_group(:status, [ %w[One 1] ]) }, "movie_status" ],
    "slim_select_group" => [ ->(b) { b.slim_select_group(:status, [ %w[One 1] ]) },
                            { labelled_by: "movie_status" } ],
    "time_zone_select_group" => [ ->(b) { b.time_zone_select_group(:name) }, "movie_name" ],
    "time_period_group" => [ ->(b) { b.time_period_group(:release_date, [ %w[T t] ]) },
                                  "movie_release_date_period" ],
    "range_group" => [ ->(b) { b.range_group(:rating) }, "movie_rating" ],
    "boolean_group" => [ ->(b) { b.boolean_group(:indie) }, :wrapping_label ],
    "switch_group" => [ ->(b) { b.switch_group(:indie) }, :wrapping_label ],
    "radio_group" => [ ->(b) { b.radio_group(:status, [ %w[One 1] ]) }, :legend ],
    "radio_buttons_group" => [ ->(b) { b.radio_buttons_group(:status, { a: [ %w[One 1] ] }) },
                              :legend ],
    "coordinates_polygon_group" => [ ->(b) { b.coordinates_polygon_group(:name) }, :legend ],
    "block_editor_group" => [ ->(b) { b.block_editor_group(:synopsis) }, :legend ],
    "rich_text_area_group" => [ ->(b) { b.rich_text_area_group(:synopsis) }, :legend ],
    "recurrent_event_rule_group" => [ ->(b) { b.recurrent_event_rule_group(:rule) },
                                           :legend ]
  }.freeze

  # Families that render the error and help paragraphs on a control able to carry
  # the aria pair. Left out: the composites, whose control is a hidden field or a
  # client-side widget.
  DESCRIBED = {
    "text_group" => ->(b, o) { b.text_group(:name, **o) },
    "text_area_group" => ->(b, o) { b.text_area_group(:name, **o) },
    "select_group" => ->(b, o) { b.select_group(:name, [], html: o) },
    "slim_select_group" => ->(b, o) { b.slim_select_group(:name, [], html: o) },
    "time_zone_select_group" => ->(b, o) { b.time_zone_select_group(:name, nil, html: o) },
    "boolean_group" => ->(b, o) { b.boolean_group(:name, **o) },
    "switch_group" => ->(b, o) { b.switch_group(:name, **o) },
    "radio_group" => ->(b, o) { b.radio_group(:name, [ %w[One 1] ], **o) },
    "range_group" => ->(b, o) { b.range_group(:name, **o) }
  }.freeze

  # The families that take `input_id:`, each told what it is called and where.
  LISTABLE = {
    "text_group" => ->(b, o) { b.text_group(:name, **o) },
    "email_group" => ->(b, o) { b.email_group(:name, **o) },
    "url_group" => ->(b, o) { b.url_group(:name, **o) },
    "password_group" => ->(b, o) { b.password_group(:name, **o) },
    "number_group" => ->(b, o) { b.number_group(:budget, **o) },
    "month_group" => ->(b, o) { b.month_group(:release_date, **o) },
    "text_area_group" => ->(b, o) { b.text_area_group(:synopsis, **o) },
    "date_group" => ->(b, o) { b.date_group(:release_date, **o) },
    "datetime_group" => ->(b, o) { b.datetime_group(:release_date, **o) },
    "time_group" => ->(b, o) { b.time_group(:duration, **o) },
    "file_group" => ->(b, o) { b.file_group(:name, **o) },
    "search_group" => ->(b, o) { b.search_group(:name, **o) },
    "currency_group" => ->(b, o) { b.currency_group(:budget, **o) },
    "percentage_group" => ->(b, o) { b.percentage_group(:budget, **o) },
    "numeric_group" => ->(b, o) { b.numeric_group(:budget, **o) },
    "step_number_group" => ->(b, o) { b.step_number_group(:duration, **o) },
    "range_group" => ->(b, o) { b.range_group(:rating, **o) },
    "boolean_group" => ->(b, o) { b.boolean_group(:indie, **o) },
    "switch_group" => ->(b, o) { b.switch_group(:indie, **o) },
    "select_group" => ->(b, o) { b.select_group(:status, [ %w[One 1] ], **o) },
    "slim_select_group" => ->(b, o) { b.slim_select_group(:status, [ %w[One 1] ], **o) },
    "time_zone_select_group" => ->(b, o) { b.time_zone_select_group(:name, **o) },
    "rich_text_area_group" => ->(b, o) { b.rich_text_area_group(:synopsis, **o) }
  }.freeze

  # A list of rows that repeats one attribute with no `fields_for` index tells its
  # rows apart by `input_id:` alone. The fieldset, the caption and the two messages
  # took their ids from the attribute, so every row repeated them, and the second
  # row's `aria-describedby` named the first row's error (#1627).
  def test_rows_told_apart_by_input_id_share_no_id_and_point_at_their_own
    broken = LISTABLE.filter_map do |name, render|
      rows = %w[0 1].map do |n|
        render.call(errored_on_every_attribute_builder,
                    { input_id: "row_#{n}", input_name: "rows[#{n}][value]", label: "Value", help: "Help" }).to_s
      end
      repeated = rows.flat_map { |html| element_ids(html) }.tally.select { |_, count| count > 1 }.keys
      next "#{name}: repeats #{repeated.inspect}" if repeated.any?

      dangling = rows.flat_map { |html| dangling_references(fragment(html)) }
      "#{name}: points outside its own row at #{dangling.inspect}" if dangling.any?
    end

    assert_empty broken, "Rows of a list that are not told apart:\n#{broken.join("\n")}"
  end

  def test_every_group_caption_reaches_the_control_it_names
    unnamed = GROUPS.filter_map do |name, (render, expectation)|
      document = fragment(render.call(builder))

      case expectation
      when :wrapping_label then resolve_wrapping_label(name, document)
      when :legend then resolve_legend(name, document)
      when Hash then resolve_labelled_by(name, document, expectation[:labelled_by])
      else resolve_label_for(name, document, expectation)
      end
    end

    assert_empty unnamed, "Controls left without an accessible name:\n#{unnamed.join("\n")}"
  end

  # The check that keeps `:wrapping_label` honest. Drop the inline caption and
  # the checkbox has no name from anywhere, which is exactly the state the
  # contract exists to catch — so assert that the shape fails when the text is
  # gone, not merely that it passes when the text is there.
  def test_a_checkbox_with_no_inline_caption_and_no_legend_is_reported_as_unnamed
    document = fragment(builder.boolean_group(:indie, text: false))

    refute_nil resolve_wrapping_label("boolean_group", document),
               "A checkbox with neither an inline caption nor a legend has no accessible " \
               "name, and the contract has to say so"
  end

  # The case no preview covers and the one that breaks today: the same model
  # rendered twice on a page. Rails keeps the two apart through the index, and
  # every id Bali derives has to follow it rather than being rebuilt by hand.
  def test_two_forms_for_the_same_model_on_one_page_share_no_id
    first = indexed_builder(1)
    second = indexed_builder(2)

    duplicates = GROUPS.filter_map do |name, (render, _)|
      ids = element_ids(render.call(first)) + element_ids(render.call(second))
      repeated = ids.tally.select { |_, count| count > 1 }.keys

      "#{name}: #{repeated.inspect}" if repeated.any?
    end

    assert_empty duplicates,
                 "Ids repeated across two forms for the same model:\n#{duplicates.join("\n")}"
  end

  def test_a_single_group_never_repeats_an_id
    duplicates = GROUPS.filter_map do |name, (render, _)|
      ids = element_ids(render.call(builder))
      repeated = ids.tally.select { |_, count| count > 1 }.keys

      "#{name}: #{repeated.inspect}" if repeated.any?
    end

    assert_empty duplicates, "Ids repeated inside one group:\n#{duplicates.join("\n")}"
  end

  def test_an_invalid_field_says_so_on_the_control_and_describes_it
    invalid = DESCRIBED.filter_map do |name, render|
      document = fragment(render.call(errored_builder, help: "Keep it short"))
      control = document.at_css("[aria-invalid]")

      next "#{name}: nothing carries aria-invalid" if control.nil?
      next "#{name}: aria-invalid=#{control["aria-invalid"].inspect}" \
        if control["aria-invalid"] != "true"

      described = control["aria-describedby"].to_s.split
      next "#{name}: no aria-describedby" if described.empty?

      dangling = described.reject { |id| document.at_css("##{CSS.escape_id(id)}") }
      next "#{name}: aria-describedby names ids nothing emits: #{dangling.inspect}" if dangling.any?
      next "#{name}: the error paragraph is not among them" unless described.include?("movie_name_error")
      next "#{name}: the help paragraph is not among them" unless described.include?("movie_name_help")

      nil
    end

    assert_empty invalid, "Fields whose error is not announced:\n#{invalid.join("\n")}"
  end

  def test_a_valid_field_carries_neither_aria_invalid_nor_a_dangling_description
    leaked = DESCRIBED.filter_map do |name, render|
      document = fragment(render.call(builder, {}))

      next "#{name}: aria-invalid on a field with no error" if document.at_css("[aria-invalid]")
      next "#{name}: aria-describedby with no paragraph to name" if document.at_css("[aria-describedby]")

      nil
    end

    assert_empty leaked, "Fields describing paragraphs that are not there:\n#{leaked.join("\n")}"
  end

  private

  # Capybara's own escaping is not available on a Nokogiri fragment, and these
  # ids can carry the brackets Rails derives from a bracketed method name.
  module CSS
    def self.escape_id(id)
      id.gsub(/([^a-zA-Z0-9_-])/) { "\\#{Regexp.last_match(1)}" }
    end
  end

  def caption_in(document)
    document.at_css("label.fieldset-legend, legend.fieldset-legend")
  end

  def resolve_legend(name, document)
    caption = caption_in(document)

    return "#{name}: no caption at all" if caption.nil?
    return "#{name}: expected a <legend> for a multi-control group" if caption.name != "legend"

    nil
  end

  def resolve_label_for(name, document, control_id)
    caption = caption_in(document)

    return "#{name}: no caption at all" if caption.nil?
    return "#{name}: caption is a <legend>, so it names nothing" if caption.name == "legend"
    return "#{name}: for=#{caption["for"].inspect} but the id is #{control_id.inspect}" \
      if caption["for"] != control_id
    return "#{name}: for points at #{control_id.inspect}, which nothing emits" \
      if document.at_css("##{CSS.escape_id(control_id)}").nil?

    nil
  end

  def resolve_labelled_by(name, document, control_id)
    unreached = resolve_label_for(name, document, control_id)
    return unreached if unreached

    caption_id = caption_in(document)["id"]
    labelled_by = document.at_css("##{CSS.escape_id(control_id)}")["aria-labelledby"]
    return "#{name}: aria-labelledby=#{labelled_by.inspect} but the caption is #{caption_id.inspect}" \
      if caption_id.blank? || labelled_by != caption_id

    nil
  end

  # An implicit label association: the control is a descendant of a `<label>`,
  # and that label contributes text. Both halves matter — a `<label>` wrapping
  # a bare checkbox and nothing else names it "".
  def resolve_wrapping_label(name, document)
    control = document.at_css("input[type=checkbox]:not([type=hidden])")
    return "#{name}: no control to name" if control.nil?

    label = control.ancestors("label").first
    return "#{name}: the control is not inside a <label>" if label.nil?
    return "#{name}: the wrapping <label> contributes no text" if label.text.strip.empty?

    nil
  end

  def dangling_references(document)
    references = document.css("label[for]").map { |node| node["for"] } +
                 document.css("[aria-labelledby], [aria-describedby]").flat_map do |node|
                   "#{node["aria-labelledby"]} #{node["aria-describedby"]}".split
                 end
    references.reject { |id| document.at_css("##{CSS.escape_id(id)}") }
  end

  def errored_on_every_attribute_builder
    movie = Movie.new
    %i[name budget release_date synopsis duration rating indie status].each do |attribute|
      movie.errors.add(attribute, "is wrong")
    end
    Bali::FormBuilder.new("movie", movie, view_context, {})
  end

  def fragment(html)
    Nokogiri::HTML5.fragment(html.to_s)
  end

  def element_ids(html)
    fragment(html).css("[id]").map { |node| node["id"] }
  end

  def view_context
    @view_context ||= vc_test_controller.view_context
  end

  def indexed_builder(index)
    Bali::FormBuilder.new("movie", Movie.new, view_context, index: index)
  end

  def errored_builder
    movie = Movie.new
    movie.errors.add(:name, "is too long")
    Bali::FormBuilder.new("movie", movie, view_context, {})
  end

  def builder
    @builder ||= Bali::FormBuilder.new("movie", resource, view_context, {})
  end
end
