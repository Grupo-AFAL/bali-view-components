# frozen_string_literal: true

module Bali
  module Filters
    class Preview < ApplicationViewComponentPreview
      # @label Default
      # @param popover toggle "Show in popover vs inline"
      # @param apply_mode select { choices: [batch, live] } "Batch applies on submit, live applies immediately"
      # @param combinator select { choices: [and, or] } "How filter groups are combined"
      # @param max_groups number "Maximum number of filter groups"
      # @param url text "The listing URL the panel submits to, query string included"
      # Basic filters with common attribute types.
      # Supports text, number, date, boolean, and select fields.
      def default(popover: true, apply_mode: :batch, combinator: :and, max_groups: 10, url: '/preview')
        render Filters::Component.new(
          url: url,
          available_attributes: sample_attributes,
          popover: popover,
          apply_mode: apply_mode.to_sym,
          combinator: combinator.to_sym,
          max_groups: max_groups.to_i
        )
      end

      # @label With Initial Filters
      # @param combinator select { choices: [and, or] }
      # Shows the component with pre-populated filter groups.
      # Useful for demonstrating the UI with active filters.
      def with_initial_filters(combinator: :and)
        filter_groups = [
          {
            combinator: 'or',
            conditions: [
              { attribute: 'status', operator: 'eq', value: 'active' },
              { attribute: 'status', operator: 'eq', value: 'pending' }
            ]
          },
          {
            combinator: 'and',
            conditions: [
              { attribute: 'created_at', operator: 'gteq', value: '2026-01-01' }
            ]
          }
        ]

        render Filters::Component.new(
          url: '/preview',
          available_attributes: sample_attributes,
          filter_groups: filter_groups,
          combinator: combinator.to_sym
        )
      end

      # @label With Applied Tags
      # Shows applied filter tags above the filter builder.
      # Tags allow users to see and remove individual filters quickly.
      def with_applied_tags
        filter_groups = [
          {
            combinator: 'or',
            conditions: [
              { attribute: 'status', operator: 'eq', value: 'active' },
              { attribute: 'name', operator: 'cont', value: 'John' }
            ]
          }
        ]

        render_with_template(
          template: 'bali/filters/previews/with_applied_tags',
          locals: {
            url: '/preview',
            available_attributes: sample_attributes,
            filter_groups: filter_groups
          }
        )
      end

      # @label All Field Types
      # @param popover toggle
      # Demonstrates all available field types: text, number, date, datetime, boolean, and select.
      # Each type has appropriate operators and input controls.
      def all_field_types(popover: true)
        attributes = [
          { key: :name, label: 'Name', type: :text },
          { key: :email, label: 'Email Address', type: :text },
          { key: :age, label: 'Age', type: :number },
          { key: :salary, label: 'Salary', type: :number },
          { key: :birth_date, label: 'Birth Date', type: :date },
          { key: :last_login, label: 'Last Login', type: :datetime },
          { key: :is_active, label: 'Active', type: :boolean },
          { key: :is_verified, label: 'Verified', type: :boolean },
          {
            key: :status,
            label: 'Status',
            type: :select,
            options: [
              ['Active', 'active'],
              ['Pending', 'pending'],
              ['Inactive', 'inactive'],
              ['Suspended', 'suspended']
            ]
          },
          {
            key: :role,
            label: 'Role',
            type: :select,
            options: [
              ['Admin', 'admin'],
              ['Manager', 'manager'],
              ['User', 'user'],
              ['Guest', 'guest']
            ]
          },
          {
            key: :department,
            label: 'Department',
            type: :select,
            options: [
              ['Engineering', 'engineering'],
              ['Marketing', 'marketing'],
              ['Sales', 'sales'],
              ['Support', 'support'],
              ['HR', 'hr']
            ]
          }
        ]

        render Filters::Component.new(
          url: '/preview',
          available_attributes: attributes,
          popover: popover
        )
      end

      # @label Host Condition
      # @param popover toggle
      # "Pending for" is a condition the host applies (`filter_attribute ..., ransack: false`):
      # the first group starts on "OR", and picking "Pending for" in it turns every "OR" into
      # "AND", with the reason above the groups. Removing that condition brings "OR" back.
      def host_condition(popover: false)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: sample_attributes + [
            { key: :pending_for, label: 'Pending for', type: :select, host: true,
              options: [['Ana', '7'], ['Luis', '9']] }
          ],
          filter_groups: [
            { combinator: 'or', conditions: [
              { attribute: 'status', operator: 'eq', value: 'active' },
              { attribute: 'role', operator: 'eq', value: 'admin' }
            ] },
            { combinator: 'and', conditions: [{ attribute: 'name', operator: 'i_cont', value: 'Ana' }] }
          ],
          combinator: :or,
          popover: popover
        )
      end

      # @label Restricted Operators
      # @param popover toggle
      # An attribute may narrow the operators it offers (`operators:`) and pick the one a new
      # condition opens on (`default_operator:`), as `FilterForm.filter_attribute` declares them.
      # "Employee ID" only matches whole, so its operator select is fixed; "Folio" opens on
      # "equals" and still offers the rest; "Name" declares nothing.
      def restricted_operators(popover: true)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: restricted_attributes,
          popover: popover
        )
      end

      # @label Restricted Operators, Applied
      # @param popover toggle
      # A condition is drawn with the operator it arrived with, even one its attribute leaves out
      # of `operators:`. "Created" offers "between" and "on", but "between" travels as an "on or
      # after" and an "on or before" and an OR group keeps them apart: each row reads its own
      # operator, which its select offers beside the declared ones.
      def restricted_operators_applied(popover: true)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: restricted_attributes,
          filter_groups: [
            {
              combinator: 'or',
              conditions: [
                { attribute: 'created_at', operator: 'gteq', value: '2026-03-01' },
                { attribute: 'created_at', operator: 'lteq', value: '2026-01-31' }
              ]
            }
          ],
          popover: popover
        )
      end

      # @label Empty Operators
      # @param popover toggle
      # An attribute that may be left blank asks for "is empty" and "is not empty" with
      # `nullable: true`, as `FilterForm.filter_attribute` declares it. Those two take no value:
      # picking one drops the value field, and the condition travels as `q[g][0][owner_null]=1`
      # (`_blank` on text, so '' counts as empty). "Name" declares nothing and offers neither.
      def empty_operators(popover: true)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: nullable_attributes,
          popover: popover
        )
      end

      # @label Empty Operators, Applied
      # @param popover toggle
      # Conditions that arrived with an empty operator: no value field, and the pill reads
      # "Owner is empty" without a value.
      def empty_operators_applied(popover: true)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: nullable_attributes,
          filter_groups: [
            {
              combinator: 'and',
              conditions: [
                { attribute: 'owner', operator: 'null', value: '1' },
                { attribute: 'notes', operator: 'present', value: '1' }
              ]
            }
          ],
          popover: popover
        )
      end

      # @label Compact (Few Attributes)
      # Minimal configuration with only a few attributes.
      # Useful for simple filtering scenarios.
      def compact
        attributes = [
          { key: :name, label: 'Name', type: :text },
          {
            key: :status,
            label: 'Status',
            type: :select,
            options: [['Active', 'active'], ['Inactive', 'inactive']]
          }
        ]

        render Filters::Component.new(
          url: '/preview',
          available_attributes: attributes
        )
      end

      # @label Searchable Select (many options)
      # @param popover toggle
      # A select-type attribute with many options renders a searchable SlimSelect dropdown:
      # pick "City" and type to filter the list instead of scrolling. Great for large catalogs
      # (departments, cities, etc.).
      def searchable_select(popover: true)
        cities = [
          'Tijuana', 'Mexicali', 'Ensenada', 'Rosarito', 'Tecate', 'Guadalajara',
          'Zapopan', 'Tlaquepaque', 'Culiacán', 'Mazatlán', 'Los Mochis', 'Guasave',
          'Hermosillo', 'Ciudad Obregón', 'Navojoa', 'Nogales', 'La Paz',
          'Cabo San Lucas', 'San José del Cabo', 'Tepic', 'Monterrey',
          'Ciudad de México', 'Puebla', 'Querétaro', 'León', 'Aguascalientes',
          'Mérida', 'Cancún', 'Veracruz', 'Toluca', 'Morelia', 'Chihuahua'
        ]

        attributes = [
          { key: :name, label: 'Name', type: :text },
          { key: :city, label: 'City', type: :select, options: cities.map { |c| [c, c] } }
        ]

        render Filters::Component.new(
          url: '/preview',
          available_attributes: attributes,
          popover: popover
        )
      end

      # @label With Persistence
      # @param persist_enabled toggle
      # @param persistence_toggle toggle "Off when a DataTable paints the bookmark itself"
      # With `storage_id` the panel shows the bookmark that remembers filters across visits.
      # Inside a DataTable the bookmark is painted by the toolbar and this one arrives off
      # (`persistence_toggle: false`): two `filter-persistence` controllers over the same
      # storage_id fight over localStorage and the cookie. The "Auto-saved" hint in the panel
      # footer does NOT depend on the toggle and keeps showing.
      def with_persistence(persist_enabled: false, persistence_toggle: true)
        render Filters::Component.new(
          url: '/preview',
          available_attributes: sample_attributes,
          storage_id: 'lookbook_filters',
          persist_enabled: persist_enabled,
          persistence_toggle: persistence_toggle
        )
      end

      private

      def restricted_attributes
        [
          { key: :employee_id, label: 'Employee ID', type: :text, operators: %i[eq] },
          { key: :folio, label: 'Folio', type: :text, default_operator: :eq },
          { key: :name, label: 'Name', type: :text },
          { key: :created_at, label: 'Created', type: :date, operators: %i[between eq] }
        ]
      end

      def nullable_attributes
        [
          { key: :name, label: 'Name', type: :text },
          { key: :notes, label: 'Notes', type: :text, nullable: true },
          { key: :owner, label: 'Owner', type: :select, nullable: true,
            options: [['Ana', 'ana'], ['Luis', 'luis'], ['Marta', 'marta']] },
          { key: :budget, label: 'Budget', type: :number, nullable: true },
          { key: :closed_on, label: 'Closed on', type: :date, nullable: true },
          { key: :archived, label: 'Archived', type: :boolean, nullable: true }
        ]
      end

      def sample_attributes
        [
          { key: :name, label: 'Name', type: :text },
          { key: :email, label: 'Email', type: :text },
          { key: :age, label: 'Age', type: :number },
          { key: :created_at, label: 'Created Date', type: :date },
          { key: :verified, label: 'Verified', type: :boolean },
          {
            key: :status,
            label: 'Status',
            type: :select,
            options: [
              ['Active', 'active'],
              ['Pending', 'pending'],
              ['Inactive', 'inactive']
            ]
          },
          {
            key: :role,
            label: 'Role',
            type: :select,
            options: [
              ['Admin', 'admin'],
              ['Manager', 'manager'],
              ['User', 'user']
            ]
          }
        ]
      end
    end
  end
end
