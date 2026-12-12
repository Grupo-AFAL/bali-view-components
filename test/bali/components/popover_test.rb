# frozen_string_literal: true

require "test_helper"

class BaliPopoverComponentTest < ComponentTestCase
  # The id is what every trigger names in `aria-controls`, and popover/index.js looks the
  # triggers up by the id of the element its controller is on: both have to be that element.
  def test_the_id_triggers_name_is_on_the_element_that_holds_the_controller
    render_inline(Bali::Popover::Component.new(id: "line-people")) { "Menu" }

    assert_selector('div#line-people.popover-component[data-controller="popover"]')
    assert_selector('#line-people > .popover-panel[data-popover-target="panel"][tabindex="-1"][hidden]', text: "Menu", visible: :all)
  end

  def test_without_an_id_no_trigger_could_name_it
    assert_raises(ArgumentError) { Bali::Popover::Component.new }
  end

  def test_the_panel_takes_the_hosts_width_and_attributes
    render_inline(Bali::Popover::Component.new(id: "picker", class: "w-[32rem]", role: "dialog",
                                               aria: { label: "Pick values" })) { "Panel" }

    assert_selector('.popover-panel.w-\[32rem\][role="dialog"][aria-label="Pick values"]', visible: :all)
    assert_no_selector(".popover-component.w-\\[32rem\\]")
  end

  # The wrapper never moves, so a host controller there keeps its connection while the panel
  # goes in and out of tippy's positioner.
  def test_the_hosts_data_joins_the_controller_element
    render_inline(Bali::Popover::Component.new(id: "picker", data: { controller: "picker", action: "bali:popover:closed->picker#reset" })) { "Panel" }

    wrapper = page.find("#picker")
    assert_equal "popover picker", wrapper["data-controller"]
    assert_equal "turbo:before-cache@document->popover#close bali:popover:closed->picker#reset", wrapper["data-action"]
  end
end
