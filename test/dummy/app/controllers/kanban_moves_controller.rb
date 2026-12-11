# frozen_string_literal: true

# The server the Kanban previews' cards save their moves to, answering as an app's own endpoint
# would: a 204 confirms the move, and a refusal is a 422 whose turbo-stream brings the server's own
# toast, the one message the user then sees. A card whose id starts with `rejected-` is refused
# (Rejecting Board).
class KanbanMovesController < ApplicationController
  # The previews PATCH here from Lookbook, whose preview pages set no session cookie: no CSRF token
  # can verify, and every move would come back refused.
  skip_forgery_protection

  def update
    if params[:id].start_with?("rejected-")
      render turbo_stream: turbo_stream.append("toast-notifications", refusal_toast), status: :unprocessable_content
    else
      head :no_content
    end
  end

  private

  def refusal_toast
    Bali::Toast::Component.new(color: :error).with_content("The server refused the move: this card is locked.")
  end
end
