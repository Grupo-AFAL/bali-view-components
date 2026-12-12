# frozen_string_literal: true

require "test_helper"

class BaliStepperComponentTest < ComponentTestCase
  def test_rendering_renders_stepper_with_daisyui_steps_classes
    render_inline(Bali::Stepper::Component.new(current: 0)) do |c|
      c.with_step(title: "Step One")
      c.with_step(title: "Step Two")
    end
    assert_selector("ul.steps")
    assert_selector("li.step", count: 2)
  end

  def test_rendering_renders_horizontal_orientation_by_default
    render_inline(Bali::Stepper::Component.new(current: 0)) do |c|
      c.with_step(title: "Step One")
    end
    assert_selector("ul.steps.steps-horizontal")
  end

  def test_rendering_renders_vertical_orientation_when_specified
    render_inline(Bali::Stepper::Component.new(current: 0, orientation: :vertical)) do |c|
      c.with_step(title: "Step One")
    end
    assert_selector("ul.steps.steps-vertical")
  end

  def test_step_states_renders_first_step_as_active_with_color_class
    render_inline(Bali::Stepper::Component.new(current: 0)) do |c|
      c.with_step(title: "Step One")
      c.with_step(title: "Step Two")
      c.with_step(title: "Step Three")
    end
    # First step is active - gets color class
    assert_selector("li.step.step-primary", text: "Step One")
    # Other steps are pending - no color class
    assert_selector("li.step:not(.step-primary)", text: "Step Two")
    assert_selector("li.step:not(.step-primary)", text: "Step Three")
  end

  def test_step_states_renders_completed_steps_with_color_class_and_checkmark
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Step One")
      c.with_step(title: "Step Two")
      c.with_step(title: "Step Three")
    end
    # First step is done - gets color class and checkmark
    assert_selector('li.step.step-primary[data-content="✓"]', text: "Step One")
    # Second step is active - gets color class, no checkmark
    assert_selector("li.step.step-primary", text: "Step Two")
    # Third step is pending - no color class
    assert_selector("li.step:not(.step-primary)", text: "Step Three")
  end

  def test_step_states_renders_all_steps_as_done_except_last_one_active
    render_inline(Bali::Stepper::Component.new(current: 2)) do |c|
      c.with_step(title: "Step One")
      c.with_step(title: "Step Two")
      c.with_step(title: "Step Three")
    end
    assert_selector('li.step.step-primary[data-content="✓"]', text: "Step One")
    assert_selector('li.step.step-primary[data-content="✓"]', text: "Step Two")
    assert_selector("li.step.step-primary", text: "Step Three")
  end
  Bali::Stepper::Step::Component::COLORS.each_key do |color|
    define_method("test_color_variants_applies_#{color}_color_to_completed_steps") do
      render_inline(Bali::Stepper::Component.new(current: 1, color: color)) do |c|
        c.with_step(title: "Step One")
        c.with_step(title: "Step Two")
      end
      assert_selector("li.step.step-#{color}")
    end
  end

  def test_options_passthrough_accepts_custom_classes_on_stepper
    render_inline(Bali::Stepper::Component.new(current: 0, class: "custom-class")) do |c|
      c.with_step(title: "Step One")
    end
    assert_selector("ul.steps.custom-class")
  end

  def test_options_passthrough_accepts_custom_classes_on_steps
    render_inline(Bali::Stepper::Component.new(current: 0)) do |c|
      c.with_step(title: "Step One", class: "my-step")
    end
    assert_selector("li.step.my-step")
  end

  def test_options_passthrough_accepts_data_attributes
    render_inline(Bali::Stepper::Component.new(current: 0, data: { testid: "stepper" })) do |c|
      c.with_step(title: "Step One")
    end
    assert_selector('ul.steps[data-testid="stepper"]')
  end

  def test_step_sublabel_renders_below_title
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Aprobado", sublabel: "03/07 · Ana Gutiérrez")
      c.with_step(title: "Publicado")
    end

    assert_selector("li.step .step-sublabel", text: "03/07 · Ana Gutiérrez")
    assert_selector("li.step", text: "Aprobado")
  end

  def test_step_without_sublabel_renders_no_sublabel_element
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Step One")
    end

    assert_no_selector(".step-sublabel")
  end

  def test_step_renders_free_content_block
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado") { "publicación #12" }
    end

    assert_selector("li.step", text: "Publicado")
    assert_selector("li.step", text: "publicación #12")
  end

  # A host writes "the detail, if there is one" by deciding inside the block,
  # and ViewComponent's `content?` is true for any block whatever it renders —
  # so every step took the wrapping branch and the bare `else` was unreachable
  # for anyone passing a block. Same wrong predicate as Bali::WorkflowSteps
  # (#1153); the wrapper here carries no class, so nothing moves on screen.
  def test_a_block_that_renders_nothing_draws_no_wrapper
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado") { "" }
    end

    assert_no_selector("li.step > div", visible: :all)
    assert_selector("li.step", text: "Publicado")
  end

  # Whitespace is its own case: `content?` is true here as well, and it is
  # `blank?` inside `present?` — not emptiness — that drops the wrapper. A
  # condition narrowed to a bare emptiness check would pass the test above and
  # fail this one.
  def test_a_block_of_only_whitespace_draws_no_wrapper
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado") { "\n      \n" }
    end

    assert_no_selector("li.step > div", visible: :all)
    assert_selector("li.step", text: "Publicado")
  end

  # Every case above hands `with_step` a Ruby block that returns a String. A
  # host writes ERB with the `if` inside, which hands ViewComponent a captured
  # buffer instead — the form the issue describes and the form the preview
  # teaches. It gets rendered as ERB here rather than approximated, so nothing
  # about the fix rests on the two spellings capturing the same way.
  def test_an_erb_block_whose_condition_is_false_draws_no_wrapper
    rendered = Capybara.string(vc_test_controller.view_context.render(inline: <<~ERB))
      <%= render Bali::Stepper::Component.new do |c| %>
        <% detail = nil %>
        <% c.with_step(title: 'Publicado') do %>
          <% if detail.present? %>
            <span class="text-xs opacity-70"><%= detail %></span>
          <% end %>
        <% end %>
      <% end %>
    ERB

    assert_no_selector(rendered, "li.step > div", visible: :all)
    assert_equal "Publicado", rendered.find("li.step").text.squish
  end

  # The whitespace an ERB block leaves around real content must not read as
  # blank — the fix has to drop the empty wrapper, not the working one.
  def test_a_block_padded_with_whitespace_still_wraps
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado") { "\n  publicación #12\n" }
    end

    assert_selector("li.step > div", text: "publicación #12")
  end

  # The exact edge of the new predicate: `content.present?` reads the rendered
  # string, so a block that writes markup showing no text — a Stimulus mount, a
  # hidden field — still wraps, same answer WorkflowSteps gives. A condition
  # narrowed to the visible text would pass every other case in this file and
  # drop that node on the floor.
  def test_a_block_of_markup_without_text_still_wraps
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado") { '<input type="hidden" name="step_id" value="12">'.html_safe }
    end

    assert_selector("li.step > div", visible: :all)
    assert_selector('li.step > div input[type="hidden"][name="step_id"]', visible: :all)
  end

  # `sublabel:` keeps the wrapper on its own: the step still has two lines to
  # stack, so a blank block must not take the sublabel down with it.
  def test_a_sublabel_with_a_blank_block_keeps_its_wrapper
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Aprobado", sublabel: "03/07 · Ana Gutiérrez") { "" }
    end

    assert_selector("li.step > div .step-sublabel", text: "03/07 · Ana Gutiérrez")
  end

  # `sublabel:` and a block with real content is the only case where all three
  # nodes land inside the wrapper at once, so it is the only place their order
  # is pinned: title, sublabel, then the block's markup.
  def test_a_sublabel_and_a_real_block_stack_title_sublabel_and_content_in_order
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado", sublabel: "03/07 · Ana Gutiérrez") do
        '<span class="detail">publicación #12</span>'.html_safe
      end
    end

    stacked = page.all("li.step > div > *", visible: :all).map { |node| node.text.squish }
    assert_equal [ "Publicado", "03/07 · Ana Gutiérrez", "publicación #12" ], stacked
  end

  # Every assertion above names a selector, so all of them stay green while the
  # template leaks prose as text — which is exactly what a malformed ERB comment
  # in it does. This one reads the body instead: a step with no block says its
  # title and nothing else.
  def test_a_step_without_a_block_says_its_title_and_nothing_else
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Publicado")
    end

    assert_equal "Publicado", page.find("li.step").text.squish
  end
end

# A done step showed a ✓ and the others a number, active and pending alike: a screen reader
# heard no state at all for two of the three.
class BaliStepperStepStatesTest < ComponentTestCase
  def render_flow
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Register")
      c.with_step(title: "Choose plan")
      c.with_step(title: "Purchase")
    end
  end

  def test_each_step_says_its_state
    render_flow

    steps = page.all("li.step")
    assert_equal "Register Completed", steps[0].text.squish
    assert_equal "Choose plan", steps[1].text.squish
    assert_equal "Purchase Pending", steps[2].text.squish
  end

  def test_the_state_is_only_for_assistive_tech
    render_flow

    assert_selector("li.step .sr-only", count: 2)
  end

  def test_the_active_step_is_the_current_one
    render_flow

    assert_selector('[aria-current="step"]', count: 1)
    assert_selector('li.step[aria-current="step"]', text: "Choose plan")
  end

  def test_the_states_are_translated
    I18n.with_locale(:es) { render_flow }

    assert_selector("li.step:first-child .sr-only", text: "Completado")
    assert_selector("li.step:last-child .sr-only", text: "Pendiente")
  end

  # Inside the link, so it is also read while tabbing from link to link.
  def test_a_linked_step_carries_its_state_in_the_link
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Prepare", href: "/prepare")
      c.with_step(title: "Live", href: "/live")
      c.with_step(title: "Voices", href: "/voices")
    end

    assert_selector('a.step-link[href="/prepare"] .sr-only', text: "Completed")
    assert_selector('a.step-link[href="/voices"] .sr-only', text: "Pending")
    assert_no_selector('a.step-link[href="/live"] .sr-only')
  end

  # On the `<li>` it went unannounced while tabbing, which lands on the link.
  def test_a_linked_active_step_is_the_current_one_on_its_link
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Prepare", href: "/prepare")
      c.with_step(title: "Live", href: "/live")
    end

    assert_selector('[aria-current="step"]', count: 1)
    assert_selector('a.step-link[href="/live"][aria-current="step"]')
  end
end

class BaliStepperLinkedStepsTest < ComponentTestCase
  def render_stages(**stepper_options)
    render_inline(Bali::Stepper::Component.new(current: 2, **stepper_options)) do |c|
      c.with_step(title: "Prepare", href: "/meetings/1?tab=prepare")
      c.with_step(title: "Live", href: "/meetings/1?tab=live", current_page: true)
      c.with_step(title: "Voices", href: "/meetings/1?tab=voices")
    end
  end

  # `href:` used to land on the `<li>` as a loose attribute that navigates nowhere.
  def test_a_step_with_href_is_a_link
    render_stages

    assert_selector('li.step > a.step-link[href="/meetings/1?tab=prepare"]', text: "Prepare")
    assert_no_selector("li[href]")
  end

  def test_linked_steps_are_wrapped_in_a_named_nav
    render_stages(label: "Meeting stages")

    assert_selector('nav[aria-label="Meeting stages"] > ul.steps > li.step', count: 3)
  end

  def test_the_nav_label_defaults_to_a_translated_name
    I18n.with_locale(:es) { render_stages }

    assert_selector('nav[aria-label="Pasos"] > ul.steps')
  end

  # Where the flow is (`current:`) and which page is open (`current_page:`) are two
  # different things: the open page here is a finished step, the flow is one further.
  def test_current_page_marks_the_open_step_independently_of_current
    render_stages

    assert_selector('[aria-current="page"]', count: 1)
    assert_selector('a[aria-current="page"]', text: "Live")
    assert_selector('li.step.step-primary:not([data-content]) > a[aria-current="step"]', text: "Voices")
  end

  def test_the_open_page_wins_on_the_active_step
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Prepare", href: "/prepare")
      c.with_step(title: "Live", href: "/live", current_page: true)
    end

    assert_selector('a.step-link[href="/live"][aria-current="page"]')
    assert_no_selector('[aria-current="step"]')
  end

  def test_link_options_reach_the_link
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Prepare", href: "/prepare", class: "my-step",
                  link_options: { class: "my-link", data: { turbo_frame: "meeting_tab", turbo_action: "advance" } })
    end

    assert_selector('li.step.my-step > a.step-link.my-link[data-turbo-frame="meeting_tab"][data-turbo-action="advance"]')
  end

  def test_a_linked_step_with_a_sublabel_links_only_its_title
    render_inline(Bali::Stepper::Component.new) do |c|
      c.with_step(title: "Approved", sublabel: "07/03", href: "/approved")
    end

    assert_selector("li.step > div > div > a.step-link", text: "Approved")
    assert_selector("li.step .step-sublabel", text: "07/03")
    assert_no_selector("a .step-sublabel")
  end

  def test_steps_may_link_and_not_link_in_one_stepper
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Prepare", href: "/prepare")
      c.with_step(title: "Live")
    end

    assert_selector("nav li.step a.step-link", count: 1)
    assert_equal "Live", page.all("nav li.step").last.text.squish
  end

  def test_without_href_there_is_no_nav_and_no_link
    render_inline(Bali::Stepper::Component.new(current: 1)) do |c|
      c.with_step(title: "Prepare")
      c.with_step(title: "Live")
    end

    assert_no_selector("nav")
    assert_no_selector("a")
    assert_selector("ul.steps > li.step", count: 2)
  end
end

class BaliStepperStepComponentTest < ComponentTestCase
  def test_status_calculation_returns_active_when_index_equals_current
    component = Bali::Stepper::Step::Component.new(title: "Test", current: 1, index: 1)
    assert_equal(:active, component.status)
    assert(component.active?)
  end

  def test_status_calculation_returns_done_when_index_is_less_than_current
    component = Bali::Stepper::Step::Component.new(title: "Test", current: 2, index: 0)
    assert_equal(:done, component.status)
    assert(component.done?)
  end

  def test_status_calculation_returns_pending_when_index_is_greater_than_current
    component = Bali::Stepper::Step::Component.new(title: "Test", current: 0, index: 2)
    assert_equal(:pending, component.status)
    assert(component.pending?)
  end
end
