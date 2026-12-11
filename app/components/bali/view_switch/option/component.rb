# frozen_string_literal: true

module Bali
  module ViewSwitch
    module Option
      # A submit button with the look of a View::Component. It belongs inside
      # the host's form: the click submits `param=value` and the server saves it.
      class Component < View::Component
        # @param name [String] Label of the option (visible text, or the native
        #   tooltip + accessible label when the parent is icon_only)
        # @param value [String] Submitted as the value of the parent's `param:`.
        #   `""` is a value too (an "automatic" or "none" option)
        # @param param [String, Symbol] Field name, from the parent's `param:`
        # @param active [Boolean] Whether this is the value saved now
        # rubocop:disable Metrics/ParameterLists
        def initialize(name:, value:, param:, icon: nil, active: false, icon_only: false, size: :sm, **options)
          super(name: name, icon: icon, href: nil, active: active, icon_only: icon_only, size: size, **options)
          @value = value
          @param = param
        end
        # rubocop:enable Metrics/ParameterLists

        private

        # No path to match: only the caller knows which value is saved.
        def active?
          @active.present?
        end

        def button_attributes
          name_icon_only(
            options.except(:class).merge(
              class: button_classes,
              type: "submit",
              name: @param,
              value: @value,
              "aria-pressed": active?.to_s
            )
          )
        end
      end
    end
  end
end
