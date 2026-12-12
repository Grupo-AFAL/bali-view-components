# frozen_string_literal: true

module Bali
  class FilterForm
    # Only what the advanced panel can write reaches Ransack (#1346). `q[g]` also arrives from
    # a hand-written URL, a saved view or the filter cache, and with the last two a condition
    # that breaks the query is a 500 on every visit: a NUL byte (Postgres: `string contains
    # null byte`), an id past its column inside an `_in` (`ActiveModel::RangeError` on either
    # engine), a text operator on a ransacker that answers only a select's four (identity's
    # `AppPermission::HeldRoles`). A nested `g` or Ransack's `c` filtered while the panel
    # painted an empty row. None of them is a filter now.
    module PanelConditions
      extend ActiveSupport::Concern

      # Postgres refuses a NUL in a string. The rest go too: a form post rewrites a line break
      # (LF to CRLF), so "select all N" re-emitting one would act on another set than the
      # listing showed.
      CONTROL_CHARACTER = /[[:cntrl:]]/

      # `filter_groups` plus the flat state the panel can draw, as one more AND group. A bookmark
      # or a dashboard link writes `q[status_eq]`, which filters as a simple filter or an
      # `attribute`; the panel drew an empty row over it and Apply sent that row instead (#1699).
      # Under an OR between groups the extra group would change the query, so there nothing
      # folds and {#flat_filters_outside_panel} carries it all.
      #
      # @param except [Array<String>] flat keys the page already re-emits on its own: the host's
      #   `preserved_params:` on a screen that also paints the simple row
      # @return [Array<Hash>] the shape of {FilterGroupParser#filter_groups}
      def panel_filter_groups(except: [])
        # A boolean `attribute` casts `"false"` to `false`, which `ActiveFilterParams.applied?`
        # reads as blank: drawn, it would be neither counted nor re-emitted. Folded as the
        # string the panel's own select writes.
        folded = panel_foldable_filters(except).transform_values { |value| value == false ? "false" : value }
        return filter_groups if folded.empty?

        filter_groups + [ parse_filter_group(folded.merge("m" => "and").deep_symbolize_keys) ]
      end

      # The flat state {#panel_filter_groups} leaves out (a bare scope key, an `advanced: false`
      # filter, a date range), keyed as it travels under `q`: the panel re-emits it so that Apply
      # does not drop it. The quick search is not here; its box carries it.
      #
      # @param except [Array<String>] as in {#panel_filter_groups}
      # @param unfolded [Array<String>] keys another surface draws: kept here, never folded
      # @return [Hash{String => Object}]
      def flat_filters_outside_panel(except: [], unfolded: [])
        flat_filter_state(except).except(*panel_foldable_filters(except + unfolded.map(&:to_s)).keys)
      end

      # The panel's conditions on a `filter_attribute ..., ransack: false`, for the host to
      # apply: `[{ attribute: "pending_for", operator: "eq", value: "7" }]`. A select's value
      # is one of its `options:`; anything else never reaches here.
      #
      # @return [Array<Hash>]
      def host_conditions
        return [] if host_attribute_keys.empty?

        applied_filter_conditions.select { |condition| host_attribute_keys.include?(condition[:attribute].to_s) } +
          flat_host_conditions
      end

      private

      # A flat `q[pending_for_eq]`, from a link or an `attribute` the form declares.
      def flat_host_conditions
        return [] if host_attribute_keys.empty?

        active_filters.filter_map do |key, value|
          next unless host_condition_key?(key) && host_value?(key, value)

          attribute, operator = parse_condition_key(key.to_s)
          { attribute: attribute.to_s, operator: operator.to_s, value: value }
        end
      end

      # Off the declarations, not `available_attributes`: that one resolves every `options:`
      # lambda, and `ransack_params` asks here on every `result` (exports, bulk actions, a
      # listing with no panel). A host that rebuilds `available_attributes` without `host:`
      # does not leak the condition to Ransack either.
      def host_attribute_keys
        @host_attribute_keys ||= self.class.filter_attributes
                                     .select { |attribute| attribute[:ransack] == false && attribute[:advanced] != false }
                                     .to_set { |attribute| attribute[:key].to_s }
      end

      # Ransack never sees a host condition, nor a group left with none. Casting, column probes
      # and the NULL of a negation all run after this.
      def without_host_conditions(groupings)
        return groupings if groupings.nil? || host_attribute_keys.empty?

        groupings.transform_values { |group| group.reject { |key, _| host_condition_key?(key) } }
                 .select { |_index, group| group.except("m").any? }.presence
      end

      # The host applies these after Ransack, as an AND over its result: an "or" around one would
      # read as a union nobody computes. A URL, a saved view or the memory may still carry one.
      # The panel's half is filters_controller.js#holdHostCombinators, with `applied_combinator`
      # for the "or" between groups.
      def only_and_beside_host_conditions(groupings)
        return groupings if groupings.nil?
        return groupings unless groupings.values.any? { |group| group.keys.any? { |key| host_condition_key?(key) } } ||
                                flat_host_conditions.any?

        groupings.transform_values { |group| group.merge("m" => "and") }
      end

      # No column to probe: a select's value is one of its `options:`, anything else a value.
      def host_value?(key, value)
        attribute_key = parse_condition_key(key.to_s).first.to_s
        attribute = available_attributes.find { |candidate| candidate[:key].to_s == attribute_key }
        values = Array.wrap(value)
        return values.any? && values.all? { |member| queryable_value?(member) } unless attribute[:type] == :select

        allowed = attribute[:options].map { |option| Array(option).last.to_s }
        values.any? && values.all? { |member| allowed.include?(member.to_s) }
      end

      def host_condition_key?(key)
        host_attribute_keys.any? && host_attribute_keys.include?(parse_condition_key(key.to_s)&.first.to_s)
      end

      # "Genre is not Drama" reads as everything but Drama, the movies with no genre included,
      # and SQL's `!=`, `NOT IN` and `NOT LIKE` leave NULL out on SQLite and Postgres alike. So
      # each negation of the panel goes in an OR with its own `_null` (#1671), here and not in
      # `ransack_params`: hosts rewrite `ransack_params[:g]` after `super`, and an export link
      # carries it as its query. A timestamp's "is not" arrives already split into its own OR
      # by WholeDayCasting, under the condition's name.
      def with_empty_in_negations(params)
        nest = params.dig(:g, "0")
        return params unless nest.is_a?(Hash) && nest[:g].is_a?(Hash)

        groups = nest[:g].transform_values { |group| group_with_empty_in_negations(group) }
        params.merge(g: params[:g].merge("0" => nest.merge(g: groups)))
      end

      def group_with_empty_in_negations(group)
        nested = (group["g"] || {}).to_h { |name, inner| [ name, with_empty_in_negation(name, inner) ] }
        conditions = group.except("g").reject do |key, value|
          next false unless negated_condition?(key)

          nested[key] = with_empty_in_negation(key, { "m" => "or", key => value })
        end
        nested.empty? ? conditions : conditions.merge("g" => nested)
      end

      def with_empty_in_negation(key, group)
        return group unless negated_condition?(key) && group.is_a?(Hash)

        group.merge("#{parse_condition_key(key.to_s).first}_null" => "1")
      end

      # Not on an `_or_` attribute: Ransack splits `leader_id_or_co_leader_links_user_id_null`
      # into one `IS NULL` per field, and "Leader is not Ana" would list what Ana leads with no
      # co-leader (afal-apps' TDFlow::InitiativesFilterForm). Those keep SQL's reading.
      def negated_condition?(key)
        attribute, operator = parse_condition_key(key.to_s)
        Bali::Filters::Operators.negation?(operator) && !attribute.include?("_or_")
      end

      def flat_filter_state(except)
        active_filters.except(*search_param_names, *except.map(&:to_s))
      end

      def panel_foldable_filters(except)
        return {} if panel_condition_keys.nil? || (applied_combinator == "or" && filter_groups.any?)

        flat_filter_state(except).select { |key, value| applicable_condition?(key, value) }
      end

      # A text condition in the variant this ransack gets (`RansackParamName.text_predicate`): a
      # saved view, the filter cache or a bookmark written under ransack 5 carries `name_cont`
      # where Bali now writes `name_i_cont` (#1530). The panel paints it with its own operator
      # and its next submit writes that one.
      def current_condition_key(key)
        attribute, operator = parse_condition_key(key.to_s)
        current = operator && RansackParamName.text_predicate(operator)
        current == operator ? key : "#{attribute}_#{current}"
      end

      # The panel's groups as they are applied: `@groupings`, from whatever source, with
      # only the conditions the panel can write and values the query can take.
      #
      # Lazy, never in `initialize`: a host's `available_attributes` can read state its own
      # `initialize` sets after `super` (afal-apps' TDFlow::ProjectsFilterForm reads
      # `@population` there, and calls `groupings` before setting it). That is also why
      # `groupings` is normalized but not gated.
      #
      # Memoized per `@groupings` object: identity's AccountsFilterForm reads `filter_groups`
      # in its `initialize` and then reassigns `@groupings` with what "select all N" would
      # re-emit, and a plain memo kept applying the groups it had replaced.
      def applied_groupings
        unless defined?(@applied_groupings) && @applied_groupings_source.equal?(@groupings)
          @applied_groupings_source = @groupings
          @applied_groupings = only_and_beside_host_conditions(normalize_groupings(@groupings)&.filter_map { |index, group|
            applicable = applicable_group(renamed_conditions(group.stringify_keys))
            [ index.to_s, applicable ] if applicable
          }.to_h.presence)
        end
        @applied_groupings
      end

      # Ransack's two shapes for `g` — an indexed hash, or an array (`q[g][]`, which Bali does
      # not emit) — in the indexed one the rest of Bali speaks, keeping only the groups that
      # are hashes. A scalar group (`q[g][0]=x`) travelled whole to Ransack to blow up there,
      # and the array shape dodged the enum translation and returned the opposite records.
      def normalize_groupings(groupings)
        groups = unwrap_params(groupings)
        groups = groups.each_with_index.to_h { |group, index| [ index.to_s, group ] } if groups.is_a?(Array)
        return unless groups.is_a?(Hash)

        groups.transform_values { |group| unwrap_params(group) }.select { |_index, group| group.is_a?(Hash) }
              .transform_values { |group| group.transform_keys { |key| current_condition_key(key) } }.presence
      end

      # The group's conditions on an attribute the panel used to offer under another name
      # (`formerly:`, #1608) under the name it has now, from a bookmark, a saved view or the filter
      # memory. Read off `available_attributes` like the gate, so never in `initialize`, and
      # therefore not in `normalize_groupings`: `groupings` keeps the key as it arrived.
      def renamed_conditions(group)
        return group if former_attribute_names.empty?

        with_current_keys(group) do |key|
          attribute, operator = parse_condition_key(key)
          current = former_attribute_names[attribute]
          current && "#{current}_#{operator}"
        end
      end

      def former_attribute_names
        @former_attribute_names ||= available_attributes.each_with_object({}) do |attribute, names|
          Array(attribute[:formerly]).each { |former| names[former.to_s] = attribute[:key].to_s }
        end
      end

      # The group's conditions that pass, with its combinator; nil when none does.
      def applicable_group(group)
        conditions = group.except("m").select { |key, value| applicable_condition?(key, value) }
        conditions.merge("m" => sanitized_combinator(group["m"])).compact if conditions.any?
      end

      def applicable_condition?(key, value)
        return false if blank_condition_value?(value)

        if panel_condition_keys
          return false unless panel_condition_keys.include?(key)
          return false if valueless_predicate?(key) && !flag_condition?(value)
        end
        return host_value?(key, value) if host_condition_key?(key)

        queryable_condition?(key, value)
      end

      # An empty value is no condition: Ransack drops `genre_not_eq=""`, but the `_null` a
      # negation now carries beside it would not be (#1671), and the panel would paint an empty
      # row. A native submit before Stimulus connects, the memory or a typed URL send them.
      # `false` stays: it is a boolean's value.
      #
      # Only spaces is blank too, as `condition_controller.js#selectedValues` reads it: there the
      # row stays on screen flagged as unfinished, instead of vanishing on the way back (#652).
      # Each side has its test.
      def blank_condition_value?(value)
        Array.wrap(value).all? { |member| member.nil? || (member.is_a?(String) && member.strip.empty?) }
      end

      # The value the query can take under `key`, whoever wrote it: the panel, a flat
      # `attribute` or a simple filter (#1351).
      def queryable_condition?(key, value)
        return queryable_value?(value) && readable_date_range?(value) if date_range_attributes.include?(key)
        return queryable_value?(value) unless list_predicate?(key)

        Array.wrap(value).all? { |member| queryable_value?(member) } && fits_column?(key, value)
      end

      # Every key the panel can write: each attribute of `available_attributes` with each
      # operator it offers (`Operators.predicates_for`: its type's, or its `operators:`).
      #
      # nil when the form offers the panel no attribute (none declared, or all `advanced:
      # false`), and then any key goes and Ransack decides, as before: a bare
      # `FilterForm.new(scope, params)` whose panel takes its attributes in the view
      # (`with_filters_panel(available_attributes:)`, the DataTable previews), or
      # gobierno-corporativo's BusinessProcessesFilterForm, which reads `active_eq` from
      # `q[g]` with every attribute `advanced: false`.
      def panel_condition_keys
        return @panel_condition_keys if defined?(@panel_condition_keys)

        @panel_condition_keys = available_attributes.flat_map { |attribute|
          Bali::Filters::Operators.predicates_for(attribute).map { |predicate| "#{attribute[:key]}_#{predicate}" }
        }.to_set.presence
      end

      # "Is empty" and "is not empty" carry no value, and Ransack reads the one they travel with
      # as a boolean: `q[g][0][owner_id_null]=0` is `IS NOT NULL`, which the panel would paint
      # as "is empty". Only what Ransack reads as true is the question those operators ask
      # (#1613). The gate is the panel's alone: a simple filter with `predicate: :null` sends
      # `false` on purpose («archived»), through `queryable_condition?`, and a form that offers
      # the panel no attribute passes any key as it always did.
      def valueless_predicate?(key)
        Bali::Filters::Operators.valueless?(parse_condition_key(key.to_s)&.last)
      end

      # Ransack's own vocabulary, not ActiveModel's: it reads "yes" as nothing and drops the
      # condition, while the panel would paint "is empty" over a listing that is not filtered.
      def flag_condition?(value)
        queryable_value?(value) && Bali::Filters::Operators.asks_empty?(value)
      end

      # A list only where the operator takes one — of the panel's, `_in` and `_not_in`.
      # Elsewhere Ransack compares the column with the list's JSON (`genre = '["Drama"]'`), or
      # drops it while the panel paints it.
      def list_predicate?(key)
        predicate = Ransack::Predicate.detect_from_string(key)
        predicate.present? && Ransack::Predicate.named(predicate).wants_array
      end

      # A range `result` would apply as no range (#1601). Read as emptied, not as absent, so a
      # simple filter's control does not paint it and the memory does not keep it.
      def readable_date_range?(value)
        value.blank? || !Bali::Types::DateRangeValue.new.cast(value).nil?
      end

      def queryable_value?(value)
        case value
        when String then !value.match?(CONTROL_CHARACTER)
        when Hash, Array, ActionController::Parameters then false
        else true
        end
      end

      # A list is serialized member by member with the type of the column the condition
      # reaches, and a member past it raises `ActiveModel::RangeError` while the query is
      # built: an `integer` stops at 2**31 in Postgres and at 2**63 in SQLite. A single value
      # is inlined (`_eq`, `_gt`) and answers no rows, which is right, so only lists are
      # asked. A ransacker has no column to ask.
      def fits_column?(key, value)
        return true if value.blank?

        condition = ransack_condition(key, value)
        return true if condition.nil?

        condition.attributes.all? do |attribute|
          next true if attribute.ransacker

          type = attribute.klass.type_for_attribute(attribute.attr_name)
          Array.wrap(value).all? { |member| type.serializable?(member) }
        end
      end
    end
  end
end
