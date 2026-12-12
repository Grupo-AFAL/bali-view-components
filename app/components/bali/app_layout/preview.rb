# frozen_string_literal: true

module Bali
  module AppLayout
    class Preview < ApplicationViewComponentPreview
      layout "app_layout_preview"
      # @label Sidebar + Content
      # Config A: Admin layout with sidebar and content area.
      # In production, use `fixed: true` on the SideMenu and `fixed_sidebar: true` on AppLayout.
      # On mobile (lg breakpoint), AppLayout auto-renders a hamburger topbar so the
      # sidebar stays reachable — set `app_name:` to label it.
      # @param collapsible toggle
      # @param flash_notice text
      # @param modal toggle
      # @param drawer toggle
      # @param body_container select { choices: [wide, contained, narrow, full] }
      # @param app_name text
      # @param mobile_bottom_padding toggle
      #
      # `mobile_bottom_padding` adds room under the content for the phone's own
      # chrome — Safari's floating bottom bar, which is **not** reported by
      # `env(safe-area-inset-bottom)`, plus the safe area itself. Off by
      # default. Narrow the preview window under 640px to see the mobile half.
      def default(collapsible: true, flash_notice: "", modal: true, drawer: true,
                  body_container: "wide", app_name: "MovieDB",
                  mobile_bottom_padding: false)
        render_with_template(
          template: "bali/app_layout/previews/default",
          locals: {
            collapsible: collapsible,
            flash_notice: flash_notice.presence,
            modal: modal,
            drawer: drawer,
            drawer_size: drawer ? :lg : nil,
            body_container: body_container.to_sym,
            app_name: app_name.presence,
            mobile_bottom_padding: mobile_bottom_padding
          }
        )
      end

      # @label Topbar + Sidebar + Content
      # Config B: Full admin — sidebar as THE navigation, and a Bali::Topbar over the
      # content column as the account bar (search, notifications, user menu), plus an
      # optional impersonation banner. Topbar and not Navbar: with the sidebar carrying
      # the destinations, the top strip is chrome (a `<header>`/banner), not a second
      # `<nav>` landmark. When the top bar IS the navigation, that is the
      # "Navbar + Content" scenario.
      # @param collapsible toggle
      # @param show_banner toggle
      # @param flash_notice text
      # @param modal toggle
      # @param drawer toggle
      # @param body_container select { choices: [wide, contained, narrow, full] }
      def with_topbar(collapsible: true, show_banner: false, flash_notice: "", modal: true, drawer: true, body_container: "wide")
        render_with_template(
          template: "bali/app_layout/previews/with_topbar",
          locals: {
            collapsible: collapsible,
            show_banner: show_banner,
            flash_notice: flash_notice.presence,
            modal: modal,
            drawer: drawer,
            drawer_size: drawer ? :lg : nil,
            body_container: body_container.to_sym
          }
        )
      end

      # @param banners select { choices: [1, 2] }
      # @param collapsible toggle
      # @label Banner + Sidebar
      # A banner is a FULL-WIDTH strip — impersonation, maintenance, "you are in
      # beta" — and the pinned sidebar starts below it instead of painting over
      # it. Nothing has to be declared for that: `--bali-banner-height` is
      # measured from whatever the slot renders and published on `<body>` by the
      # `app-layout` controller, so one banner, two stacked ones, and a banner
      # the user dismisses all land on the right offset.
      #
      # ```erb
      # <%= render Bali::AppLayout::Component.new do |layout| %>
      #   <% layout.with_banner do %>
      #     <div class="bg-warning text-warning-content px-4 py-2">Viewing as John Doe</div>
      #   <% end %>
      # <% end %>
      # ```
      #
      # The slot takes one element or several: stack them and the offset follows
      # the total. Try it with the **banners** param, and dismiss the second one
      # — the sidebar rises to meet it.
      #
      # The strip is `sticky` so a "you are impersonating someone" warning is
      # still on screen after scrolling. Under `viewport_locked: true` the body
      # does not scroll and sticky is inert, which is the correct amount of
      # nothing.
      def with_banner(banners: "2", collapsible: true)
        render_with_template(
          template: "bali/app_layout/previews/with_banner",
          locals: { banners: banners.to_i, collapsible: collapsible }
        )
      end

      # @label Registered Banner
      # A banner a gem paints with nothing written in the layout — an auth gem's
      # "you are viewing as" warning, say. `Bali.layout_banners` is a Hash of
      # callables; the AppLayout calls each one with its view context, so it can
      # ask the host's helpers, and paints what it returns in the banner strip,
      # above whatever the page puts in `with_banner`. `nil` paints nothing.
      #
      # ```ruby
      # # In the gem's engine
      # Bali.layout_banners[:bali_auth_impersonation] = lambda do |view|
      #   view.render("bali_auth/shared/impersonation_banner") if view.try(:impersonating?)
      # end
      # ```
      #
      # Toggle **slot_banner** to see the page's own banner stack under it.
      # @param slot_banner toggle
      def registered_banner(slot_banner: true)
        render_with_template(
          template: "bali/app_layout/previews/registered_banner",
          locals: { slot_banner: slot_banner }
        )
      end

      # @label Navbar + Content
      # Config C: Public/marketing layout with top navbar and full-width content —
      # the layout where the top bar IS the navigation, which is what makes Navbar
      # (a `<nav>`) the right component here and Topbar the right one in Config B.
      # @param flash_notice text
      # @param body_container select { choices: [contained, wide, narrow, full] }
      def navbar_only(flash_notice: "", body_container: "contained")
        render_with_template(
          template: "bali/app_layout/previews/navbar_only",
          locals: {
            flash_notice: flash_notice.presence,
            body_container: body_container.to_sym
          }
        )
      end

      # @label Content Only
      # Config D: Minimal layout without sidebar or navbar. Useful for settings, onboarding, or standalone pages.
      # @param flash_notice text
      # @param body_container select { choices: [narrow, contained, wide, full] }
      def content_only(flash_notice: "", body_container: "narrow")
        render_with_template(
          template: "bali/app_layout/previews/content_only",
          locals: {
            flash_notice: flash_notice.presence,
            body_container: body_container.to_sym
          }
        )
      end

      # @label Toasts
      # The flash's stack, `#toast-notifications`. `toast_position:` moves it —
      # to the top, say, on a page whose main button sits at the bottom of the
      # window, where a phone-wide toast covers it. `with_toasts` adds a page's
      # own toasts to the same stack, after the flash's; a second
      # `ToastContainer` in that corner would paint over this one instead.
      #
      # A view reaches the slot through the host layout:
      #
      # ```erb
      # <% layout.with_toasts { yield :toasts } %>
      # ```
      #
      # @param toast_position [Symbol] select [top_start, top_center, top_end, middle_start, middle_center, middle_end, bottom_start, bottom_center, bottom_end]
      # @param page_toast toggle
      def toasts(toast_position: :bottom_end, page_toast: true)
        render_with_template(
          template: "bali/app_layout/previews/toasts",
          locals: { toast_position: toast_position.to_sym, page_toast: page_toast }
        )
      end

      # @label Login Page
      # Config D reference: a realistic login page using content-only layout with Bali components.
      # @param flash_notice text
      def login(flash_notice: "")
        render_with_template(
          template: "bali/app_layout/previews/login",
          locals: {
            flash_notice: flash_notice.presence
          }
        )
      end

      # @label Registration Page
      # Config D reference: a realistic registration page using content-only layout with Bali components.
      # @param flash_notice text
      def register(flash_notice: "")
        render_with_template(
          template: "bali/app_layout/previews/register",
          locals: {
            flash_notice: flash_notice.presence
          }
        )
      end

      # @label Orphan Drawer Form (#984)
      # A full page whose form hardcodes `submit_group(..., drawer: true)`. The
      # button's `drawer#submit` and the Cancel's `drawer#close` land on the
      # controller AppLayout mounts on `<body>` — an instance with no targets —
      # so both must leave the events to the browser: the submit degrades to the
      # form's own GET (the query string below proves it round-trips) and Cancel
      # navigates. Before the #984 guards this page was the dead-button repro:
      # spinner forever, 422 eaten, Cancel swallowed.
      def orphan_drawer_form
        render_with_template(template: "bali/app_layout/previews/orphan_drawer_form")
      end

      # @label Overlay Triggers Outside Main (#1268)
      # A `drawer: true` or `modal: true` trigger only works under an ancestor that
      # carries the `drawer` / `modal` controller, and two places on an AppLayout page are
      # not inside `<main>`: the chrome slots (the topbar here) and the menu of a
      # `popover: true` dropdown, which tippy moves to the end of `<body>` when it opens.
      # Both controllers sit on `<body>`, so every trigger below opens its overlay instead
      # of navigating to the href.
      def overlay_triggers
        render_with_template(template: "bali/app_layout/previews/overlay_triggers")
      end

      # @label Drawer Opened By The Server
      # A drawer rendered `active:`, as on a page that opens on a form. No trigger opened
      # it, so closing gives the focus to `<main>` — the skip link's target — instead of
      # leaving it on `<body>`. Used by the Cypress suite.
      def drawer_opened_by_the_server
        render_with_template(template: "bali/app_layout/previews/drawer_opened_by_the_server")
      end
    end
  end
end
