# frozen_string_literal: true

module Bali
  module DataTable
    module SimpleFilters
      class Preview < ApplicationViewComponentPreview
        # @label Default
        # Simple inline filters for CRUD views.
        # Unlike the complex Filters component, SimpleFilters renders as inline
        # select dropdowns without popovers, AND/OR groupings, or operator selection.
        #
        # @param status select { choices: ["", active, inactive] }
        # @param category select { choices: ["", electronics, books, clothing] }
        def default(status: '', category: '')
          filters = [
            {
              attribute: :status,
              collection: [%w[Active active], %w[Inactive inactive]],
              blank: 'All Statuses',
              label: 'Status',
              value: status.presence
            },
            {
              attribute: :category,
              collection: [%w[Electronics electronics], %w[Books books],
                           %w[Clothing clothing]],
              blank: 'All Categories',
              label: 'Category',
              value: category.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: status.present? || category.present?
          )
        end

        # @label With Default Values
        # Filters can have default values that are pre-selected.
        def with_defaults
          filters = [
            {
              attribute: :status,
              collection: [%w[Active active], %w[Inactive inactive], %w[Pending pending]],
              blank: 'All Statuses',
              label: 'Status',
              default: 'active',
              value: nil
            },
            {
              attribute: :priority,
              collection: [%w[High high], %w[Medium medium], %w[Low low]],
              blank: 'All Priorities',
              label: 'Priority',
              default: nil,
              value: nil
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: false
          )
        end

        # @label Single Filter
        # SimpleFilters works with just one filter too.
        # @param status select { choices: ["", active, inactive, pending] }
        def single_filter(status: '')
          filters = [
            {
              attribute: :status,
              collection: [%w[Active active], %w[Inactive inactive], %w[Pending pending]],
              blank: 'All',
              label: 'Status',
              value: status.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: status.present?
          )
        end

        # @label With Search
        # Combines a text search input with dropdown filters.
        # The search input renders before the dropdowns and submits together
        # in a single GET request.
        #
        # @param search_text text
        # @param status select { choices: ["", active, inactive] }
        # @param category select { choices: ["", electronics, books, clothing] }
        def with_search(search_text: '', status: '', category: '')
          filters = [
            {
              attribute: :status,
              collection: [%w[Active active], %w[Inactive inactive]],
              blank: 'All Statuses',
              label: 'Status',
              value: status.presence
            },
            {
              attribute: :category,
              collection: [%w[Electronics electronics], %w[Books books],
                           %w[Clothing clothing]],
              blank: 'All Categories',
              label: 'Category',
              value: category.presence
            }
          ]

          search = {
            fields: [:name],
            value: search_text.presence,
            placeholder: 'Search by name...',
            label: 'Search records by name',
            icon: 'search'
          }

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: search_text.present? || status.present? || category.present?,
            search: search
          )
        end

        # @label Search Only
        # SimpleFilters can render with just a search input and no dropdowns.
        # Use the `width` option to control how wide the search input is.
        # Default is `w-48 sm:w-96`. Use `flex-1` for full available width.
        #
        # @param search_text text
        # @param width select { choices: ["w-48 sm:w-96", "w-64 sm:w-full", "flex-1"] }
        def search_only(search_text: '', width: 'w-48 sm:w-96')
          search = {
            fields: [:name],
            value: search_text.presence,
            placeholder: 'Search records...',
            label: 'Search records',
            width: width
          }

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: [],
            search: search
          )
        end

        # @label Host Search
        # `ransack: false` makes the box the host's: it submits `q[name]`, Bali draws, counts,
        # saves and restores it, and the host applies its own rule to `search_value` (word by
        # word, accent-insensitive). `html:` reaches the `<input>`; here a native `<datalist>`
        # suggests while typing, and a Stimulus controller of the host's would go the same way.
        #
        # @param search_text text
        def host_search(search_text: '')
          render_with_template(
            template: 'bali/data_table/simple_filters/previews/host_search',
            locals: { search_text: search_text.presence }
          )
        end

        # @label Toggle Group
        # Segmented button groups for filters with a small number of choices.
        #
        # @param kind select { choices: [public, private], multi: true }
        # @param categories select { choices: [electronics, books, clothing], multi: true }
        def toggle_group(kind: [], categories: [])
          filters = [
            {
              attribute: :kind,
              collection: [%w[Public public], %w[Private private]],
              label: 'Kind',
              type: :toggle_group,
              predicate: :in,
              value: kind.presence
            },
            {
              attribute: :category,
              collection: [%w[Electronics electronics], %w[Books books],
                           %w[Clothing clothing]],
              label: 'Categories',
              type: :toggle_group,
              predicate: :in,
              value: categories.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: kind.present? || categories.present?
          )
        end

        STATUS_CHOICES = [%w[Draft draft], %w[Published published], %w[Archived archived]].freeze
        KIND_CHOICES = [%w[Public public], %w[Private private]].freeze
        GENRE_CHOICES = [%w[Action action], %w[Comedy comedy], %w[Drama drama]].freeze

        # @label Auto Submit
        # Pills and selects that filter on change. `auto_submit: true` per filter
        # mounts `submit-on-change` on the row and wires that filter's controls to
        # it, so there is nothing left to press — the Filter button stays for the
        # filters that did not opt in (#996 added the native select: its change
        # fires when the menu closes on a selection, a completed choice).
        #
        # The form GETs this same URL and the template reads the values back out of the
        # `q` params, so the row really round-trips: the query string below is what the
        # last click sent, and the pills come back showing it. No Lookbook `@param`s
        # here for that reason — the state of this preview is the query string.
        def auto_submit
          render_with_template(
            template: 'bali/data_table/simple_filters/previews/auto_submit',
            locals: {
              status_choices: Bali::DataTable::SimpleFilters::Preview::STATUS_CHOICES,
              kind_choices: Bali::DataTable::SimpleFilters::Preview::KIND_CHOICES,
              genre_choices: Bali::DataTable::SimpleFilters::Preview::GENRE_CHOICES
            }
          )
        end

        # @label Date Range
        # Single date picker that selects a range of dates. Its placeholder is the caption
        # unless the filter declares `placeholder:` (`filter_attribute placeholder:` on a
        # FilterForm).
        #
        # @param created_at text
        # @param placeholder text
        def date_range(created_at: '', placeholder: 'Select dates')
          filters = [
            {
              attribute: :created_at,
              label: 'Created between',
              type: :date_range,
              placeholder: placeholder.presence,
              value: created_at.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: created_at.present?
          )
        end

        # @label Date Range Presets
        # `presets:` turns the range picker into a period select — "This month" instead of
        # two dates — with the picker behind its "Custom…" option.
        #
        # The chosen token travels in the SAME param the explicit range does
        # (`q[created_at]=this_month`) and `Bali::Types::DateRangeValue` resolves it against
        # `Time.zone` on every query. That is why a saved view built on one still means
        # "this month" next month, which a stored pair of dates cannot.
        #
        # Pass `presets: true` for every token in `Bali::DateRangePresets::TOKENS`, or an
        # array to pick and order them. Only `date_range` takes them: "this week" is not a
        # value a single date can hold.
        #
        # @param created_at select { choices: ["", today, this_week, this_month, last_7_days, last_30_days, explicit_range] }
        def date_range_presets(created_at: '')
          filters = [
            {
              attribute: :created_at,
              label: 'Created between',
              type: :date_range,
              icon: 'calendar',
              presets: %i[today this_week this_month last_7_days last_30_days],
              value: created_at == 'explicit_range' ? explicit_range : created_at.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: created_at.present?
          )
        end

        # @label Boolean Toggle
        # On/off toggle for boolean columns like "active", "published", or "featured".
        #
        # @param featured toggle
        # @param published toggle
        def boolean_toggle(featured: false, published: false)
          filters = [
            {
              attribute: :featured,
              label: 'Featured',
              type: :boolean,
              value: featured ? 'true' : nil
            },
            {
              attribute: :published,
              label: 'Published',
              type: :boolean,
              value: published ? 'true' : nil
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: featured || published
          )
        end

        # @label Radio Group
        # Single-select segmented buttons — like toggle group but only one choice at a time.
        #
        # @param status select { choices: ["", draft, published, archived] }
        def radio_group(status: '')
          filters = [
            {
              attribute: :status,
              collection: [%w[Draft draft], %w[Published published], %w[Archived archived]],
              label: 'Status',
              type: :radio_group,
              value: status.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: status.present?
          )
        end

        # @label Number Range
        # Min/max inputs for numeric columns like price, quantity, or age.
        #
        # @param min number
        # @param max number
        def number_range(min: nil, max: nil)
          filters = [
            {
              attribute: :amount,
              label: 'Amount',
              type: :number_range,
              icon: 'dollar-sign',
              step: 1,
              placeholder_min: 'Min',
              placeholder_max: 'Max',
              value: { min: min, max: max }
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: min.present? || max.present?
          )
        end

        # @label With Icons
        # Filters can have icons to save space and provide visual context.
        #
        # @param status select { choices: [0, 1, 2] }
        # @param country select { choices: ["", USA, UK, France, Germany] }
        # @param owner select { choices: ["", ana, beto, carla] }
        def with_icons(status: nil, country: '', owner: '')
          filters = [
            {
              attribute: :country,
              collection: [%w[USA USA], %w[UK UK], %w[France France], %w[Germany Germany]],
              blank: 'All Countries',
              label: 'Country',
              icon: 'globe',
              value: country.presence
            },
            {
              attribute: :owner_id,
              collection: [%w[Ana ana], %w[Beto beto], %w[Carla carla]],
              blank: 'All owners',
              label: 'Owner',
              icon: 'user',
              type: :slim_select,
              value: owner.presence
            },
            {
              attribute: :status,
              collection: [['Active', 0], ['Inactive', 1], ['Pending', 2]],
              label: 'Status',
              type: :toggle_group,
              predicate: :in,
              value: status.presence
            }
          ]

          search = {
            fields: [:name],
            value: nil,
            placeholder: 'Search...',
            label: 'Search records',
            icon: 'search'
          }

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            search: search,
            show_clear: status.present? || country.present? || owner.present?
          )
        end

        # @label Slim Select
        # `type: :slim_select` swaps the native dropdown for a searchable one. SlimSelect
        # clips the real `<select>` to 1x1 and draws its own `div[role="combobox"]`, so before
        # SlimSelect 3.5 the caption's `<label for>` never reaches the control the user
        # operates — that is why this row also emits `aria-labelledby` pointing at the caption.
        #
        # @param owner select { choices: ["", ana, beto, carla] }
        def slim_select(owner: '')
          filters = [
            {
              attribute: :owner_id,
              collection: [%w[Ana ana], %w[Beto beto], %w[Carla carla]],
              blank: 'All owners',
              label: 'Owner',
              type: :slim_select,
              value: owner.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: owner.present?
          )
        end

        # @label Multiple (chips)
        # `multiple: true` lets a `slim_select` hold several values, shown as chips — the
        # multi-value filter for a list too long for `toggle_group` pills. It sends a list
        # (`q[country_in][]`), so it takes a list predicate, `:in` or `:not_in`. In the
        # `filter_attribute` DSL, `type: :select, multiple: true` picks the `slim_select`
        # on its own.
        #
        # @param countries select { choices: [USA, UK, France, Germany, Japan, India], multi: true }
        def multiple(countries: [])
          filters = [
            {
              attribute: :country,
              collection: %w[USA UK France Germany Japan India].map { |country| [ country, country ] },
              blank: 'All countries',
              label: 'Countries',
              type: :slim_select,
              multiple: true,
              predicate: :in,
              value: countries.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: countries.present?
          )
        end

        # @label Uncaptioned (label: false)
        # `label: false` drops the caption over the control — for a row that is already
        # self-explanatory, or one too narrow for a two-line filter. The control still has
        # to have an accessible name, so Bali resolves one: the caption where there is one,
        # then `aria_label:`, and failing both the blank option's own text.
        #
        # **Write `aria_label:`.** Falling back to `blank:` is the safety net that keeps a
        # control from shipping nameless, not the thing to aim for: it names the control
        # with the same text it reads out as its VALUE, so the year select below announces
        # "All years, All years". It is left on the net here on purpose, to show what that
        # sounds like next to the five that name themselves.
        #
        # Open the accessibility pane on each control: none of them is a bare "combo box".
        # A filter with no caption, no `aria_label:` and no `blank:` to fall back on logs a
        # `[Bali]` warning in development instead of rendering nameless.
        def uncaptioned
          filters = [
            {
              attribute: :year,
              collection: [%w[2026 2026], %w[2025 2025], %w[2024 2024]],
              blank: 'All years',
              label: false
            },
            {
              attribute: :area_id,
              collection: [%w[Finance finance], %w[People people]],
              blank: 'All areas',
              label: false,
              aria_label: 'Responsible area'
            },
            {
              attribute: :owner_id,
              collection: [%w[Ana ana], %w[Beto beto]],
              blank: 'All owners',
              label: false,
              aria_label: 'Owner',
              type: :slim_select
            },
            {
              attribute: :signed_on,
              label: false,
              type: :date,
              aria_label: 'Signature date'
            },
            {
              attribute: :created_at,
              label: false,
              type: :date_range,
              icon: 'calendar',
              aria_label: 'Creation date',
              presets: %i[today this_week this_month]
            },
            {
              attribute: :featured,
              label: false,
              type: :boolean,
              aria_label: 'Featured only'
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(url: '/lookbook', filters: filters)
        end

        # @label With Persistence
        # A bookmark toggle appears next to the actions when `storage_id` is set,
        # letting users opt into persisting their filters across visits. The
        # preference is stored in localStorage + a cookie by the
        # `filter-persistence` controller (mirrors Bali::Filters).
        #
        # @param status select { choices: ["", active, inactive] }
        # @param persist_enabled toggle
        def with_persistence(status: '', persist_enabled: false)
          filters = [
            {
              attribute: :status,
              collection: [%w[Active active], %w[Inactive inactive]],
              blank: 'All Statuses',
              label: 'Status',
              value: status.presence
            }
          ]

          render Bali::DataTable::SimpleFilters::Component.new(
            url: '/lookbook',
            filters: filters,
            show_clear: status.present?,
            storage_id: 'lookbook_simple_filters',
            persist_enabled: persist_enabled
          )
        end

        private

        # The picker splits a range on the locale's separator (" to ", " a "), so a range
        # spelled out among the choices above keeps only its first date in the other locale.
        def explicit_range
          %w[2026-01-01 2026-03-31].join(Bali::Types::DateRangeValue.separator)
        end
      end
    end
  end
end
