# frozen_string_literal: true

module Bali
  module LocationsMap
    module Card
      class Component < ApplicationViewComponent
        BASE_CLASSES = "locations-map-component--card card card-border bg-base-100 p-5 shadow-sm " \
                       "[&.is-selected]:bg-info [&.is-selected]:text-info-content"

        # Only on a card wired to a marker: one without coordinates opens nothing, and a pointer
        # cursor or a focus stop there would promise an action that is not there.
        FOCUSABLE_CLASSES = "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 " \
                            "focus-visible:outline-primary"

        # `focusCard` in ../index.js opens the card's marker. Enter and Space are what a keyboard
        # user presses on something that acts when clicked.
        FOCUS_ACTIONS = "click->locations-map#focusCard keydown.enter->locations-map#focusCard " \
                        "keydown.space->locations-map#focusCard"

        def initialize(latitude: nil, longitude: nil, **options)
          @latitude = latitude
          @longitude = longitude
          @options = detach_data(options)
        end

        def call
          tag.div(**component_options) { content }
        end

        private

        attr_reader :latitude, :longitude, :options

        def component_options
          opts = prepend_class_name(options, BASE_CLASSES)
          opts = prepend_data_attribute(opts, :locations_map_target, :card)
          opts = prepend_data_attribute(opts, :latitude, latitude)
          opts = prepend_data_attribute(opts, :longitude, longitude)
          return opts unless wired_to_a_marker?

          # No `role="button"`: a button's children are presentational, so the links and buttons a
          # host puts in the card would vanish from the accessibility tree. The card stays a
          # generic container that takes focus; index.js says which one the map shows through
          # `aria-current`.
          opts = prepend_class_name(opts, FOCUSABLE_CLASSES)
          opts = prepend_action(opts, FOCUS_ACTIONS)
          { tabindex: 0 }.merge(opts)
        end

        def wired_to_a_marker?
          latitude.present? && longitude.present?
        end
      end
    end
  end
end
