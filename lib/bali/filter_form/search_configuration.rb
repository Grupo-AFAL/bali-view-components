# frozen_string_literal: true

module Bali
  class FilterForm
    # SearchConfiguration provides DSL and methods for quick text search
    # across multiple columns using Ransack predicates.
    #
    # @example Class-level DSL
    #   class UsersFilterForm < Bali::FilterForm
    #     search_fields :name, :email, :description
    #   end
    #   # Generates: q[name_or_email_or_description_cont]
    #
    # @example Instance-level configuration
    #   FilterForm.new(User.all, params, search_fields: [:name, :email])
    #
    module SearchConfiguration
      extend ActiveSupport::Concern

      included do
        attr_reader :search_value
      end

      class_methods do
        # Storage for search field definitions used for quick text search
        def defined_search_fields
          @defined_search_fields ||= []
        end

        def defined_search_icon
          @defined_search_icon
        end

        def defined_search_label
          @defined_search_label
        end

        def defined_search_width
          @defined_search_width
        end

        def defined_search_ransack
          @defined_search_ransack != false
        end

        # Define quick search fields for text search across multiple columns.
        # This generates a Ransack predicate like "name_or_email_cont".
        #
        # @param fields [Array<Symbol>] Field names to search across
        # @param icon [String, nil] Icon name for search input
        # @param aria_label [String, nil] Accessible name (`aria-label`) for the
        #   search box (#982). Without it the placeholder names the box (#1282).
        #   The keyword is `aria_label:`, matching every other accessible-name
        #   option in the library — it was `label:` in the v3.1 betas (#1026)
        # @param width [String, nil] Width classes for the search box; each
        #   component keeps its own default when absent
        # @param ransack [Boolean] `false` for a search the host applies (#1684, #1733): the box
        #   travels as `q[<fields>]` (`q[term]` for `search_fields :term`), is drawn, counted,
        #   saved and restored as always, and never reaches Ransack. The host reads `search_value`
        #   and applies its own rule, in `result` or wherever the term goes. That name may not be
        #   a key the form already reads (an attribute, a simple filter, a date range), nor may a
        #   simple filter be keyed with the old predicate: the form raises `ArgumentError` when
        #   it is built.
        #
        # @example
        #   search_fields :name, :email, icon: 'search', aria_label: 'Search users'
        #
        # @example A rule of the host's (word by word, accent-insensitive)
        #   search_fields :name, :email, ransack: false
        #   def result(...) = search_value.present? ? super.matching(search_value) : super
        def search_fields(*fields, icon: nil, aria_label: nil, width: nil, ransack: true, **options)
          if options.key?(:label)
            raise ArgumentError,
                  "#{name}.search_fields: `label:` was renamed to `aria_label:` in v3.1."
          end
          raise ArgumentError, "unknown keywords: #{options.keys.inspect}" if options.any?

          @defined_search_icon = icon
          # Internals (and the `search_label` reader the components consume)
          # keep the short name; only the host-facing keyword is `aria_label:`.
          @defined_search_label = aria_label
          @defined_search_width = width
          @defined_search_fields = fields.flatten.map(&:to_sym)
          @defined_search_ransack = ransack != false
          box = SearchConfig.new(fields: @defined_search_fields, ransack: false).predicate
          return if ransack || !EnumCasting::RESERVED_KEYS.include?(box)

          raise ArgumentError, "#{name}.search_fields: q[#{box}] is Ransack's own; name the box otherwise"
        end

        # Inherit search_fields from parent class
        def inherited(subclass)
          super
          subclass.instance_variable_set(:@defined_search_fields, defined_search_fields.dup)
          subclass.instance_variable_set(:@defined_search_icon, defined_search_icon)
          subclass.instance_variable_set(:@defined_search_label, defined_search_label)
          subclass.instance_variable_set(:@defined_search_width, defined_search_width)
          subclass.instance_variable_set(:@defined_search_ransack, defined_search_ransack)
        end
      end

      # Get the search fields for quick text search.
      # Prefers instance-level search_fields over class-level DSL.
      #
      # @return [Array<Symbol>] Field names to search across
      def search_fields
        @instance_search_fields.presence || self.class.defined_search_fields
      end

      # Get the search icon name.
      def search_icon
        @instance_search_icon || self.class.defined_search_icon
      end

      # Accessible name (`aria-label`) for the search box.
      def search_label
        @instance_search_label || self.class.defined_search_label
      end

      # Width classes for the search box.
      def search_width
        @instance_search_width || self.class.defined_search_width
      end

      # The host's attributes for the search `<input>` (`search_html:`), as SearchConfig takes
      # them: a suggestions controller, its actions and targets, `role="combobox"` (#1733).
      def search_html
        @instance_search_html || {}
      end

      # Check if quick search is enabled
      #
      # @return [Boolean]
      def search_enabled?
        search_fields.present?
      end

      # Whether Ransack applies the quick search; false for `search_fields ..., ransack: false`,
      # which the host applies.
      def search_ransack?
        self.class.defined_search_ransack
      end

      # Get the placeholder text for search input.
      # Auto-generates from field names if no custom placeholder is set.
      # e.g., search_fields [:name, :email] => "Search by name, email..."
      #
      # @return [String]
      def search_placeholder
        @search_placeholder || default_search_placeholder
      end

      # Build the Ransack field name for multi-field search.
      # e.g., [:name, :genre, :tenant_name] => "name_or_genre_or_tenant_name_cont"
      # (`_i_cont` under ransack 6, see RansackParamName).
      #
      # Under ransack 6, a Ransack scope the model allowlists under the box's old `_cont` name
      # keeps it: Ransack calls a scope only for that exact key, and afal-apps'
      # `Finding.reported_serial_cont` and bali-auth's `by_user_search_cont` are such scopes.
      #
      # @return [String, nil]
      def search_field_name
        return @search_field_name if defined?(@search_field_name)
        return @search_field_name = search_config_object.predicate unless search_ransack?

        alternate = RansackParamName.alternate_predicate(search_fields)
        @search_field_name = alternate && ransackable_scope?(alternate) ? alternate : RansackParamName.predicate(search_fields)
      end

      # Every `q` key the quick search is read from ({RansackParamName.predicates}): the one the
      # box submits and, under ransack 6, the `_cont` it submitted before. `search_field_name`,
      # the one it is applied under, is always among them.
      #
      # @return [Array<String>] empty when the listing has no quick search
      def search_param_names
        predicates = RansackParamName.predicates(search_fields)
        # A bookmark or a remembered search from before `ransack: false` still reads as the term.
        search_ransack? ? predicates : [ search_field_name, *predicates ]
      end

      # The `search:` hash every quick-search surface takes -- the Filters
      # panel and SimpleFilters alike. There used to be a second builder
      # (`simple_search_config`) because the two components disagreed on the
      # shape; they no longer do.
      #
      # Emits every key in `Bali::SearchConfig::KEYS`: both components render
      # all of them, and a key the producer cannot emit is an option the
      # auto-configured route cannot express -- `label:` (the box's
      # `aria-label`) was unreachable from the DSL until #982.
      #
      # @return [Hash, nil] Search configuration or nil if not enabled
      def search_config
        return nil unless search_enabled?

        {
          fields: search_fields,
          value: search_value,
          placeholder: search_placeholder,
          label: search_label,
          icon: search_icon,
          width: search_width,
          ransack: search_ransack?,
          html: search_html
        }
      end

      private

      def search_config_object
        Bali::SearchConfig.new(fields: search_fields, ransack: search_ransack?)
      end

      # Generate a descriptive placeholder from search field names.
      # e.g., [:name] => "Search by name..."
      # e.g., [:name, :email] => "Search by name, email..."
      #
      # Field names go through `human_attribute_name` when the scope exposes a
      # model class, so consumers' existing `activerecord.attributes.*`
      # translations come through automatically.
      def default_search_placeholder
        unless search_enabled?
          return I18n.t("bali_view.filters.search_placeholder")
        end

        I18n.t(
          "bali_view.filter_form.search_placeholder_with_fields",
          fields: search_field_labels.join(", "))
      end

      def search_field_labels
        search_fields.map { |f| search_field_label(f) }
      end

      def search_field_label(field)
        @scope.model.human_attribute_name(field).downcase
      rescue NoMethodError
        field.to_s.humanize(capitalize: false)
      end

      # Extract quick search value from params based on configured search_fields
      def extract_search_value(q_params)
        search_param_names.filter_map { |name| q_params[name] || q_params[name.to_sym] }.first
      end

      # Under `ransack: false` the box travels as the bare `q[<fields>]`, which is also how a
      # declared attribute, a simple filter or a date range's bare key arrives: the one value
      # would be both the term and that filter. Checked on build, where the instance-level
      # `search_fields:` and `simple_filters:` and every declaration, in any order, are known.
      # The old predicate the box is still read from (`search_param_names`) collides only with a
      # simple filter, which goes to Ransack apart from `attributes`; a declared attribute under
      # it is dropped instead ({FilterForm#attributes_without_search_field}). Ransack's `s` is an
      # attribute here (`attribute :s`).
      #
      # @raise [ArgumentError]
      def ensure_search_box_name_is_free
        return if search_ransack? || !search_enabled?

        name = search_field_name
        key = name if EnumCasting::RESERVED_KEYS.include?(name) || self.class.attribute_names.include?(name)
        key ||= (search_param_names & simple_filter_param_names).first
        return unless key

        raise ArgumentError, "#{self.class.name}: the search box's q[#{key}] is also a key the form " \
                             "reads (Ransack's own, an attribute, a simple filter or a date range); " \
                             "search other fields or rename that key"
      end

      def ransackable_scope?(name)
        scope.respond_to?(:ransackable_scopes) &&
          scope.ransackable_scopes(ransack_auth_object).map(&:to_s).include?(name)
      end
    end
  end
end
