# frozen_string_literal: true

module Bali
  class FormBuilder < ActionView::Helpers::FormBuilder
    module SharedDateUtils
      WRAPPER_CLASS = "flatpickr"
      BUTTON_CLASS = "btn btn-ghost"
      JOIN_ITEM_CLASS = "join-item"
      CLEAR_BUTTON_CLASS = "#{BUTTON_CLASS} #{JOIN_ITEM_CLASS}".freeze
      NAV_BUTTON_CLASS = "#{BUTTON_CLASS} #{JOIN_ITEM_CLASS}".freeze
      PLACEHOLDER_TOKENS_SCOPE = "bali_view.form_builder.date_fields.placeholder_tokens"

      def date_field(method, options = {})
        date_control(method, options)
      end

      def controller_values(method, options)
        values = {
          disable_weekends: options[:disable_weekends],
          min_date: options[:min_date],
          max_date: options[:max_date],
          alt_input_class: alt_input_class(method, options),
          mode: options[:mode],
          alt_input: options[:alt_input],
          allow_input: options[:allow_input],
          alt_format: options[:alt_format],
          default_date: default_date(method, options),
          disabled_dates: (options[:disabled_dates] || []).to_json
        }

        if options[:mode].to_s == "range"
          if options[:value].respond_to?(:first) && !options[:value].is_a?(String)
            values[:default_dates] = [ options[:value].first, options[:value].last ]
          elsif options[:value].is_a?(String) && options[:value].present?
            values[:default_dates] = options[:value].split(Bali::Types::DateRangeValue.separator)
          end
        end

        values
      end

      private

      # A group's error and help are rows of its fieldset, spaced like every other
      # family's, so its date control leaves them to the group (#1661). A bare
      # field keeps them inside its wrapper, where a host that hides the wrapper
      # (SimpleFilters' `hidden`) hides them too and a flex row gets one item.
      def grouped_date_control(method, options)
        date_control(method, options, messages: false) + error_and_help(method, options)
      end

      # The arrows of `manual:` step one date, and datepicker-controller.js#stepDate refuses a
      # range for arrows wired by hand.
      def date_control(method, options, messages: true)
        if options[:manual] && options[:mode].to_s == "range"
          raise ArgumentError, 'manual: steps a single date; it has no meaning on mode: "range"'
        end

        opts = dup_options(options)
        clear_btn = build_clear_button if opts[:clear]
        # `token_list`, not `Array#join`: the join stringified whatever it was
        # given, so `control_class: { "font-mono" => true }` painted
        # `class="control w-full {&quot;font-mono&quot; =&gt; true}"` on every date,
        # datetime and time field — the same defect #1147 closed on the `.control`
        # div itself. Measured before and after on all three families.
        #
        # The `w-full` is not decoration: with `manual: true` the wrapper is a
        # daisyUI `join`, and without it the control shrinks to its content
        # (measured in Chromium: 228px against the 1156px of the row it sits in).
        # It is also why a bare `control_class: "w-32"` cannot narrow a date
        # field — two width utilities on one element, and `.w-full` is emitted
        # last. `max-w-*` is the spelling that works on every family; see
        # "Which class lands where" in docs/guides/form-builder.md.
        opts[:control_class] = @template.token_list("w-full", opts[:control_class])
        # Typing is enabled by default (allow_input defaults to true in the
        # controller), so derive a placeholder hint for every field unless the
        # caller explicitly opts out with `allow_input: false` (readonly field,
        # no hint needed). An absent option counts as enabled.
        opts[:placeholder] ||= allow_input_placeholder(opts) unless opts[:allow_input] == false

        wrapper_options = build_wrapper_options(method, opts)

        # Format Range objects to string for the input value AFTER wrapper options are built
        if opts[:value].is_a?(Range)
          separator = Bali::Types::DateRangeValue.separator
          opts[:value] = "#{opts[:value].first.strftime("%Y-%m-%d")}#{separator}#{opts[:value].last.strftime("%Y-%m-%d")}"
        end

        content_tag(:div, wrapper_options) do
          build_date_input(clear_btn, method, opts, messages: messages)
        end
      end

      # flatpickr reads `defaultDate` before the input's own value, so a default on a field that
      # already holds a date would replace it: on an edit form, the saved one.
      def default_date(method, options)
        value = options.key?(:value) ? options[:value] : object.try(method)

        options[:default_date].presence if value.blank?
      end

      # Users can type directly into the visible input by default, but flatpickr
      # silently discards anything that doesn't match the effective altFormat on
      # blur (see datepicker-controller.js#altFormat). Without a hint, users have
      # no way to know what to type, so derive a placeholder from that same
      # effective format — unless the caller already supplied one.
      def allow_input_placeholder(options)
        effective_format = options[:alt_format].presence || default_alt_format(options)

        if effective_format.include?("F")
          I18n.t("bali_view.form_builder.date_fields.allow_input_placeholder")
        else
          effective_format.gsub(/[A-Za-z]/) { |token| placeholder_token(token) }
        end
      end

      # The hint for one flatpickr token, in the app's language, else in English —
      # explicitly, for an app with no I18n fallbacks — else the letter itself.
      # `F`, the month's name, has no key: it has no literal hint, which is why a
      # format with one takes the sample sentence above instead.
      def placeholder_token(token)
        english = I18n.t(token, scope: PLACEHOLDER_TOKENS_SCOPE, locale: :en, default: token)
        I18n.t(token, scope: PLACEHOLDER_TOKENS_SCOPE, default: english)
      end

      # Ruby port of DatepickerController#altFormat() in datepicker-controller.js,
      # so the derived placeholder always matches what the visible input actually
      # parses when no explicit `alt_format:` is given. Reads the same wrapper data
      # attributes the JS controller receives (enable_time/no_calendar/time_24hr/
      # seconds), before `build_wrapper_options` merges and removes `wrapper_options`.
      def default_alt_format(options)
        wrapper_data = (options[:wrapper_options] || {}).transform_keys(&:to_s)
        enable_time = wrapper_data["data-datepicker-enable-time-value"]
        no_calendar = wrapper_data["data-datepicker-no-calendar-value"]
        time_24hr = wrapper_data["data-datepicker-time24hr-value"]
        seconds = wrapper_data["data-datepicker-enable-seconds-value"]

        time_portion =
          if !no_calendar && !enable_time
            ""
          elsif seconds
            time_24hr ? "H:i:S" : "h:i:S K"
          else
            time_24hr ? "H:i" : "h:i K"
          end

        no_calendar ? time_portion : "d/m/Y #{time_portion}".strip
      end

      # The button is the join's item itself, like the arrows: wrapped in a
      # `div.join-item`, daisyUI drew that div a border in the full text colour
      # and stood the button 1px lower, in a box 42px tall beside a 40px field.
      def build_clear_button
        aria_label = I18n.t("bali_view.form_builder.date_fields.clear")

        content_tag(:button, class: CLEAR_BUTTON_CLASS, type: "button",
                             data: { action: "datepicker#clear" },
                             'aria-label': aria_label) do
          @template.render(Bali::Icon::Component.new("times-circle"))
        end
      end

      def build_wrapper_options(method, options)
        caller_options = dup_options(options[:wrapper_options] || {})
        # `class:` and `data:` are added to, not put in place of, these: a caller's
        # class dropped `join` and the buttons of `manual:` and `clear:` fell
        # below the field, and a caller's `data:` took the controller with it.
        wrapper_class = @template.token_list(WRAPPER_CLASS, { "join" => options[:manual] || options[:clear] },
                                             caller_options[:class])

        wrapper_options = {
          class: wrapper_class,
          data: {
            controller: "datepicker",
            'datepicker-period-value': options[:period],
            'datepicker-locale-value': I18n.locale
          }.merge(caller_options[:data] || {})
        }.merge(caller_options.except(:class, :data))

        cv = controller_values(method, options).compact
        # The same attribute in `wrapper_options:` would render beside the option's, and a parser
        # keeps the first. TimeFields#merged_time_options does the same for the time options.
        written = cv.keys.map { |key| "data-datepicker-#{hyphenize(key)}-value" }
        wrapper_options.reject! { |name, _| written.include?(name.to_s) }

        prepend_values(wrapper_options, "datepicker", cv)
        wrapper_options
      end

      def build_date_input(clear_btn, method, options, messages:)
        input = date_input(method, options, messages: messages)

        if options[:manual]
          safe_join([ previous_date_button, input, next_date_button, clear_btn ].compact)
        else
          safe_join([ input, clear_btn ].compact)
        end
      end

      # Rails' own `text_field`, written out because `super` is only reachable
      # from the override, so that a group can leave the messages out.
      def date_input(method, options, messages:)
        input = @template.text_field(@object_name, method, objectify_options(field_options(method, options)))
        field_helper(method, input, options, messages: messages)
      end

      # `alt_input: true` makes flatpickr hide the real input and draw a second
      # one from this class list, so a density asked for on the field has to be
      # in here too — otherwise the only input the user sees is the one that
      # never got it.
      def alt_input_class(method, options)
        base_class = options[:alt_input_class] ||
                     [ HtmlUtils::INPUT_BASE_CLASS, size_variant(options) ].compact.join(" ")
        # `input_class:` for the same reason the density is here: with
        # `alt_input: true` the input the user sees is the one flatpickr draws
        # from this list, so a class meant for the control has to reach it too.
        field_class_name(method, @template.token_list(base_class, options[:input_class]),
                         options: options)
      end

      def previous_date_button
        aria_label = I18n.t("bali_view.form_builder.date_fields.previous")

        content_tag(:button, @template.render(Bali::Icon::Component.new("arrow-back")),
                    class: NAV_BUTTON_CLASS,
                    type: "button",
                    data: { action: "datepicker#previousDate" },
                    'aria-label': aria_label)
      end

      def next_date_button
        aria_label = I18n.t("bali_view.form_builder.date_fields.next")

        content_tag(:button, @template.render(Bali::Icon::Component.new("arrow-forward")),
                    class: NAV_BUTTON_CLASS,
                    type: "button",
                    data: { action: "datepicker#nextDate" },
                    'aria-label': aria_label)
      end
    end
  end
end
