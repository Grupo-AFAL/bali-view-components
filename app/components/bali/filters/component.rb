# frozen_string_literal: true

module Bali
  module Filters
    class Component < ApplicationViewComponent
      include Bali::Filters::PreservedParams
      include Bali::Filters::Persistable

      attr_reader :url, :available_attributes, :apply_mode, :id, :popover, :combinator,
                  :max_groups, :turbo_stream

      # Renders the applied filter pills above the filter builder
      renders_one :applied_tags, ->(**options) do
        AppliedTags::Component.new(
          filter_groups: filter_groups,
          available_attributes: @available_attributes,
          url: @url,
          preserved_params: @preserved_params,
          **options
        )
      end

      # @param url [String] The URL to submit filters to
      # @param available_attributes [Array<Hash>] Available filterable attributes
      #   Each hash should have: { key:, label:, type:, options: (for select) }, and may carry
      #   `operators:`, `default_operator:`, `nullable:` and `host:` — `ransack: false` there, which
      #   lets it combine only with AND (see `FilterForm.filter_attribute`)
      #   Types: :text, :number, :date, :datetime, :select, :boolean
      # @param filter_groups [Array<Hash>] Initial filter state (from URL params). Without it,
      #   the `filter_form:`'s `panel_filter_groups` (its groups plus the flat conditions the
      #   panel can draw); without either, one empty group.
      # @param apply_mode [Symbol] :batch (default) or :live
      # @param combinator [Symbol, nil] :and or :or - how groups are combined, as applied.
      #   Without it, the `filter_form:`'s `applied_combinator`; without either, :and, which
      #   is painted but not re-emitted as a choice.
      # @param filter_form [Bali::FilterForm, nil] The applied state: its groups and combinator,
      #   each overridden by the explicit argument, and the flat filters the panel does not draw,
      #   which both forms re-emit. DataTable passes its own.
      # @param max_groups [Integer] Maximum number of filter groups allowed
      # @param popover [Boolean] Whether to show filters in a popover (default: true)
      # @param button_text [String] Text for the popover trigger button
      # @param search [Hash] Quick search configuration (see Bali::SearchConfig)
      #   - :fields [Array<Symbol>] Fields to search (e.g., [:name, :description])
      #   - :value [String] Current search value from URL params
      #   - :placeholder [String] Placeholder text for search input
      #   - :label [String] Accessible name for the search input (default: the placeholder)
      #   - :icon [String] Icon for the submit button (default: "search")
      #   - :width [String] Width classes for the search box
      #   - :ransack [Boolean] false for a search the host applies: it travels as `q[<fields>]`
      #   - :html [Hash] Attributes for the `<input>`; `data:` and `class:` join Bali's own
      # @param storage_id [String] Optional storage ID indicating filters can be persisted
      # @param persist_enabled [Boolean] Whether user has opted into filter persistence
      # @param persistence_toggle [Boolean] Render the bookmark toggle inside this panel
      #   (default: true). DataTable turns it off and paints it as its own toolbar control.
      # @param drawn_elsewhere [Array<String>, #call, nil] The flat `q` keys another surface of the
      #   page draws, which the panel re-emits but does not draw. DataTable passes its simple
      #   filters' as a lambda when it paints that row, read at render so the order of the two
      #   slots does not matter.
      # @param turbo_stream [Boolean] Whether to accept Turbo Stream responses (default: false)
      #   When true, forms will include data-turbo-stream="true" to accept stream responses.
      #   The URL is still updated via JavaScript before form submission.
      # rubocop:disable Metrics/ParameterLists
      def initialize(
        url:,
        available_attributes:,
        filter_groups: [],
        apply_mode: :batch,
        combinator: nil,
        filter_form: nil,
        max_groups: 10,
        popover: true,
        button_text: nil,
        search: {},
        storage_id: nil,
        persist_enabled: false,
        persistence_toggle: true,
        drawn_elsewhere: nil,
        turbo_stream: false,
        preserved_params: {},
        **options
      )
        @url = url
        @preserved_params = preserved_params || {}
        @available_attributes = normalize_attributes(available_attributes)
        @explicit_filter_groups = filter_groups
        @filter_form = filter_form
        @drawn_elsewhere = drawn_elsewhere
        @apply_mode = apply_mode
        # `@applied_combinator` is nil when the state did NOT carry `q[m]`; `@combinator` keeps
        # the render default ("and"). Re-emitting the default as if the user had chosen it
        # flipped an applied OR to AND on the next round-trip.
        @applied_combinator = (combinator || filter_form&.applied_combinator).presence&.to_s
        @combinator = @applied_combinator || "and"
        @max_groups = max_groups
        @popover = popover
        @button_text = button_text
        @search = Bali::SearchConfig.wrap(search)
        @storage_id = storage_id
        @persist_enabled = persist_enabled
        @persistence_toggle = persistence_toggle
        @turbo_stream = turbo_stream
        @id = options[:id] || "filters-#{SecureRandom.hex(4)}"
      end
      # rubocop:enable Metrics/ParameterLists

      def button_text
        @button_text || I18n.t("bali_view.filters.filters_button")
      end

      def search_enabled?
        @search.enabled?
      end

      def search_value
        @search.value
      end

      def search_placeholder
        @search.placeholder || I18n.t("bali_view.filters.search_placeholder")
      end

      # The placeholder is written in here rather than left to name the box on its own, as it
      # does in SimpleFilters: the <label> wrapped around this box names it first, with the
      # empty string, or with the clear button's "Clear search" once there is text (#1282).
      def search_label
        @search.label.presence || @search.placeholder.presence || I18n.t("bali_view.filters.search_placeholder")
      end

      def search_icon
        @search.icon.presence || "search"
      end

      # The width the box WANTS, not a floor: `min-w-0` stays outside it so a
      # cramped toolbar can still shrink the field instead of overflowing.
      def search_width
        @search.width.presence || "w-full sm:w-64"
      end

      # Hides an "or" while a condition the host applies is chosen (#1684): the host narrows the
      # result after Ransack, so an "or" around it would be a union nobody computes. A Tailwind
      # variant, not a rule in index.css: `.btn` is daisyUI's, in `@layer utilities`, and a
      # `display: none` in `components` loses to it. The literal is repeated in
      # filters_controller.js#createCombinatorDivider, which Tailwind scans on its own.
      HOST_LOCKED_OR = "[.filters:has(option[data-host]:checked)_&]:hidden"
      # The line that says why, shown under the same condition.
      HOST_LOCKED_REASON = "hidden [.filters:has(option[data-host]:checked)_&]:block"

      # "q[name_or_genre_cont]"
      def search_field_name
        @search.param_name
      end

      def search_input_attributes(**own)
        @search.input_attributes(**own)
      end

      # The same rule that decides what travels and the one `FilterForm#active_filters_count`
      # counts (#1085): a `between` with both ends blank passes `present?` because it is a
      # Hash, so the badge said "1 filter" over a row that contributed not a single pair.
      def active_filter_count
        filter_groups.sum do |group|
          Array(group[:conditions]).count { |c| ActiveFilterParams.applied?(c) }
        end
      end

      def active_filters?
        active_filter_count.positive?
      end

      # The panel's attributes as JSON. condition_controller.js does not read it — it reads the
      # same operators off each attribute's <option> in condition/component.html.erb — but host
      # tests do, to assert what a panel offers.
      def attributes_json
        @available_attributes.map do |attr|
          {
            key: attr[:key].to_s,
            label: attr[:label],
            type: attr[:type].to_s,
            options: attr[:options] || [],
            operators: Operators.for_attribute(attr)
          }
        end.to_json
      end

      # Translations JSON for Stimulus controllers (combinators only for main controller)
      def translations_json
        {
          combinators: {
            and: I18n.t("bali_view.filters.combinators.and"),
            or: I18n.t("bali_view.filters.combinators.or")
          },
          combinator_toggle: I18n.t("bali_view.filters.combinator_toggle")
        }.to_json
      end

      # Hidden fields carrying the APPLIED filter state (q[g][...]/q[m]), so the quick-search
      # form preserves active filters instead of clearing them. The serialization lives in
      # `Bali::Filters::ActiveFilterParams` because a bulk action posting "act on the whole
      # filtered result" has to say WHICH result with the very same pairs.
      def active_filter_hidden_fields
        hidden_fields(active_filter_params + flat_filter_params)
      end

      # Lazy: DataTable's `drawn_elsewhere:` knows its simple filters' row only at render.
      def filter_groups
        @filter_groups ||= @explicit_filter_groups.presence || panel_groups_of(@filter_form).presence ||
                           [ default_filter_group ]
      end

      private

      def active_filter_params
        ActiveFilterParams.group_pairs(filter_groups, combinator: @applied_combinator)
      end

      def flat_filter_params
        @flat_filter_params ||= ActiveFilterParams.flatten("q" => flat_filters_of(@filter_form))
      end

      # The listing's state, and the flat filters the panel does not draw (`q[without_manager]=1`
      # from a link), so that Apply keeps them: the GET submit sends only this form's fields (#1699).
      def panel_hidden_fields
        hidden_fields(preserved_query_params + flat_filter_params)
      end

      def host_locked_reason
        tag.p(t("bali_view.filters.host_condition_and_only"), class: "#{HOST_LOCKED_REASON} text-xs text-base-content/70")
      end

      def panel_groups_of(filter_form)
        return filter_form&.filter_groups unless filter_form.respond_to?(:panel_filter_groups)

        filter_form.panel_filter_groups(except: undrawn_filter_keys)
      end

      def flat_filters_of(filter_form)
        return {} unless filter_form.respond_to?(:flat_filters_outside_panel)

        filter_form.flat_filters_outside_panel(except: preserved_filter_keys, unfolded: drawn_elsewhere_keys)
      end

      # The `q[...]` keys the host already hands the panel through `preserved_params:`
      # (gobierno-corporativo's `preserved_simple_filter_params`, on a screen that also paints
      # the simple row): they travel as they are and are drawn by that row.
      def preserved_filter_keys
        preserved_query_params.filter_map { |name, _| name[/\Aq\[([^\]]+)\]/, 1] }.uniq
      end

      # Not drawn in the panel: what `preserved_params:` already re-emits, and what another
      # surface draws, which travels as a hidden field of the panel instead.
      def undrawn_filter_keys
        preserved_filter_keys + drawn_elsewhere_keys
      end

      def drawn_elsewhere_keys
        @drawn_elsewhere_keys ||= Array(@drawn_elsewhere.respond_to?(:call) ? @drawn_elsewhere.call : @drawn_elsewhere).map(&:to_s)
      end

      def normalize_attributes(attributes)
        attributes.map do |attr|
          {
            key: attr[:key],
            label: attr[:label] || attr[:key].to_s.humanize,
            type: attr[:type] || :text,
            options: attr[:options] || [],
            operators: attr[:operators],
            default_operator: attr[:default_operator],
            nullable: attr[:nullable].presence,
            host: attr[:host].presence
          }.compact
        end
      end

      def default_filter_group
        {
          combinator: FilterGroup::Component::DEFAULT_COMBINATOR,
          conditions: [ default_condition ]
        }
      end

      def default_condition
        {
          attribute: "",
          operator: nil,
          value: ""
        }
      end
    end
  end
end
