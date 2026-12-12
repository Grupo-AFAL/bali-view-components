# frozen_string_literal: true

require "test_helper"

# What the guide tells a host to write: the layout hands `yield :toasts` and
# `content_for(:toast_position)` to its AppLayout, and a view fills them (#1650, #1654).
class AppLayoutToastsTest < ActionDispatch::IntegrationTest
  def test_a_view_puts_its_toast_in_the_flash_stack_and_moves_it
    get "/toast-stack"

    assert_response :success
    assert_select ".toast-container-component", count: 1
    assert_select "#toast-notifications.toast-top.toast-center" do
      assert_select "> .toast-component", count: 2
      assert_select "> .toast-component:first-child.alert-error", text: /could not be finalized/
      assert_select "> .toast-component:last-child#names-toast", text: /Update the names/
    end
  end

  def test_a_page_that_asks_for_nothing_keeps_the_corner_stack
    get "/showcase"

    assert_response :success
    assert_select "#toast-notifications.toast-bottom.toast-end"
    assert_select "#toast-notifications .toast-component", count: 0
  end
end
