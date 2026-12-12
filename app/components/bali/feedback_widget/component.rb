# frozen_string_literal: true

module Bali
  module FeedbackWidget
    class Component < ApplicationViewComponent
      # The drawer's id, and with it the id of its title element, which the
      # component's accessible name has always been read from.
      DRAWER_ID = "feedback-widget"

      # `:icon` and `:labeled` are `btn-sm`, the height of `Bali::Topbar::IconAction`.
      TRIGGER_CLASSES = {
        floating: "btn btn-primary btn-circle shadow-lg fixed bottom-6 right-6 z-50",
        icon: "btn btn-primary btn-sm btn-circle relative",
        labeled: "btn btn-primary btn-sm relative max-sm:btn-circle"
      }.freeze

      TRIGGERS = TRIGGER_CLASSES.keys.freeze

      BADGE_CLASSES = {
        floating: "badge badge-sm badge-error absolute -top-1 -right-1",
        icon: "badge badge-xs badge-error absolute -top-1 -right-1",
        labeled: "badge badge-sm badge-error max-sm:badge-xs max-sm:absolute max-sm:-top-1 max-sm:-right-1"
      }.freeze

      # @param project_slug [String] The project slug in Opina (e.g., "my-project")
      # @param opina_url [String] Base URL of the Opina instance (e.g., "https://opina.example.com")
      # @param token [String, nil] Pre-built JWT token for embed authentication
      # @param secret [String, nil] Opina shared secret to generate the token automatically
      # @param user_id [String, nil] User ID for token generation (required when using secret)
      # @param email [String, nil] User email for token generation (required when using secret)
      # @param user_name [String, nil] User display name for token generation (optional)
      # @param acting_user_id [String, nil] Whoever is really acting while the host impersonates
      #   `user_id`, the same kind of id as `user_id` (the fleet passes `idp_id`); signed into the
      #   generated token as `act: { sub: }` (RFC 8693) so the embed can refuse to write on the
      #   impersonated person's behalf. Not signed when it is `user_id` itself. Ignored with `token:`.
      # @param title [String] Drawer header title (default: `bali_view.feedback_widget.title`)
      # @param token_expires_in [Integer] Token expiry in seconds (default: 3600 = 1 hour)
      # @param badge_interval [Integer] Polling interval in ms for badge count (default: 300000 = 5 min)
      # @param trigger [Symbol] the button that opens the panel. `:floating` (default) pins a
      #   round button to the bottom-right corner of the viewport. `:icon` and `:labeled` render
      #   where the component is rendered, sized for `Bali::Topbar`'s `with_action`: a round
      #   icon button, or the icon with `bali_view.feedback_widget.trigger_label` beside it, which
      #   drops to the icon below `sm`.
      # @param report_param [String, nil] A query parameter of the page's address that opens the
      #   panel on one report: `?<report_param>=42` loads `{opina_url}/embed/feedback_posts/42` and
      #   leaves the address. Ids are letters, digits, `_` and `-`; anything else is dropped
      #   unopened. Off unless given.
      # @param options [Hash] HTML attributes for the wrapper `<div>`. `class:` and `data:` are
      #   added to the component's own; `data: { controller: }` joins `feedback-widget`.
      def initialize(project_slug:, opina_url:, token: nil, secret: nil, user_id: nil, email: nil,
                     user_name: nil, acting_user_id: nil, title: nil, token_expires_in: 3600,
                     badge_interval: 300_000, trigger: :floating, report_param: nil, **options)
        @project_slug = project_slug
        @opina_url = opina_url.chomp("/")
        @token = token || generate_token(secret, user_id:, email:, user_name:, acting_user_id:,
                                                 expires_in: token_expires_in)
        @title = title
        @badge_interval = badge_interval
        @trigger = validated_trigger(trigger)
        @report_param = report_param
        @options = options
      end

      def drawer_id
        DRAWER_ID
      end

      def display_title
        @title || I18n.t("bali_view.feedback_widget.title")
      end

      def open_label
        I18n.t("bali_view.feedback_widget.open")
      end

      def trigger_label
        I18n.t("bali_view.feedback_widget.trigger_label")
      end

      private

      attr_reader :project_slug, :opina_url, :token, :badge_interval, :trigger, :report_param, :options

      def validated_trigger(value)
        key = value.respond_to?(:to_sym) ? value.to_sym : value
        return key if TRIGGERS.include?(key)

        raise ArgumentError,
              "#{self.class}: unknown trigger #{value.inspect}. Valid: #{TRIGGERS.map(&:inspect).join(', ')}."
      end

      def generate_token(secret, **claims)
        raise ArgumentError, "Either token: or secret: (with user_id: and email:) is required" unless secret

        TokenGenerator.call(secret:, project_slug:, **claims)
      end

      # No token in the query string. A URL is the one place a bearer credential
      # must not travel: it is written to the server's access log, offered in the
      # `Referer` of anything the embed loads, and kept in browser history. The
      # controller hands it to the frame with `postMessage` instead, addressed to
      # `embed_origin` and never to `*`.
      #
      # The list of reports; the controller's `openReport` appends `/<id>` to it for one.
      def embed_url
        "#{opina_url}/embed/feedback_posts"
      end

      # The exact origin `postMessage` is allowed to deliver to.
      def embed_origin
        uri = URI.parse(opina_url)
        origin = "#{uri.scheme}://#{uri.host}"
        origin += ":#{uri.port}" unless uri.port == uri.default_port
        origin
      end

      def badge_url
        "#{opina_url}/api/v1/projects/#{project_slug}/badge"
      end

      def badge_read_url
        "#{badge_url}/read"
      end

      def unread_id
        "#{DRAWER_ID}-unread"
      end

      def labeled?
        trigger == :labeled
      end

      def badge_classes
        BADGE_CLASSES.fetch(trigger)
      end

      # The labeled trigger takes its name from its text: an `aria-label` of `open_label` would
      # name it something other than the word on screen.
      def trigger_attributes
        {
          type: "button",
          class: TRIGGER_CLASSES.fetch(trigger),
          title: (open_label if trigger == :icon),
          data: { action: "feedback-widget#open", feedback_widget_target: "trigger" },
          aria: { label: (open_label unless labeled?), describedby: unread_id }
        }
      end

      def html_attributes
        attrs = prepend_controller(detach_data(options), "feedback-widget")

        attrs.merge(
          class: class_names("feedback-widget", options[:class]),
          data: attrs[:data].merge(
            feedback_widget_drawer_id_value: drawer_id,
            feedback_widget_embed_url_value: embed_url,
            feedback_widget_embed_origin_value: embed_origin,
            feedback_widget_token_value: token,
            feedback_widget_badge_url_value: badge_url,
            feedback_widget_read_url_value: badge_read_url,
            # `%{count}` is left for the controller's `showUnread` to fill in.
            feedback_widget_unread_label_value: I18n.t("bali_view.feedback_widget.unread"),
            feedback_widget_max_count_value: Bali::Topbar::IconAction::Component::MAX_COUNT,
            feedback_widget_interval_value: badge_interval,
            feedback_widget_report_param_value: report_param
          )
        )
      end
    end
  end
end
