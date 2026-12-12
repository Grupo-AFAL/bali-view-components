# frozen_string_literal: true

# Scaffolding for `cypress/e2e/confirm-dialog-refresh.cy.js`: a page that refreshes by morph, as
# afal-apps' meeting page does, with a `turbo_confirm` for each answer a submission can get.
class ConfirmRefreshController < ApplicationController
  def show; end

  # What afal-apps answers from a meeting (Meetings::AnswersInPlace): a refresh, which shows the
  # flash. A second refresh after it would come back without the flash.
  def review
    flash[:notice] = "Reviewed"
    render turbo_stream: turbo_stream.refresh(request_id: nil)
  end

  def reopen
    redirect_to confirm_refresh_path, notice: "Reopened"
  end

  def close
    @error = "The capture could not close: a device is still recording."
    render :show, status: :unprocessable_content
  end

  # A refusal drawn by a Turbo Stream, as a form in a drawer is answered.
  def lock
    error = helpers.tag.p("The minutes could not lock: a vote is still open.", class: "text-error", data: { test: "capture-error" })
    render turbo_stream: turbo_stream.update("capture-errors", error), status: :unprocessable_content
  end
end
