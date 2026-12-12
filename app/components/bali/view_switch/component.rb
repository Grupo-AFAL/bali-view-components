# frozen_string_literal: true

module Bali
  module ViewSwitch
    # Segmented control (DaisyUI `join` of buttons) to switch between sibling
    # views of the same content (list / table / board / schedule). Each view is
    # a real link — the selected view is expected to travel in the PATH so GET
    # filter forms don't lose it.
    #
    # `mode: :selector` covers the second job the same control does in the apps:
    # slicing the data shown (12/24/36 months, optimistic/pessimistic scenario)
    # instead of switching between sibling pages. The links still navigate (the
    # slice travels in the query string); only the semantics of the active item
    # change — `aria-current="true"` ("the current item of a set") instead of
    # `aria-current="page"`. Never `aria-pressed`: the browser discards it on a
    # link, see View::Component.
    #
    # `with_option` is the third job: choosing a value that is saved. Each option
    # is a submit button of the host's own form (`name` is the switch's `param:`,
    # `value` the option's), so the choice travels as a PATCH or a POST and not
    # as a GET link. The chosen one carries `aria-pressed="true"` — on a
    # `<button>` the browser keeps it.
    class Component < ApplicationViewComponent
      renders_many :views, ->(name:, icon: nil, href:, active: nil, **options) do
        view_hrefs << href
        View::Component.new(
          name: name,
          icon: icon,
          href: href,
          active: active,
          among: view_hrefs,
          icon_only: @icon_only,
          size: @size,
          mode: @mode,
          **options
        )
      end

      renders_many :options, ->(name:, value:, icon: nil, active: false, **options) do
        Option::Component.new(
          name: name,
          value: value,
          param: @param,
          icon: icon,
          active: active,
          icon_only: @icon_only,
          size: @size,
          **options
        )
      end

      # @param aria_label [String] Accessible label for the group of buttons
      # @param size [Symbol] Button size (:xs, :sm, :md, :lg, :xl)
      # @param icon_only [Boolean, Symbol] Render square icon-only buttons; each view's
      #   name becomes the native tooltip (title) and the accessible label.
      #   `:responsive` only collapses the label below `sm`, keeping title/aria-label
      #   at every size (used by DataTable, where the switch shrinks instead of
      #   collapsing into the overflow menu)
      # @param mode [Symbol] `:navigation` (default) for sibling views of the same
      #   content — active view gets `aria-current="page"`. `:selector` for a control
      #   that slices the data shown (year, scenario, window) — active view gets
      #   `aria-current="true"`
      # @param param [String, Symbol, nil] Name of the form field `with_option`
      #   buttons submit (`"participant[place]"`). Required with `with_option`;
      #   unused by `with_view`
      # rubocop:disable Metrics/ParameterLists
      def initialize(aria_label:, size: :sm, icon_only: false, mode: :navigation, param: nil, **options)
        @aria_label = aria_label
        @size = size&.to_sym
        @icon_only = icon_only
        @mode = mode&.to_sym
        @param = param

        @html_options = prepend_class_name(options, "view-switch-component join")
      end
      # rubocop:enable Metrics/ParameterLists

      def before_render
        reject_mixed_items!
        require_param!
      end

      private

      attr_reader :aria_label, :html_options

      # The same array goes to every view and fills as each is declared, so by the
      # time they render it holds the whole set.
      def view_hrefs
        @view_hrefs ||= []
      end

      def container_attributes
        { role: "group", "aria-label": aria_label }.merge(html_options)
      end

      def items
        views? ? views : options
      end

      # A link that navigates and a button that saves look the same here, and a
      # group holding both would read as one choice made two ways.
      def reject_mixed_items!
        return unless views? && options?

        raise ArgumentError,
              "#{self.class}: cannot mix `with_view` (links that navigate) and `with_option` " \
              "(buttons that submit a form) in one switch. Use one kind per switch."
      end

      def require_param!
        return unless options? && @param.blank?

        raise ArgumentError,
              "#{self.class}: `with_option` renders submit buttons and needs `param:`, the name " \
              "of the form field they submit (e.g. `param: \"participant[place]\"`)."
      end
    end
  end
end
