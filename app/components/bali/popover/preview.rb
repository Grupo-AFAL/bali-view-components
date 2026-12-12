# frozen_string_literal: true

module Bali
  module Popover
    class Preview < ApplicationViewComponentPreview
      # Shared Panel
      # ------------
      # One panel, rendered once, that every chip and the «+» open next to themselves: each
      # trigger names it in `aria-controls`. The search takes the focus whenever it opens
      # (`autofocus`); a click outside, Escape or the focus leaving closes it, and the log
      # below shows `bali:popover:opened` and `bali:popover:closed` with the reason.
      #
      # @param width select [w-80, w-96, "w-[32rem]"]
      def default(width: 'w-96')
        render_with_template(locals: { width: width })
      end

      # Shared Menu
      # -----------
      # One menu for every row, inside a box that scrolls: the row's button says which row it
      # acts for, the host reads it from `bali:popover:opened` and writes it into the menu, and
      # a person's button reaches the host's controller from inside the panel.
      def shared_menu
        render_with_template
      end

      # Text Selection
      # --------------
      # The host hands `open()` the selection's `Range`: select words of a line and the action
      # floats under them, follows them when the box scrolls, and Tab from the words goes into
      # it, past the line's own buttons. A press on it keeps the selection.
      def text_selection
        render_with_template
      end

      # With A Form
      # -----------
      # SlimSelect's list and the datepicker's calendar hang off `<body>`, outside the panel:
      # choosing in them, or typing in SlimSelect's search, leaves the panel open.
      def with_form
        render_with_template(locals: { model: form_record })
      end

      # In A Modal
      # ----------
      # Inside a Modal the panel opens against its trigger too, and the modal's own scroll box
      # applies. Escape closes the panel first, and the modal on the second press.
      def in_modal
        render_with_template
      end
    end
  end
end
