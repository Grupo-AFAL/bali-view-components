# frozen_string_literal: true

module Bali
  module Form
    module SlimSelect
      class Preview < ApplicationViewComponentPreview
        OPTIONS = [
          ['Option 1', 1],
          ['Option 2', 2],
          ['Option 3', 3],
          ['Option 4', 4],
          ['Option 5', 5]
        ].freeze

        GROUPED_OPTIONS = {
          'Fruits' => [%w[Apple apple], %w[Banana banana], %w[Orange orange]],
          'Vegetables' => [%w[Carrot carrot], %w[Broccoli broccoli], %w[Spinach spinach]],
          'Dairy' => [%w[Milk milk], %w[Cheese cheese], %w[Yogurt yogurt]]
        }.freeze

        # The disabled group goes last: Rails tells a grouped list from a flat one by its first
        # element alone (`Tags::Select#grouped_choices?`), and a group's attributes hash would
        # read as flat there.
        GROUPED_OPTIONS_WITH_DISABLED = [
          *GROUPED_OPTIONS.merge('Dairy' => [*GROUPED_OPTIONS['Dairy'], ['Butter', 'butter', { disabled: true }]]),
          ['Frozen', [%w[Peas peas], %w[Sorbet sorbet]], { disabled: true }]
        ].freeze

        # NOTE: Do NOT use html_safe on data-inner-html values - Rails must escape quotes for valid HTML attributes.
        # SlimSelect will render the escaped HTML correctly via innerHTML.
        HTML_OPTIONS = [
          ['Active User', 'active',
           { 'data-inner-html' => '<span class="flex items-center gap-2"><span class="badge badge-success badge-xs"></span> Active User</span>' }],
          ['Pending User', 'pending',
           { 'data-inner-html' => '<span class="flex items-center gap-2"><span class="badge badge-warning badge-xs"></span> Pending User</span>' }],
          ['Inactive User', 'inactive',
           { 'data-inner-html' => '<span class="flex items-center gap-2"><span class="badge badge-error badge-xs"></span> Inactive User</span>' }]
        ].freeze

        PEOPLE = [
          ['Juan Carlos Pérez López', 1],
          ['María José Hernández Núñez', 2],
          ['José Pérez', 3],
          ['Ana García Muñoz', 4],
          ['Rocío Almazán Ortiz', 5]
        ].freeze

        GROUPS = [['Finance', 1], ['Operations', 2], ['Human Resources', 3]].freeze

        # Team members with avatars and roles for the rich HTML demo
        TEAM_MEMBERS = [
          { name: 'Sarah Chen', role: 'Engineering Lead', initials: 'SC', color: 'bg-primary' },
          { name: 'Marcus Johnson', role: 'Product Manager', initials: 'MJ',
            color: 'bg-secondary' },
          { name: 'Elena Rodriguez', role: 'UX Designer', initials: 'ER', color: 'bg-accent' },
          { name: 'David Kim', role: 'Backend Developer', initials: 'DK', color: 'bg-info' },
          { name: 'Aisha Patel', role: 'Frontend Developer', initials: 'AP', color: 'bg-success' },
          { name: 'James Wilson', role: 'DevOps Engineer', initials: 'JW', color: 'bg-warning' }
        ].freeze

        # @label Default
        # Basic single select dropdown
        def default
          render_with_template(
            template: 'bali/form/slim_select/previews/default',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label With Errors
        # Shows validation error styling with `select-error` class. The combobox SlimSelect
        # draws is announced as invalid, described by the error and the help text.
        def with_errors
          form_record.errors.add(:name, 'must be selected')

          render_with_template(
            template: 'bali/form/slim_select/previews/with_errors',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # The `locale:` keywords below go unread: the dummy's ComponentPreviewsController
        # applies `?locale=` to the whole request. Lookbook raises "Unknown method parameter" for an
        # `@param` the method does not take.

        # @label Multiple
        # Multi-select with tags for selected values. What SlimSelect reads out — the tags'
        # remove buttons, the clear button, the count of results — follows `locale`.
        # @param locale select { choices: [en, es] }
        def multiple(locale: 'en')
          render_with_template(
            template: 'bali/form/slim_select/previews/multiple',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Many Selected
        # Past 20 values SlimSelect replaces the chips with one count, `max_values_message:`.
        # Its default is Bali's translation: switch `locale` to see it.
        # @param locale select { choices: [en, es] }
        def many_selected(locale: 'en')
          rooms = (1..27).map { |n| ["Room #{n}", n] }

          render_with_template(
            template: 'bali/form/slim_select/previews/many_selected',
            locals: { model: form_record, options: rooms }
          )
        end

        # @label Addable
        # Allows users to add new options that don't exist in the list
        # @param locale select { choices: [en, es] }
        def addable(locale: 'en')
          render_with_template(
            template: 'bali/form/slim_select/previews/addable',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Remote (AJAX)
        # Fetches options from a remote URL as user types
        def remote
          render_with_template(
            template: 'bali/form/slim_select/previews/remote',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Remote scoped by another field
        # The remote search carries a fixed parameter and one taken from the select above
        # it, so picking a family narrows what the search can find (#1084).
        def remote_dependent
          render_with_template(
            template: 'bali/form/slim_select/previews/remote_dependent',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Remote with a prompt
        # The prompt is SlimSelect's placeholder, selected while nothing else is. It is not one
        # of the results: a search that finds nothing says so, and the count it reads out
        # leaves the placeholder out (#1389).
        def remote_with_prompt
          render_with_template(
            template: 'bali/form/slim_select/previews/remote_with_prompt',
            locals: { model: form_record }
          )
        end

        # @label Remote with a blank
        # `include_blank:` with `allow_deselect_option: true`: the ✕ goes back to the blank,
        # whether the value came from the seed or from a search.
        def remote_with_blank
          render_with_template(
            template: 'bali/form/slim_select/previews/remote_with_blank',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Written by hand
        # A SlimSelect written in the view, outside the FormBuilder, says what
        # `slim_select_field` says in the page's `lang` (#1389). A
        # `data-slim-select-*-value` written on it still wins.
        # @param lang select { choices: [en, es] }
        def hand_written(lang: 'en')
          render_with_template(
            template: 'bali/form/slim_select/previews/hand_written',
            locals: { model: form_record, options: OPTIONS, lang: lang }
          )
        end

        # @label Inside a Modal or Drawer
        # Both panels are rendered closed with the page, so every select here connects
        # before its `<dialog>` is shown with `showModal()`. Each panel holds a select with
        # local options and one with a remote search.
        def in_dialog
          render_with_template(
            template: 'bali/form/slim_select/previews/in_dialog',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Allow Deselect
        # Single select with X button to clear selection
        def allow_deselect
          render_with_template(
            template: 'bali/form/slim_select/previews/allow_deselect',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Optional, with a blank
        # `include_blank:` offers the blank as a value, so the ✕ goes back to it. `prompt:` is
        # a hint shown until something is chosen: no ✕, as on a `required:` field.
        def optional_blank
          render_with_template(
            template: 'bali/form/slim_select/previews/optional_blank',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Disabled
        # Select in disabled state - cannot be interacted with
        def disabled
          render_with_template(
            template: 'bali/form/slim_select/previews/disabled',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label No Search
        # Hides the search input in the dropdown
        def no_search
          render_with_template(
            template: 'bali/form/slim_select/previews/no_search',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Select All
        # Multi-select with Select All / Deselect All buttons. `grouped` puts the options in
        # option groups, with a disabled option and a disabled group; `blank` adds an
        # `include_blank:`. Select All leaves all three out.
        # @param grouped toggle
        # @param blank toggle
        def select_all(grouped: false, blank: false)
          render_with_template(
            template: 'bali/form/slim_select/previews/select_all',
            locals: {
              model: form_record,
              options: grouped ? GROUPED_OPTIONS_WITH_DISABLED : OPTIONS,
              include_blank: ('Any option' if blank)
            }
          )
        end

        # @label Placeholder
        # Custom placeholder text
        def placeholder
          render_with_template(
            template: 'bali/form/slim_select/previews/placeholder',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Hide Selected
        # Multi-select that hides already selected options from the dropdown
        def hide_selected
          render_with_template(
            template: 'bali/form/slim_select/previews/hide_selected',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Search by words
        # The local search finds every word typed, in any order, ignoring case and accents:
        # «juan perez» finds «Juan Carlos Pérez López», and «rocio» «Rocío Almazán Ortiz».
        def search_by_words
          render_with_template(
            template: 'bali/form/slim_select/previews/default',
            locals: { model: form_record, options: PEOPLE }
          )
        end

        # @label Ready event
        # Each "Add a group" inserts a select from a `<template>` and focuses it on
        # `bali:slim-select:ready`, the first moment its widget exists.
        def ready_event
          render_with_template(
            template: 'bali/form/slim_select/previews/ready_event',
            locals: { model: form_record, groups: GROUPS }
          )
        end

        # @label Search Highlight
        # Highlights matching text in search results
        def search_highlight
          render_with_template(
            template: 'bali/form/slim_select/previews/search_highlight',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Option Groups
        # Options organized into groups
        def optgroups
          render_with_template(
            template: 'bali/form/slim_select/previews/optgroups',
            locals: { model: form_record, grouped_options: GROUPED_OPTIONS }
          )
        end

        # @label Custom HTML
        # Options with custom HTML content (badges, icons, etc.) — after a blank, and inside
        # option groups too.
        def custom_html
          render_with_template(
            template: 'bali/form/slim_select/previews/custom_html',
            locals: { model: form_record, html_options: HTML_OPTIONS }
          )
        end

        # @label Options of several lines
        # Eight options whose markup wraps to three lines each (a name, tags and a line of
        # metadata), more than the list's 240 px holds: each keeps the height of its text and
        # the list scrolls.
        def multiline_options
          render_with_template(
            template: 'bali/form/slim_select/previews/multiline_options',
            locals: { model: form_record, options: build_multiline_options }
          )
        end

        # @label Team Member Selector
        # Rich dropdown with avatars, names, and roles - demonstrates custom HTML capabilities
        def team_member_selector
          render_with_template(
            template: 'bali/form/slim_select/previews/team_member_selector',
            locals: { model: form_record, team_options: build_team_options }
          )
        end

        # @label Open Position Up
        # Dropdown opens upward instead of downward
        def open_position_up
          render_with_template(
            template: 'bali/form/slim_select/previews/open_position_up',
            locals: { model: form_record, options: OPTIONS }
          )
        end

        # @label Wide Content
        # By default, SlimSelect locks the dropdown to the trigger's width, so long
        # option labels wrap awkwardly. Pass `content_width:` to forward SlimSelect's
        # `contentWidth` setting:
        #
        # - `">240px"` -> minimum width of 240px, grows to fit content
        # - `"<500px"` -> caps at 500px
        # - `"320px"` or `"auto"` -> fixed width
        def wide_content
          long_options = [
            ['ASISTENCIA EJECUTIVA SR - DIRECCIÓN GENERAL COORDINACIÓN', '1'],
            ['GERENCIA DE TECNOLOGÍA DE INFORMACIÓN Y TRANSFORMACIÓN DIGITAL', '2'],
            ['SUBDIRECCIÓN DE OPERACIONES Y LOGÍSTICA INTERNACIONAL', '3'],
            ['COORDINACIÓN DE RECURSOS HUMANOS Y DESARROLLO ORGANIZACIONAL', '4']
          ]

          render_with_template(
            template: 'bali/form/slim_select/previews/wide_content',
            locals: { model: form_record, options: long_options }
          )
        end

        private

        def build_multiline_options
          (1..8).map do |number|
            name = "Supplier onboarding and tax validation for region #{number}"
            inner_html = <<~HTML.squish
              <div class="flex flex-col gap-1">
                <span class="font-medium text-sm">#{name}</span>
                <span class="flex gap-1"><span class="badge badge-ghost badge-sm">Procedure</span><span class="badge badge-ghost badge-sm">Draft</span></span>
                <span class="text-xs text-base-content/60">Accounts payable · revision #{number}</span>
              </div>
            HTML

            [name, "flow-#{number}", { 'data-inner-html' => inner_html }]
          end
        end

        def build_team_options
          TEAM_MEMBERS.map do |member|
            inner_html = <<~HTML.squish
              <div class="flex items-center gap-3 py-1">
                <div class="avatar placeholder">
                  <div class="#{member[:color]} text-neutral-content w-8 h-8 rounded-full flex items-center justify-center">
                    <span class="text-xs font-medium">#{member[:initials]}</span>
                  </div>
                </div>
                <div class="flex flex-col">
                  <span class="font-medium text-sm">#{member[:name]}</span>
                  <span class="text-xs text-base-content/60">#{member[:role]}</span>
                </div>
              </div>
            HTML

            [member[:name], member[:name].parameterize, { 'data-inner-html' => inner_html }]
          end
        end
      end
    end
  end
end
