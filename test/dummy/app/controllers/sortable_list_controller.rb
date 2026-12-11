# frozen_string_literal: true

class SortableListController < ApplicationController
  # The SortableList previews PATCH here from Lookbook, whose preview pages set no session cookie:
  # no CSRF token can verify, and every drop came back 422, which a list now reverts.
  skip_forgery_protection

  # `reject` is the SortableList Confirmation preview's toggle: a move the server refuses goes back.
  def update
    head(params[:reject].present? ? :unprocessable_content : :no_content)
  end
end
