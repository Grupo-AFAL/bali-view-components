# frozen_string_literal: true

class SortableListController < ApplicationController
  # `reject` is the SortableList Confirmation preview's toggle: a move the server refuses goes back.
  def update
    head(params[:reject].present? ? :unprocessable_entity : :no_content)
  end
end
