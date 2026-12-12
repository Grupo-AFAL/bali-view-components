# frozen_string_literal: true

module Bali
  module SideMenu
    class Preview < ApplicationViewComponentPreview
      # The navigation of the "From a navigation" preview. The request counts as the controller
      # picked in the preview's param, so the active item follows it.
      class DemoNavigation < Bali::Navigation::Base
        current_controller_path { params[:controller_path].presence || "projects/tasks" }

        app_module :work, title: "Work", icon: "briefcase", controllers: %w[projects] do
          item :projects, title: "Projects", icon: "folder-kanban", path: "/projects", controllers: %w[projects],
                          frequent: true
          item :calendar, title: "Calendar", icon: "calendar-days", path: "/calendar", controllers: %w[calendars],
                          hint: "The team's calendar"
          item :inbox, title: "Inbox", icon: "inbox", path: "/inbox", controllers: %w[inbox], badge: -> { 4 },
                       frequent: true
          group :settings, title: "Settings", icon: "settings", badge: -> { 2 }, item_icons: false do
            item :members, title: "Members", icon: "users", path: "/settings/members", controllers: %w[settings/members]
            item :billing, title: "Billing", icon: "credit-card", path: "/settings/billing", controllers: %w[settings/billing]
          end
          section :reports, title: "Reports" do
            item :monthly, title: "Monthly", icon: "chart-pie", path: "/reports/monthly", controllers: %w[reports]
            item :archive, title: "Archive", icon: "archive", path: "/reports/archive", controllers: %w[reports/archive],
                           title_class: "line-through opacity-60"
            item :exports, title: "Exports", icon: "file-down", path: "/reports/exports", menu: false
          end
        end

        app_module :administration, title: "Administration", icon: "shield", controllers: %w[admin] do
          item :users, title: "Users", icon: "users", path: "/admin/users", controllers: %w[admin/users], frequent: true
          item :roles, title: "Roles", icon: "key-round", path: "/admin/roles", controllers: %w[admin/roles]
        end
      end

      # @label Default
      # Basic sidebar with expandable groups (click to expand)
      # @param collapsible toggle
      def default(collapsible: false)
        render_with_template(
          template: "bali/side_menu/previews/default",
          locals: { collapsible: collapsible }
        )
      end

      # @param theme select { choices: [dark, ~] }
      # @label Dark chrome
      # A dark sidebar next to a light page — the shape every AFAL app
      # hand-rolls. `theme:` emits `data-theme` on the `<nav>`, and daisyUI
      # resolves its colour variables against the nearest ancestor that carries
      # one, so the rest of the page keeps the document's theme.
      #
      # ```erb
      # <%= render Bali::SideMenu::Component.new(current_path: request.path,
      #                                          theme: 'costa-norte-dark') do |menu| %>
      # ```
      #
      # The theme here is daisyUI's own `dark`, on purpose: **the gem ships the
      # mechanism, not the colours.** A brand's teal-and-gold chrome is not
      # something every app wants, so the token list to define your own is in
      # the [custom themes guide](../../../../docs/guides/custom-themes.md).
      #
      # Switch the param to `~` to compare against an unthemed sidebar. Open
      # **Configuration** in both: on a dark surface daisyUI's soft shadow is
      # invisible and a `base-100` panel is the same colour as the rail it opens
      # from, so a themed sidebar gets a lighter panel, a real border and a
      # stronger shadow. That fix comes with the theme; nothing changes for a
      # sidebar without one.
      def dark_chrome(theme: "dark")
        render_with_template(
          template: "bali/side_menu/previews/dark_chrome",
          locals: { theme: theme.to_s }
        )
      end

      # @label Expandable Groups
      # Nested menu items that expand/collapse on click using DaisyUI collapse component.
      # This is the default behavior.
      def expandable_groups
        render_with_template(template: "bali/side_menu/previews/expandable_groups")
      end

      # @label Dropdown Groups (Hover)
      # Nested menu items appear in a dropdown on hover instead of expanding inline.
      # Use `group_behavior: :dropdown` to enable this mode.
      def dropdown_groups
        render_with_template(template: "bali/side_menu/previews/dropdown_groups")
      end

      # @label With Menu Switcher
      # Menu switcher for switching between different application sections (e.g., different apps or projects).
      def with_menu_switcher
        render_with_template(template: "bali/side_menu/previews/with_menu_switcher")
      end

      # @label With Stacked Switchers
      # @param fixed toggle
      # @param extra_options number
      # A menu subdivided in levels: the module switcher, then `with_switcher` for each
      # level under it (here, the integration the module's pages follow). An option with
      # `method:` other than `:get` is a form, so Turbo's hover prefetch cannot change it.
      #
      # Add a dozen `extra_options` in a window about 800 px tall: a list longer than the
      # room under it scrolls within itself, which a `fixed` sidebar needs because it leaves
      # the page nothing to scroll. A list that fits keeps its height.
      def with_stacked_switchers(fixed: false, extra_options: 0)
        render_with_template(
          template: "bali/side_menu/previews/with_stacked_switchers",
          locals: { fixed: fixed, extra_options: extra_options.to_i }
        )
      end

      # @label Active When (Nested Routes)
      # Use `active_when:` to keep an item highlighted on nested full-page routes that
      # `match:` alone misses — e.g. `/departments/1/merges/new`. It accepts a String
      # prefix, a Regexp, a lambda `->(current_path) { ... }`, or an Array of any of these,
      # and is OR-ed with the normal `match:` logic. Unlike `match: :starts_with`, it does
      # not light up unrelated siblings. This preview renders at
      # `/departments/1/merges/new`, so "Departments" stays active.
      def active_when
        render_with_template(template: "bali/side_menu/previews/active_when")
      end

      # @label Reveal current item
      # @param reveal_current toggle
      # @param fixed toggle
      # Every navigation re-renders the sidebar and its scroll returns to the top. In a menu
      # taller than the screen that leaves the active item OUT OF VIEW: you land on a page
      # and the menu does not show you where you are.
      #
      # This preview crops the menu to 380 px with 18 entries and the current page
      # (`/reports/audit-log`) almost at the end. With the toggle on — the default — the
      # menu opens already scrolled to "Audit Log"; turn it off and reload to see the problem.
      #
      # It only ever moves the menu's own scroll, never the page's, and it does nothing when
      # the item is already visible. Turn `fixed` on and narrow the window below `lg` for the
      # other case: there the sidebar is a drawer, and while closed it is `inert` and
      # off-screen, so the reveal WAITS for it to open — measuring before that would spend
      # the scroll on a panel nobody is looking at.
      def reveal_current(reveal_current: true, fixed: false)
        render_with_template(
          template: "bali/side_menu/previews/reveal_current",
          locals: { reveal_current: reveal_current, fixed: fixed }
        )
      end

      # @label Collapsible Sidebar
      # Sidebar that can collapse to icon-only mode. Click the toggle button to collapse/expand.
      # The collapse state is persisted in localStorage.
      def collapsible
        render_with_template(template: "bali/side_menu/previews/collapsible")
      end

      # @label Ecommerce Example
      # Full Nexus-style ecommerce sidebar with all features: collapsible, expandable groups,
      # menu sections, badges, and icons.
      def ecommerce
        render_with_template(template: "bali/side_menu/previews/ecommerce")
      end

      # @label With Icons
      # Menu items with Lucide icons
      def with_icons
        render_with_template(template: "bali/side_menu/previews/with_icons")
      end

      # @label With Badges
      # Menu items with notification badges. Section titles also support a badge via
      # `with_list(title:, badge:, badge_color:)` — see the "Pendientes" section header.
      def with_badges
        render_with_template(template: "bali/side_menu/previews/with_badges")
      end

      # @label With Bottom Items
      # Use `with_bottom_item` to pin items to the bottom of the sidebar — useful for user profile,
      # logout, or account settings links. Bottom items are fixed outside the scrollable area.
      # @param collapsible toggle
      def with_bottom_items(collapsible: false)
        render_with_template(
          template: "bali/side_menu/previews/with_bottom_items",
          locals: { collapsible: collapsible }
        )
      end

      # @label With Bottom Groups
      # Use `with_bottom_group` to add a collapsible dropdown at the bottom of the sidebar.
      # Useful for grouping configuration, profile, and logout items to save vertical space.
      # The dropdown opens **upward** so it doesn't overflow below the sidebar.
      # Set `current_path` to `/settings` to see the current page inside the opened group.
      # @param collapsible toggle
      # @param current_path select { choices: [/dashboard, /settings] }
      def with_bottom_groups(collapsible: false, current_path: "/dashboard")
        render_with_template(
          template: "bali/side_menu/previews/with_bottom_groups",
          locals: { collapsible: collapsible, current_path: current_path }
        )
      end

      # @label From a navigation
      # @param controller_path select { choices: [projects/tasks, settings/members, reports, admin/users] }
      # `navigation:` draws the sidebar from the app's `Bali::Navigation::Base` subclass: a switch per module the
      # person may open, then the current module's sections. The active item comes from the
      # controller the request belongs to, not from the URL — pick another controller and the item
      # follows, `admin/users` moving to the other module. Settings carries a group's `badge:` and
      # `item_icons: false` (its items keep their icons in the palette), and Archive a
      # `title_class:`. The navigation is `Bali::SideMenu::Preview::DemoNavigation`; see
      # docs/guides/navigation.md.
      #
      # ```erb
      # <%= render Bali::SideMenu::Component.new(current_path: request.path, navigation: Navigation) %>
      # ```
      def from_navigation(controller_path: "projects/tasks")
        render_with_template(template: "bali/side_menu/previews/from_navigation",
                             locals: { controller_path: controller_path })
      end

      # @label With Trigger (keyboard)
      # `Bali::SideMenu::Trigger::Component` is the single control that opens the sidebar —
      # the same button Topbar, AppLayout and Navbar::Burger render. It is a real `<button>`,
      # so the whole drawer is operable from the keyboard: Tab to it, Enter or Space to open,
      # Tab through the items, Escape to close, and focus returns to the button.
      # Narrow the viewport below `lg` to see the drawer; above it the sidebar is permanent.
      def with_trigger
        render_with_template(template: "bali/side_menu/previews/with_trigger")
      end
    end
  end
end
