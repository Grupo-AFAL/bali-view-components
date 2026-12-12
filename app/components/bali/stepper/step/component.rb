# frozen_string_literal: true

module Bali
  module Stepper
    module Step
      class Component < ApplicationViewComponent
        # DaisyUI step color classes (applied to completed/active steps)
        COLORS = {
          primary: "step-primary",
          secondary: "step-secondary",
          accent: "step-accent",
          neutral: "step-neutral",
          info: "step-info",
          success: "step-success",
          warning: "step-warning",
          error: "step-error"
        }.freeze

        # Unicode checkmark for completed steps
        CHECKMARK = "\u2713"

        attr_reader :title, :sublabel, :href

        # @param href [String, nil] Makes the whole step, circle included, a
        #   link to this URL
        # @param current_page [Boolean] The step whose page is open: its link
        #   gets `aria-current="page"`. Independent of the stepper's `current:`,
        #   which says how far the flow got
        # @param link_options [Hash] HTML attributes for the `<a>`, such as
        #   `data: { turbo_frame: "panel", turbo_action: "advance" }`
        # rubocop:disable Metrics/ParameterLists
        def initialize(title:, current:, index:, color: :primary, sublabel: nil,
                       href: nil, current_page: false, link_options: {}, **options)
          @title = title
          @sublabel = sublabel
          @current = current
          @index = index
          @color = color
          @href = href
          @current_page = current_page
          @link_options = link_options
          @options = options
        end
        # rubocop:enable Metrics/ParameterLists

        def status
          return :active if index == current
          return :done if index < current

          :pending
        end

        def done?
          status == :done
        end

        def active?
          status == :active
        end

        def pending?
          status == :pending
        end

        private

        attr_reader :current, :index, :color, :options

        def step_classes
          class_names(
            "step",
            completed_color_class,
            options[:class]
          )
        end

        # Only completed (done/active) steps get the color class in DaisyUI
        def completed_color_class
          COLORS.fetch(color, COLORS[:primary]) if done? || active?
        end

        # The circle says done or not in colour and a ✓, and active and pending
        # alike show a number: none of that is a state a screen reader names. A
        # linked step says it on the link, which is what tabbing lands on.
        def step_options
          options.except(:class).merge(
            class: step_classes,
            data: step_data,
            "aria-current": (aria_current if href.blank?)
          )
        end

        def step_data
          base_data = options[:data] || {}
          done? ? base_data.merge(content: CHECKMARK) : base_data
        end

        # `step-link` is what stepper/index.css stretches over the whole step. The
        # state goes inside the link, so it is read while tabbing through them too.
        def heading
          label = safe_join([ title, state_label ].compact, " ")
          return label if href.blank?

          link_to(label, href, @link_options.merge(
            class: class_names("step-link", @link_options[:class]),
            "aria-current": (@current_page ? "page" : aria_current)
          ))
        end

        def aria_current
          "step" if active?
        end

        # The active step says it with `aria-current="step"` instead.
        def state_label
          return if active?

          tag.span(I18n.t("bali_view.stepper.states.#{status}"), class: "sr-only")
        end
      end
    end
  end
end
