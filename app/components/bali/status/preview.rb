# frozen_string_literal: true

module Bali
  module Status
    class Preview < ApplicationViewComponentPreview
      STATUSES = [
        { value: "pending", label: "Pendiente", color: :slate },
        { value: "in_review", label: "En revisión", color: :blue },
        { value: "in_progress", label: "En proceso", color: :amber },
        { value: "ready", label: "Listo para revisión", color: :orange },
        { value: "done", label: "Completada", color: :green },
        { value: "paused", label: "Pausada", color: :gray },
        { value: "cancelled", label: "Cancelada", color: :red }
      ].freeze

      # Read-only pill (no form).
      # @param selected [Symbol] select [pending, in_review, in_progress, ready, done, paused, cancelled]
      # @param size [Symbol] select [xs, sm, md]
      def default(selected: :in_progress, size: :sm)
        render Status::Component.new(selected: selected, options: STATUSES, size: size)
      end

      # Editable pill: click opens the colored panel; selecting submits the form.
      # @param size [Symbol] select [xs, sm, md]
      # @param clearable toggle
      def editable(size: :sm, clearable: true)
        render Status::Component.new(
          selected: "in_progress",
          options: STATUSES,
          form: { url: "/lookbook", method: :patch, param: "thing[status]" },
          clearable: clearable,
          size: size
        )
      end

      # None / unassigned state.
      def no_status
        render Status::Component.new(selected: nil, options: STATUSES)
      end

      # Hex-color escape hatch (color outside the named palette).
      def custom_color
        render Status::Component.new(
          selected: "brand",
          options: [{ value: "brand", label: "Brand", custom_color: "#7c3aed" }]
        )
      end

      # Full named palette gallery: the twelve as pills, then an editable pill with
      # no status whose panel lists them as rows. The pairs are public API:
      # `Bali::Status.palette(:green)` returns the `{ bg:, fg: }` hex pair for
      # painting something that is not a pill (a Gantt bar) in the same colour.
      # `editable` gives the twelve their caret.
      # @param editable toggle
      def palette(editable: false)
        render_with_template(locals: {
          editable: editable,
          form: { url: "/lookbook", method: :patch, param: "palette[status]" },
          options: Bali::Status::Component::PALETTE.keys.map do |name|
            { value: name.to_s, label: name.to_s.titleize, color: name }
          end
        })
      end

      # @label Enum map (Status.for)
      # `Bali::Status.for(value, map:, i18n_scope:)` mirrors `Bali::Tag.for`:
      # the same host-owned map builds the whole `options:` array, so it powers
      # the editable panel too. Recipe and the Tag vs Status criterion:
      # docs/guides/enum-badges.md.
      def enum_map
        render_with_template
      end

      # Editable pill inside an overflow-x container (proves the panel is not clipped).
      # The second row's first cell is taller than the pill, so the pill sits centred in
      # its cell: the shape that put the first open of the panel ~15px off here (#1595).
      def in_table
        render_with_template
      end

      # Editable pill inside a transformed ancestor — what a Drawer is while it
      # animates. A transformed ancestor becomes the containing block of its
      # `fixed` descendants, so the panel has to be positioned against it and not
      # against the viewport, or it lands off screen.
      def in_transformed_ancestor
        render_with_template
      end
    end
  end
end
