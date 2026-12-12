# frozen_string_literal: true

module Bali
  class FilterForm
    # FilterGroupParser handles parsing of Ransack grouping params (q[g][...])
    # into structured filter groups for the Filters component.
    #
    # Ransack groupings support complex AND/OR conditions:
    #   q[g][0][name_cont]=john&q[g][0][status_eq]=active&q[g][0][m]=or
    #
    # This module parses these into a component-friendly structure:
    #   [{ combinator: 'or', conditions: [{attribute: 'name', ...}, ...] }]
    #
    # A group that arrives without `m` (or with one that is not a combinator) is read as
    # AND — `Bali::Filters::FilterGroup::Component::DEFAULT_COMBINATOR` — because that is
    # what Ransack applies to it; the panel used to paint OR over a query that was
    # already the intersection (#1121).
    #
    module FilterGroupParser
      # The two values Ransack's `m` accepts. `q[m]` arrives from the URL and from stored
      # payloads (filter cache, saved views), and what lands in @combinator is re-emitted —
      # hidden fields, cached state, saved-view payloads, and the Filters controller's
      # innerHTML — so anything outside this list collapses to nil instead of traveling.
      COMBINATORS = %w[and or].freeze
      extend ActiveSupport::Concern

      # Longest first, so an operator that ends another (`cont` in `not_i_cont`, `null` in
      # `not_null`) never wins. The `i_` twins come from RansackParamName, which
      # `PanelConditions#current_condition_key` reads; the four that take no value, from
      # RansackParamName::VALUELESS.
      RANSACK_OPERATORS = (%w[not_cont not_eq not_in not_start not_end gteq lteq cont start end matches eq gt lt in] +
                           RansackParamName::CASE_INSENSITIVE.values +
                           RansackParamName::VALUELESS).sort_by { -it.length }.freeze

      # Parse the current filter state into a structure for Filters component.
      # Automatically extracts filter groups from Ransack grouping params (q[g][...]).
      #
      # @return [Array<Hash>] Array of filter groups, each with :combinator and :conditions
      # @example Return structure
      #   [
      #     {
      #       combinator: 'or',
      #       conditions: [
      #         { attribute: 'name', operator: 'cont', value: 'john' },
      #         { attribute: 'status', operator: 'eq', value: 'active' }
      #       ]
      #     }
      #   ]
      def filter_groups
        return [] if applied_groupings.blank?

        applied_groupings.map do |_index, group_params|
          parse_filter_group(group_params.deep_symbolize_keys)
        end
      end

      # Get the top-level combinator that determines how filter groups are combined.
      #
      # @return [String] 'and' or 'or'
      def combinator
        applied_combinator || "and"
      end

      # The combinator just as it arrived (nil when the URL/state carried no `q[m]`), unlike
      # `combinator`, which collapses nil to the "and" default. Whoever re-emits the state
      # needs to tell "the user chose AND" apart from "nobody chose anything": re-emitting the
      # default as if it were a choice turns an applied OR into AND on the next round-trip.
      def applied_combinator
        @combinator.present? && host_conditions.any? ? "and" : @combinator
      end

      # The advanced panel's conditions that really do narrow the listing, as a flat list (the
      # group a condition belongs to does not change whether it counts).
      #
      # It exists because the advanced panel travels APART from the rest: its conditions are
      # `q[g][N][attr_pred]`, while the `filter_attribute`s, the simple filters and the quick
      # search live flat under `q` and are what `active_filters` answers. That hash cannot
      # include them without breaking —it is re-emitted as `q[...]` pairs, so a group
      # condition would go out TWICE, flat and nested—, so the nested half is counted from
      # here and `active_filters?` adds the two together (#1085).
      #
      # What counts as applied is decided by `ActiveFilterParams.applied?`, which is the same
      # rule that decides what TRAVELS. Were we to count with a rule of our own, an empty
      # `between` would say "filtered" without contributing a single pair to the query.
      def applied_filter_conditions
        filter_groups.flat_map do |group|
          Array(group[:conditions]).select do |condition|
            Bali::Filters::ActiveFilterParams.applied?(condition)
          end
        end
      end

      # Get detailed information about each active filter condition.
      # Useful for displaying filter pills/tags with human-readable labels.
      #
      # @return [Array<Hash>] Array of filter details with metadata
      def active_filter_details
        details = []
        filter_groups.each_with_index do |group, group_idx|
          group[:conditions].each_with_index do |condition, condition_idx|
            next if condition[:value].blank?

            attr_config = available_attributes.find do |a|
              a[:key].to_s == condition[:attribute].to_s
            end

            details << {
              group_index: group_idx,
              condition_index: condition_idx,
              attribute: condition[:attribute],
              attribute_label: attr_config&.dig(:label) || condition[:attribute].to_s.humanize,
              operator: condition[:operator],
              value: condition[:value],
              value_label: (format_filter_value(condition[:value], attr_config) unless Bali::Filters::Operators.valueless?(condition[:operator]))
            }
          end
        end
        details
      end

      private

      def sanitized_combinator(value)
        value = value.to_s
        COMBINATORS.include?(value) ? value : nil
      end

      # Parse a single filter group from Ransack params into component structure.
      def parse_filter_group(group_params)
        combinator = sanitized_combinator(group_params[:m]) ||
                     Bali::Filters::FilterGroup::Component::DEFAULT_COMBINATOR
        conditions = group_params.except(:m).filter_map do |key, value|
          attribute, operator = parse_condition_key(key.to_s)
          next unless attribute
          # A form that declares no attributes lets `owner_null=0` through to Ransack, which
          # reads it as "is not empty": the panel must not draw "is empty" over it (#1613).
          next if Bali::Filters::Operators.valueless?(operator) && !Bali::Filters::Operators.asks_empty?(value)

          { attribute: attribute, operator: operator, value: value }
        end
        conditions = fold_ranges(conditions) if combinator == "and"

        { combinator: combinator, conditions: conditions.presence || [ default_filter_condition ] }
      end

      # The panel's "between" travels as a `gteq` and an `lteq` (`ActiveFilterParams`), and the
      # panel paints what this returns, which its next submit applies (#1528).
      def fold_ranges(conditions)
        conditions.group_by { |condition| condition[:attribute] }.flat_map do |attribute, own|
          bounds = own.to_h { |condition| condition.values_at(:operator, :value) }
          next own unless bounds.keys.sort == %w[gteq lteq] && range_attribute?(attribute)

          [ { attribute: attribute, operator: "between", value: { start: bounds["gteq"], end: bounds["lteq"] } } ]
        end
      end

      # An attribute the form does not offer folds as it always did: its panel takes its
      # attributes in the view (`with_filters_panel(available_attributes:)`, the dummy's
      # admin/movies), whose types the form cannot see.
      def range_attribute?(attribute)
        offered = available_attributes.find { |candidate| candidate[:key].to_s == attribute }
        offered.nil? || Bali::Filters::Operators.for_attribute(offered).any? { |operator| operator[:range] }
      end

      # Parse a Ransack condition key like "name_cont" or "created_at_gteq"
      # into [attribute, operator] pair.
      def parse_condition_key(key)
        RANSACK_OPERATORS.each do |op|
          if key.end_with?("_#{op}")
            attr = key.sub(/_#{op}$/, "")
            return [ attr, op ]
          end
        end

        nil
      end

      # Default empty condition for new filter groups
      def default_filter_condition
        { attribute: "", operator: nil, value: "" }
      end

      # Format a filter value for display, resolving select option labels
      # rubocop:disable Metrics/CyclomaticComplexity
      def format_filter_value(value, attr_config)
        return value if attr_config.nil?
        return value unless attr_config[:type]&.to_sym == :select

        option = attr_config[:options]&.find do |opt|
          opt_value = opt.is_a?(Array) ? opt[1] : opt
          opt_value.to_s == value.to_s
        end

        option.is_a?(Array) ? option[0] : (option || value)
      end
      # rubocop:enable Metrics/CyclomaticComplexity
    end
  end
end
