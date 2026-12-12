# frozen_string_literal: true

module Bali
  module ConfirmDialog
    # Bali replaces Turbo's native `window.confirm` with this styled `<dialog>`.
    # It applies to ANY element with `data-turbo-confirm` — not just deletes.
    # Customize per trigger with `data-bali-confirm-{title,variant,accept,cancel,details}`.
    class Preview < ApplicationViewComponentPreview
      def default
        render_with_template
      end

      # With Details
      # ---
      # `data-bali-confirm-details` names a `<template>` on the page, and the dialog shows a
      # copy of its content under the message: here, what reopening does not undo. A trigger
      # without it asks with its message alone. Used by the Cypress suite.
      def with_details
        render_with_template
      end
    end
  end
end
