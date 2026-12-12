# frozen_string_literal: true

module Bali
  class FilterForm
    # SimpleFiltersConfiguration provides DSL and methods for simple inline dropdown filters.
    # Unlike the complex Filters component, simple filters render as inline select dropdowns
    # without AND/OR groupings, operators, or popovers.
    #
    # @example Class-level DSL (unified filter_attribute)
    #   class DepartmentsFilterForm < Bali::FilterForm
    #     filter_attribute :legal_entity_id, type: :select, simple: true,
    #       options: -> { LegalEntity.where(id: scope.select(:legal_entity_id)).pluck(:name, :id) },
    #       blank: "All Entities"
    #
    #     # Simple UI only (the advanced popover skips it)
    #     filter_attribute :status, type: :select, simple: true, advanced: false,
    #       options: [["Active", "active"], ["Inactive", "inactive"]],
    #       blank: "All",
    #       default: "active"
    #   end
    #
    # @example Instance-level configuration
    #   FilterForm.new(Department.all, params, simple_filters: [
    #     { attribute: :status, collection: [...], blank: "All" }
    #   ])
    #
    module SimpleFiltersConfiguration
      extend ActiveSupport::Concern

      class_methods do
        # Data type (advanced Filters UI vocabulary) implied by each deprecated
        # simple_filter widget type.
        LEGACY_TYPE_FOR_INPUT = {
          select: :select, slim_select: :select, toggle_group: :select, radio_group: :select,
          boolean: :boolean, date: :date, date_range: :date, number_range: :number
        }.freeze

        # Simple filter definitions, derived from the unified filter_attribute
        # storage (entries declared with `simple: true`) and mapped to the
        # shape the SimpleFilters pipeline consumes.
        def defined_simple_filters
          filter_attributes.select { |attr| attr[:simple] }.map do |attr|
            {
              attribute: attr[:key],
              collection: attr[:options],
              blank: attr[:blank],
              label: attr[:explicit_label],
              aria_label: attr[:aria_label],
              default: attr[:default],
              type: attr[:input],
              multiple: attr[:multiple],
              # date_range filters have no single predicate (range handled via where clause)
              predicate: attr[:input] == :date_range ? nil : attr[:predicate],
              icon: attr[:icon],
              step: attr[:step],
              placeholder: attr[:placeholder],
              placeholder_min: attr[:placeholder_min],
              placeholder_max: attr[:placeholder_max],
              auto_submit: attr[:auto_submit],
              presets: attr[:presets],
              formerly: attr[:formerly]
            }
          end
        end

        # Define a simple dropdown filter for the SimpleFilters component.
        #
        # @deprecated Removed in Bali 4.0. Use {Bali::FilterForm.filter_attribute}
        #   with `simple: true, advanced: false` so one declaration feeds both
        #   filter UIs. `collection:` becomes `options:` and `type:` becomes
        #   `input:` (the data `type:` is inferred by the table below).
        def simple_filter(attribute, collection: nil, blank: nil, label: nil, default: nil,
                          type: :select, predicate: :eq, icon: nil)
          input = type.to_sym
          data_type = LEGACY_TYPE_FOR_INPUT.fetch(input, :select)

          Bali.deprecator.warn(
            "FilterForm.simple_filter is deprecated. Declare it as " \
            "`filter_attribute :#{attribute}, type: :#{data_type}, input: :#{input}, " \
            "simple: true, advanced: false` (collection: becomes options:) so the same " \
            "definition can also feed the advanced Filters popover."
          )

          filter_attribute(
            attribute,
            type: data_type,
            label: label,
            options: collection,
            simple: true,
            advanced: false,
            input: input,
            predicate: predicate,
            blank: blank,
            default: default,
            icon: icon
          )
        end
      end

      # Get the simple filters configuration.
      # Prefers instance-level simple_filters over class-level DSL.
      #
      # @return [Array<Hash>] Array of filter definitions
      def simple_filters
        @instance_simple_filters.presence || self.class.defined_simple_filters
      end

      # Check if simple filters are enabled
      #
      # @return [Boolean]
      def simple_filters_enabled?
        simple_filters.present?
      end

      # Get the full configuration for SimpleFilters component.
      # Resolves callable collections and adds current values.
      #
      # @return [Array<Hash>, nil] Filter configurations or nil if not enabled
      def simple_filters_config
        return nil unless simple_filters_enabled?

        simple_filters.map do |filter|
          type, predicate = resolve_filter_type_and_predicate(filter)

          config = {
            attribute: filter[:attribute],
            collection: resolve_collection(filter[:collection]),
            blank: resolve_definition_value(filter[:blank]),
            label: simple_filter_label(filter),
            # The control's accessible name when there is no caption (#1155). It resolves
            # like `label:` and `blank:` —a zero-arity proc is accepted— and is copied here
            # too so that an instance-level `simple_filters:` hash, which does not go through
            # the DSL, can pass it just the same.
            aria_label: resolve_definition_value(filter[:aria_label]),
            default: filter[:default],
            type: type,
            multiple: filter[:multiple],
            predicate: predicate,
            icon: filter[:icon],
            placeholder: resolve_definition_value(filter[:placeholder]),
            # Instance-level `simple_filters:` hashes reach the component through here
            # too, so `auto_submit: true` works in both shapes of the configuration.
            auto_submit: filter[:auto_submit],
            value: current_simple_filter_value(filter[:attribute], predicate)
          }

          if type == :number_range
            config[:value] = current_number_range_value(filter[:attribute])
            config[:step] = filter[:step]
            config[:placeholder_min] = resolve_definition_value(filter[:placeholder_min])
            config[:placeholder_max] = resolve_definition_value(filter[:placeholder_max])
          end

          # Normalized here and not only in `filter_attribute` because an instance-level
          # `simple_filters: [{ presets: true }]` hash never passes through the DSL.
          if filter[:presets].present?
            config[:presets] = Bali::DateRangePresets.normalize(
              filter[:presets], key: filter[:attribute], input: type
            )
          end

          config
        end
      end

      # The simple filters that are narrowing the listing right now, keyed the way
      # the query carries them (`country_eq`, `founded_year_gteq`, …).
      #
      # This is the state model for the whole simple-filters surface, and it is the
      # single place that knows how a definition turns into a key/value pair. The
      # value of a simple filter never becomes an ActiveModel attribute — it lives
      # in `@q_params` and goes straight to Ransack — so anything that wants to ask
      # "what is set?" has to come through here rather than through `attributes`.
      #
      # @param include_date_ranges [Boolean] date ranges are applied with a `where`
      #   clause rather than a Ransack predicate, so the Ransack params builder asks
      #   for them to be left out. Every other caller wants them: a date range that
      #   is cutting the result is an active filter like any other.
      # @return [Hash{String => Object}]
      def active_simple_filters(include_date_ranges: true)
        return {} unless simple_filters_enabled?

        simple_filters.each_with_object({}) do |filter, active|
          type, predicate = resolve_filter_type_and_predicate(filter)
          next if type == :date_range && !include_date_ranges

          if type == :number_range
            min, max = current_number_range_value(filter[:attribute]).values_at(:min, :max)
            active["#{filter[:attribute]}_gteq"] = min if min.present?
            active["#{filter[:attribute]}_lteq"] = max if max.present?
          else
            value = current_simple_filter_value(filter[:attribute], predicate)
            next if value.blank?

            active[simple_filter_key(filter[:attribute], predicate)] = value
          end
        end
      end

      # Check if any simple filter has an active value
      #
      # @return [Boolean]
      def simple_filters_active?
        active_simple_filters.any?
      end

      # Whether the request carried a simple filter FIELD, with or without a value.
      #
      # This is about ORIGIN, not value, and the two do not coincide: the SimpleFilters
      # form is a plain GET that submits every control it renders, so emptying a select
      # arrives as `q[genre_eq]=` — an explicit choice whose value happens to be blank.
      # {#active_simple_filters} cannot tell that apart from a URL that mentioned no
      # filter at all, and the difference decides whether the request is storing state
      # or restoring it.
      #
      # @param params [ActionController::Parameters, Hash] the `q` params as they arrived
      # @return [Boolean]
      def simple_filter_params?(params)
        return false if params.blank?

        simple_filter_param_names.any? { |key| params.key?(key) }
      end

      # Replace the simple filter values with the ones a saved view carries. A view
      # is a complete state and not a merge, so whatever came in the URL is dropped
      # — the same contract {FilterForm#apply_saved_view_state} applies to the
      # declared attributes. Values that are not a hash apply none (#1347).
      def apply_simple_filter_state(values)
        @q_params = values.is_a?(Hash) ? with_current_simple_filter_keys(values.stringify_keys) : {}
      end

      def simple_date_range_attributes
        return [] unless simple_filters_enabled?

        simple_filters.select { |f| resolve_filter_type_and_predicate(f).first == :date_range }
                      .map { |f| f[:attribute].to_sym }
      end

      def simple_filters_permitted_keys
        return [] unless simple_filters_enabled?

        simple_filters.flat_map { |filter| permitted_keys_for(filter) }
      end

      # The same keys, flattened for lookup. {#simple_filters_permitted_keys} is shaped for
      # `permit`, where a toggle group is a `{key => []}` entry rather than a bare name.
      #
      # @return [Array<String>]
      def simple_filter_param_names
        param_names_for(simple_filters_permitted_keys)
      end

      private

      def permitted_keys_for(filter)
        type, predicate = resolve_filter_type_and_predicate(filter)
        key = simple_filter_key(filter[:attribute], predicate)

        if self.class.list_input?(type, filter[:multiple])
          [ { key => [] } ]
        elsif type == :number_range
          [ "#{filter[:attribute]}_gteq", "#{filter[:attribute]}_lteq" ]
        else
          [ key ]
        end
      end

      def param_names_for(permitted_keys)
        permitted_keys.flat_map { |key| key.is_a?(Hash) ? key.keys : key }.map(&:to_s)
      end

      # The keys of a simple filter declared with `formerly:` under its current ones, from the URL,
      # a saved view or the filter memory (#1608). Before `permit`, which drops a key it does not
      # know.
      def with_current_simple_filter_keys(values)
        return values if former_simple_filter_keys.empty?

        renamed = with_current_keys(unwrap_params(values)) { |key| former_simple_filter_keys[key] }
        values.is_a?(ActionController::Parameters) ? ActionController::Parameters.new(renamed) : renamed
      end

      # Each former key of a simple filter => its current one, `state_eq` => `status_eq`.
      def former_simple_filter_keys
        @former_simple_filter_keys ||= simple_filters.each_with_object({}) do |filter, keys|
          current = param_names_for(permitted_keys_for(filter))
          Array(filter[:formerly]).each do |former|
            keys.merge!(param_names_for(permitted_keys_for(filter.merge(attribute: former))).zip(current).to_h)
          end
        end
      end

      # Resolve type and predicate from a filter hash, normalizing to symbols.
      # Date range filters have no predicate (handled via where clause).
      def resolve_filter_type_and_predicate(filter)
        type = filter[:type]&.to_sym || :select
        predicate = filter[:predicate] || (type == :date_range ? nil : :eq)
        [ type, predicate ]
      end

      # Add simple filter values to Ransack params
      # Called from FilterForm#ransack_params
      def add_simple_filter_params(params)
        params.merge!(active_simple_filters(include_date_ranges: false))
      end

      # The key a simple filter travels under. `predicate` is nil for a date range,
      # which has no single Ransack predicate.
      def simple_filter_key(attribute, predicate)
        predicate.present? ? "#{attribute}_#{predicate}" : attribute.to_s
      end

      # Get current value for a simple filter from params. One the query cannot take is
      # read as emptied, not as absent: absent, the row paints the filter's `default:`,
      # which this request does not apply (#1351).
      def current_simple_filter_value(attribute, predicate = :eq)
        key = simple_filter_key(attribute, predicate)

        # 1. Try raw params first (for non-persisted immediate feedback)
        value = nil
        value = @q_params[key] || @q_params[key.to_sym] if defined?(@q_params) && @q_params.present?

        # 2. Try instance attribute (for persisted/restored values)
        value ||= send(key) if attributes_initialized? && respond_to?(key)
        value = value.compact_blank if value.is_a?(Array)

        queryable_condition?(key, value) ? value : ""
      end

      # Whether this form has run ActiveModel's own initializer yet.
      #
      # `respond_to?` on an ActiveModel raises before it has: the dispatch reads
      # `@attributes`, which `super(attributes)` sets at the very END of
      # {FilterForm#initialize}. The persistence write asks for the active simple filters
      # from inside `fetch_stored_filter_state`, which necessarily runs before that — what
      # it writes is part of what it then hands to `super`.
      #
      # Nothing is lost by skipping the fallback there: at that point everything the request
      # carries still lives in `@q_params`, which step 1 already read. The fallback exists
      # for the render that comes after, where a value restored into a declared attribute is
      # the only copy left.
      def attributes_initialized?
        defined?(@attributes) && !@attributes.nil?
      end

      # Get current min/max values for a number_range filter from params
      def current_number_range_value(attribute)
        {
          min: current_simple_filter_value(attribute, :gteq),
          max: current_simple_filter_value(attribute, :lteq)
        }
      end

      # Resolve collection — arrays pass through; zero-arity procs run with
      # instance_exec (see FilterForm#resolve_definition_value), so class-level
      # lambdas can build collections narrowed to the policy scope via `scope`.
      def resolve_collection(collection)
        resolve_definition_value(collection)
      end

      # Infer label from attribute name using I18n or humanization
      # `label: false` means "I want no caption"; `nil` or absent still means "derive it".
      # With the `||` that used to be here both were falsy and both fell through to the
      # derivation, so there was no way to ask for a filter without a caption. The template
      # does know not to paint it —`if filter[:label].present?`— what kept an empty caption
      # from ever reaching it was this.
      #
      # It matters because the derived one is usually worse than nothing:
      # `infer_simple_filter_label` humanizes the RANSACK attribute name, not the field's, so
      # a `simple_filter :roles_name` with no `label:` paints "Roles name" —the predicate,
      # humanized and in English— in a Spanish UI; the I18n fallback does not reach there
      # either, because `roles_name` is not a model attribute but a path through an
      # association.
      #
      # The sentinel is `false` and NOT the absence of the key, even though telling "it was
      # not passed to me" apart would be more elegant: it cannot be done. `simple_filter`
      # delegates to `filter_attribute`, which always stores `explicit_label: label`, and
      # `defined_simple_filters` rebuilds the hash with a fixed `label:`. Which means
      # `filter.key?(:label)` is ALWAYS true and, used as the condition, would leave every
      # filter without a caption. `explicit_label` does keep the `false`, and that is what
      # makes this path work.
      #
      # The advanced panel's label is left alone: `filter_attributes` stores
      # `label: label || key.to_s.humanize` separately, so a popover row still has a name,
      # which is what is needed there.
      def simple_filter_label(filter)
        return nil if filter[:label] == false

        resolve_definition_value(filter[:label]) || infer_simple_filter_label(filter[:attribute])
      end

      def infer_simple_filter_label(attribute)
        # Try model-specific I18n first
        if respond_to?(:scope) && scope.respond_to?(:model)
          model_name = scope.model.model_name.i18n_key
          i18n_key = "activerecord.attributes.#{model_name}.#{attribute}"
          translated = I18n.t(i18n_key, default: nil)
          return translated if translated
        end

        # Fallback to humanized attribute name
        attribute.to_s.humanize
      end
    end
  end
end
