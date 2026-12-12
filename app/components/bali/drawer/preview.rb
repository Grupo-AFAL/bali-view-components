# frozen_string_literal: true

module Bali
  module Drawer
    # Like Modal, the panel is a native `<dialog>` that `DrawerController` opens
    # with `showModal()`. The `dirty_form` scenario below is the one that proves
    # the awkward half: flatpickr portals its calendar to `<body>`, where a modal
    # dialog would leave it both covered and inert, so it is moved back in.
    class Preview < ApplicationViewComponentPreview
      # @param active toggle
      # @param size select [sm, md, lg, xl, full]
      # @param position select [left, right]
      def default(active: true, size: :md, position: :right)
        render Bali::Drawer::Component.new(
          active: active,
          size: size.to_sym,
          position: position.to_sym,
          title: "Drawer Title"
        ) do
          tag.p("This is the drawer content. It slides in from the side of the screen.",
                class: "text-base-content")
        end
      end

      # With Header and Footer Slots
      # ---
      # Use slots for custom header and footer content.
      # The header slot replaces the default title.
      # @param active toggle
      def with_slots(active: true)
        render_with_template(locals: { active: active })
      end

      # All Sizes
      # ---
      # Available sizes: sm, md, lg, xl, full.
      # @param size select [sm, md, lg, xl, full]
      def sizes(size: :md)
        render Bali::Drawer::Component.new(
          active: true,
          size: size.to_sym,
          title: "#{size.to_s.upcase} Drawer"
        ) do
          tag.p("This drawer uses the #{size} size (#{Bali::Drawer::Component::SIZES[size.to_sym]}).",
                class: "text-base-content")
        end
      end

      # Turbo Stream Form
      # ---
      # Forms submitted with `drawer#submit` and `data-turbo="true"` accept
      # `text/vnd.turbo-stream.html` responses: the streams are applied to the
      # page and the drawer closes, instead of injecting the raw
      # `<turbo-stream>` markup as inert HTML. Used by the Cypress suite.
      def turbo_stream_form
        render_with_template
      end

      # Required Fields
      # ---
      # `drawer#submit` cancels the event before the browser can run its own
      # interactive validation, so the controller is what has to report an invalid
      # field. It asks the FORM, which covers `<textarea>` and `<select>` as well as
      # `<input>` and stops at the first invalid control: until #894 the report walked
      # `input` only, and a required textarea or select blocked the submit with no
      # message at all. Used by the Cypress suite.
      def required_fields
        render_with_template
      end

      # Submit Buttons With a Value
      # ---
      # A form told apart by the button pressed. `drawer#submit` sends that button's
      # `name`/`value` as the browser's own submit does: the FormBuilder's `<button>` and
      # Rails' `<input type="submit" name="commit">` alike. Used by the Cypress suite.
      def submitter_form
        render_with_template
      end

      # Unsaved Changes (Confirm on Close)
      # ---
      # Drawers guard against silently discarding an unsaved form. Editing a
      # field marks the drawer dirty; Escape, the overlay, or the close button
      # then ask for confirmation before closing. Opt out per-drawer with
      # `dismissable_without_confirm: true`.
      #
      # The date field uses flatpickr, whose calendar renders outside the drawer
      # DOM. The first Escape closes the open calendar (flatpickr consumes it);
      # only the next Escape closes the drawer. The slim select's open list
      # takes the first Escape the same way. Used by the Cypress suite.
      def dirty_form
        render_with_template(locals: { model: form_record })
      end

      # Date as the First Field
      # ---
      # A drawer whose first field is a date. Opening it must not open the calendar:
      # flatpickr opens on focus and places the calendar where the field is at that
      # moment, which is still off screen while the panel slides in (#1610). Used by
      # the Cypress suite.
      def date_first_field
        render_with_template(locals: { model: form_record })
      end

      # Server Content
      # ---
      # A named drawer (`shared: false`) opened by a local trigger, over the content the
      # server rendered for it. A refresh by morph leaves it alone while it is open, but a
      # `turbo-frame` with `refresh: :morph` inside it still reloads; closing it puts back
      # the server's latest content for it, not the content of the first load (#1643).
      # Used by the Cypress suite.
      def server_content
        render_with_template(locals: { model: form_record })
      end

      # Skeleton Placeholder
      # ---
      # A named drawer (`shared: false`) whose only content is the `Bali::Skeleton` a
      # remote trigger would replace; the local trigger here opens it as is. The skeleton
      # animates only while the drawer is open, although a closed drawer stays rendered
      # (#1273). Used by the Cypress suite.
      def skeleton_placeholder
        render_with_template
      end

      # Nested
      # ---
      # A drawer rendered inside another drawer's content — a component that ships its own
      # drawer, loaded into the shared one. It stays closed and off screen until its own
      # trigger opens it. Used by the Cypress suite.
      def nested
        render_with_template
      end

      # Left Position
      # ---
      # Drawer opens from the left side.
      def left_position(active: true)
        render Bali::Drawer::Component.new(
          active: active,
          position: :left,
          title: "Left Drawer"
        ) do
          tag.p("This drawer slides in from the left side of the screen.",
                class: "text-base-content")
        end
      end
    end
  end
end
