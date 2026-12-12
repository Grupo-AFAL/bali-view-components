# Component Usage Guide

This guide covers how to use Bali ViewComponents in your Rails views.

## Basic Rendering

All Bali components use Rails' ViewComponent library. Render them using the standard `render` helper:

```erb
<%= render Bali::Button::Component.new(name: 'Click Me') %>
```

## Component Naming Convention

Components follow this naming pattern:

```ruby
Bali::[Name]::Component
```

Examples:
- `Bali::Button::Component`
- `Bali::Card::Component`
- `Bali::Modal::Component`

---

## Common Parameters

Most components share these standard parameters:

| Parameter | Type | Description |
|-----------|------|-------------|
| `variant` | Symbol | Style variant (`:primary`, `:secondary`, etc.) |
| `size` | Symbol | Size modifier (`:xs`, `:sm`, `:md`, `:lg`, `:xl`) |
| `class` | String | Additional CSS classes |
| `data` | Hash | Data attributes for Stimulus |
| `**options` | Hash | Any additional HTML attributes |

---

## Colors

Every component that colours something takes the same two keywords, resolved by
`Bali::Color`:

| Keyword | Takes | Follows the DaisyUI theme? |
|---|---|---|
| `color:` | one of `:neutral :primary :secondary :accent :info :success :warning :error :ghost` | Yes |
| `custom_color:` | a hex string (`#rgb`, `#rrggbb`, and the alpha forms) | No — that is the point of it |

The hex itself stays fixed. Where Bali paints the hex as ink — StatCard's icon over the hex's
own tint, a Timeline marker or a Legend entry's icon on the page — the ink is the hex mixed 40%
into `base-content`, like `text-soft-*`, so it still follows light and dark.

The eight components on this contract are `Tag`, `Status`, `Heatmap`, `Chart`,
`Timeline::Item` / `Timeline::Header`, `StatCard`, `Kanban::Column` and `Legend::Item`. A value
outside the list raises `ArgumentError` at construction, naming the component and
the valid values; a removed Bulma name (`:danger`, `:link`, `:black`, `:dark`,
`:light`, `:white`) is told its replacement by name.

`:ghost` means "no colour of its own" — DaisyUI has no `--color-ghost`, so a
component either has a class for it (`badge-ghost`) or falls back to the theme's
own foreground.

Two components take names beyond this list on purpose: `Bali::Status` also
accepts its twelve fixed workflow colours (`:slate`, `:green`, …), which do *not*
follow the theme, because a workflow's "blue" is not the app's `primary`.

---

## Variants and Sizes

### Standard Variants

DaisyUI semantic colors available on most components:

| Variant | Use Case |
|---------|----------|
| `:primary` | Main actions, emphasis |
| `:secondary` | Secondary actions |
| `:accent` | Highlights, special elements |
| `:success` | Positive feedback, confirmations |
| `:warning` | Cautions, attention needed |
| `:error` | Errors, destructive actions |
| `:info` | Informational |
| `:neutral` | Subdued, neutral |
| `:ghost` | Minimal styling |

### Standard Sizes

| Size | Description |
|------|-------------|
| `:xs` | Extra small |
| `:sm` | Small |
| `:md` | Medium (usually default) |
| `:lg` | Large |
| `:xl` | Extra large |

---

## Components with Slots

Many components use ViewComponent slots for flexible content composition.

### Understanding Slots

Slots allow you to inject content into specific areas of a component:

```erb
<%= render Bali::Card::Component.new do |card| %>
  <% card.with_header(title: "Card Title") %>
  <% card.with_action do %>
    <%= render Bali::Button::Component.new(name: 'Save') %>
  <% end %>

  <%# Default content goes in the body %>
  <p>This is the card content.</p>
<% end %>
```

### Slot Types

| Syntax | Description |
|--------|-------------|
| `renders_one :name` | Single slot (0 or 1 instance) |
| `renders_many :name` | Multiple slots (0 or more instances) |

### Common Slot Patterns

**Single content slot:**
```erb
<%= render Bali::Card::Component.new do |c| %>
  <% c.with_title("My Title") %>
  Card body content here
<% end %>
```

**Multiple slots:**
```erb
<%= render Bali::Tabs::Component.new do |tabs| %>
  <% tabs.with_tab(title: "Tab 1", active: true) { "Content 1" } %>
  <% tabs.with_tab(title: "Tab 2") { "Content 2" } %>
  <% tabs.with_tab(title: "Tab 3") { "Content 3" } %>
<% end %>
```

**Slots with parameters:**
```erb
<%= render Bali::Card::Component.new do |c| %>
  <% c.with_image(src: "/image.jpg", alt: "Description") %>
  <% c.with_action do %>
    <%= render Bali::Button::Component.new(name: 'Action', variant: :primary) %>
  <% end %>
<% end %>
```

---

## Component Categories

### Layout Components

#### AppLayout

Top-level page shell. Renders `<body>` directly with optional banner, navbar,
sidebar, topbar, and main body slots. Designed for admin shells but the
slots are independent so non-shell layouts work too.

```erb
<%= render Bali::AppLayout::Component.new(fixed_sidebar: true) do |layout| %>
  <% layout.with_sidebar do %>
    <%= render 'layouts/admin_sidebar' %>  <%# typically a Bali::SideMenu %>
  <% end %>
  <% layout.with_topbar do %>
    <%= render 'layouts/admin_topbar' %>   <%# typically a Bali::Topbar %>
  <% end %>
  <% layout.with_body do %>
    <%= yield %>
  <% end %>
<% end %>
```

**Options:**
- `fixed_sidebar` - Sidebar uses `position: fixed`; content gets left padding (default: true). Must match the `fixed:` of the `SideMenu` in the slot — they share the same default, and a mismatch raises in development
- `viewport_locked` - Body locks to the visible viewport height (`100dvh`); only inner `<main>` scrolls (Linear/Notion app-shell pattern). Defaults to whether a fixed sidebar is actually rendered — pass explicitly to decouple
- `skip_link` - Render the "skip to main content" link as the first focusable element (default: true)
- `body_container` - `:wide` (default), `:contained`, `:narrow`, `:full`
- `flash` - Pass `flash` for built-in toast notifications, in a stack with the id `toast-notifications`
- `toast_position` - Where that stack sits: one of `ToastContainer`'s nine positions (default: `:bottom_end`) — see below
- `modal` / `drawer` - Render the shared `#main-modal` / `#main-drawer` and put their Stimulus controllers on `<body>`, so a `modal: true` / `drawer: true` trigger opens them from anywhere on the page — a chrome slot or a `popover: true` menu included (default: true)
- `mobile_bottom_padding` - Room under the content on a phone, for the browser's floating bar plus the device safe area (default: false) — see below

The layout renders `<main id="main-content" tabindex="-1">` so the skip link lands focus on it,
and so does a Modal or Drawer that closes with no trigger to give the focus back to.

**Decoupled scroll model**:
| `fixed_sidebar` | `viewport_locked` | Behavior |
|-----------------|-------------------|----------|
| `true` | `true` (default) | Full app shell — sidebar + topbar pinned, only body scrolls |
| `true` | `false` | Fixed sidebar but page scrolls (long forms) |
| `false` | `true` | Topbar pinned, no sidebar |
| `false` | `false` | Marketing-style page scroll |

##### The banner strip

`with_banner` is the full-width strip a host puts an impersonation warning, a
maintenance notice or a "you are in beta" note in. It spans the whole viewport
and the pinned sidebar starts **below** it — nothing to configure, and nothing
to declare about its height:

```erb
<% layout.with_banner do %>
  <div class="bg-warning text-warning-content px-4 py-2">
    Viewing as <strong>John Doe</strong>
  </div>
<% end %>
```

The `app-layout` Stimulus controller measures the strip with a `ResizeObserver`
and publishes `--bali-banner-height` on `<body>`; the sidebar's `top` and
`height` read it. That is what makes the cases apps hand-roll work for free:

- **Several banners at once.** The slot takes as many elements as you put in
  it, and the offset follows the total — no need to add up heights.
- **A banner the user dismisses**, or one a Turbo Stream adds later: measured
  when it changes, measured when it arrives.
- **A banner that wraps to two lines** on a narrow screen, or grows when a font
  finishes loading.

With no banner the variable is never written and the layout is byte-for-byte
what it was, so nothing changes for a page that does not use the slot.

The strip is `position: sticky`, so a warning that the session is impersonated
stays on screen while the page scrolls. Under `viewport_locked: true` the body
does not scroll and sticky does nothing, which is correct.

Only the *height* is JavaScript. The offset itself is one CSS rule, so a page
whose JavaScript has not run yet — or a host that never registers the
controller — renders exactly as it did before: the fallback in
`var(--bali-banner-height, 0px)` is the old behaviour.

##### A banner from a gem

A gem can paint its banner in the strip of every `AppLayout` with nothing
written in the host app — the case it exists for is an auth gem's "you are
viewing as" warning. It registers a callable in `Bali.layout_banners` from its
engine:

```ruby
# lib/my_gem/engine.rb
module MyGem
  class Engine < ::Rails::Engine
    initializer "my_gem.layout_banner" do
      Bali.layout_banners[:my_gem_impersonation] = lambda do |view|
        view.render("my_gem/impersonation_banner") if view.try(:impersonating?)
      end
    end
  end
end
```

The layout calls it with its view context, so it reaches the host's helpers,
and paints what it returns, in registration order, **above** what the page puts
in `with_banner`. The host does nothing: the strip, the sidebar offset and the
sticky position are the ones described above.

- **Return `nil` when there is nothing to show**, and decide that in the
  callable, not inside the partial: in development
  `annotate_rendered_view_with_filenames` wraps every partial in
  `<!-- BEGIN … -->` comments, so a partial that renders nothing still paints an
  empty strip there.
- **It runs on every page that renders an `AppLayout`**, whatever the controller — hence the `try`.
- **The key is the identity.** Registering the same key again replaces the
  banner, so code that runs again on reload (`config.to_prepare`) leaves one.
- **An exception is not rescued.** It takes the page down, as it would in
  `with_banner`. A banner that may vanish on error can rescue itself; one that
  must not, like an impersonation warning, could not opt out of a rescue in the
  layout.

##### The flash's toast stack

`flash:` renders the stack, `#toast-notifications`, which is also where a
`turbo_stream.append "toast-notifications"` lands. Two things a page may want of it
go through the host layout, the same way `with_body` does:

```erb
<%= render Bali::AppLayout::Component.new(
  flash: flash,
  toast_position: content_for?(:toast_position) ? content_for(:toast_position).strip.to_sym : :bottom_end
) do |layout| %>
  <% layout.with_toasts { yield :toasts } %>
  <% layout.with_body do %>
    <%= yield %>
  <% end %>
<% end %>
```

- **Move it.** A toast is as wide as its text, up to the width of a phone, and a stack in the
  bottom corner covers the button that ends a page. Such a page sends it to the top:
  `<% content_for(:toast_position) { "top_center" } %>`.
- **Add a toast of its own.** What a view puts in `content_for :toasts` goes into the same
  stack, after the flash's — one column, so the two never cover each other. A second
  `ToastContainer` in that corner would be a second fixed column, painted over this one.

```erb
<% content_for :toasts do %>
  <%= render Bali::Toast::Component.new(color: :info, duration: nil) do %>
    <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>Update the names in the minute?</span>
      <%= render Bali::Button::Component.new(name: "Update", size: :xs, variant: :ghost) %>
    </span>
  <% end %>
<% end %>
```

The stack renders when the layout is given `flash:` or `with_toasts`. A layout that draws
its own `ToastContainer` with the id `toast-notifications` passes `flash:` and deletes it
before adding `with_toasts`, or the page carries that id twice. `test/dummy`'s
`/toast-stack` is this page.

##### Reaching the bottom of the page on a phone

`mobile_bottom_padding: true` puts breathing room under the content so the last
row of a list, or the submit button of a long form, is not stuck behind the
phone's own chrome. It is **off by default**: 4rem of air on every mobile page
is a visual change no one asked for except the apps that need it.

```erb
<%= render Bali::AppLayout::Component.new(mobile_bottom_padding: true) do |layout| %>
```

It covers two different problems at once, and the difference matters when you
are debugging one of them:

| | What it is | How it is handled |
|---|---|---|
| Home indicator | The bar on a notched phone. Real, reported by the browser. | `env(safe-area-inset-bottom)`, which is `0px` everywhere else — free on desktop |
| Safari's floating bar | The translucent address/tab bar that hovers **over** the page in mobile Safari | A flat `4rem` under `sm`. It is **not** reported by `env()` — see below |

**The gotcha: Safari's floating bar is not safe-area.** `env(safe-area-inset-*)`
describes the *display cutout*, not browser UI painted over the viewport. In
mobile Safari the bottom bar overlaps the page and `env(safe-area-inset-bottom)`
stays `0px`, so a layout that trusts `env()` alone still hides its last row
behind the bar. That is why the constant sits next to the environment value
instead of being replaced by it.

**`env()` only reports anything if the page opts in.** The insets are `0px`
until the document declares it wants the full display:

```erb
<%# In your layout's <head> %>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0f172a">
```

`viewport-fit=cover` is what turns the insets on — without it the safe-area half
of this option is a no-op. `theme-color` is unrelated to layout but belongs to
the same five-minute setup: it paints the browser's own chrome to match the app
instead of leaving a white strip above a dark page. Neither meta tag is Bali's
to render — they live in the host's layout `<head>`, outside the component.

#### Topbar

Top-of-content bar that sits inside the AppLayout's `with_topbar` slot. 56px
tall to align horizontally with the SideMenu's brand row. Slots: brand,
search, actions (many), user_menu.

**Topbar or Navbar?** Decide by what the strip *is*, not where it sits. When the
sidebar is the navigation and the top strip carries search / notifications / the
user menu, that strip is app chrome: use **Topbar** — a `<header>` (banner
landmark) rendered inside the content column, sharing `--bali-chrome-height`
with the sidebar's brand row, with its own mobile hamburger. When the top bar
IS the navigation (no sidebar, marketing shells), use **Navbar** — the page's
`<nav>`, rendered full-width above everything. A Navbar over a sidebar-driven
layout announces a second navigation landmark with nothing navigational in it.
The AppLayout previews model both: "Topbar + Sidebar + Content" and
"Navbar + Content".

```erb
<%= render Bali::Topbar::Component.new do |topbar| %>
  <% topbar.with_search do %>
    <%# The Command renders its own search-well trigger — no slot needed. %>
    <%= render Bali::Command::Component.new do |cmd| %>
      <% cmd.with_group(name: "Pages") do |g| %>
        <% g.with_item(title: "Dashboard", icon: 'layout-dashboard', href: '/') %>
      <% end %>
    <% end %>
  <% end %>

  <% topbar.with_action do %>
    <%= render Bali::Topbar::IconAction::Component.new(
      icon: 'bell', aria_label: 'Notifications', badge: true, badge_id: 'notifications-badge'
    ) %>
  <% end %>

  <% topbar.with_user_menu do %>
    <%= render Bali::Topbar::UserMenu::Component.new(
      name: current_user.name,
      email: current_user.email,
      sign_out: { href: sign_out_path }
    ) do |menu| %>
      <% menu.with_item(name: 'Profile', href: profile_path, icon: 'user') %>
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `menu_id` - DOM id of the sidebar the `lg:hidden` hamburger opens. Defaults to `Bali::SideMenu::Component::DEFAULT_ID`. Pass `nil` for layouts without a sidebar

The root element is a `<header>` (the page's banner landmark) and the hamburger is a `Bali::SideMenu::Trigger::Component`.

The search zone takes whatever width the actions leave, and it is a size container: below
7rem the Command's default trigger folds to a 32px square with the magnifier (see Command's
triggers). With the six actions of the `topbar/six_actions` preview, at 320px the zone gets
2px and not even the icon fits: hide an action below `sm`, as in
`IconAction::Component.new(..., class: "max-sm:hidden")`.

##### Topbar::UserMenu

The prefabricated user dropdown for the `with_user_menu` slot — a preset of
`Bali::Dropdown` (like `ActionsDropdown`), so keyboard navigation, Escape,
`aria-expanded` and `popover:` come with it. The trigger is an avatar (photo
via `avatar_url:`, or initials with a deterministic colour derived from
`name:` — see Avatar), the name (from `md` up, cut with an ellipsis at 12rem)
and a chevron (from `sm` up; below it the trigger is the avatar alone). The panel
opens with a non-actionable name/email header, then your `with_item`s, then
the **Dark mode** switch when `Bali.themes` declares a `dark:` theme, then the
sign-out entry (see *Dark mode* in `docs/guides/custom-themes.md`). The header's
two lines wrap inside the panel, the email at any character.

**Options:**
- `name` (required) - the user's full name; feeds avatar, header and the trigger's `aria-label`
- `initials` - the avatar's letters, passed to Avatar as given. Without it Avatar derives them from `name:` (first given name and first surname, see Avatar's *Initials rule*); pass them for a name that rule misreads, like one surname after two given names: `initials: "JP"` for "Juan Carlos Pérez", not the derived "JC"
- `email` - second line of the header; omitted when absent
- `avatar_url` - photo for the avatar; wins over the initials
- `sign_out` - `{ href:, method: :delete }`. **No default route**: without this hash the item is not rendered, so the gem stays uncoupled from bali-auth and from the host's route names. With bali-auth: `sign_out: { href: bali_auth.sign_out_path }`. The default `:delete` submits a real form (`button_to`) that cannot degrade to a GET; extra keys (`name:`, `confirm:`, `data:`, ...) reach the item
- Everything else is `Bali::Dropdown::Component`'s (`align:` defaults to `:end` here)

`with_item` is Dropdown's items lambda: `method:`, `icon:`, `modal:`, `drawer:`
all work. A UserMenu with no items, no `sign_out:` and no dark theme declared
renders nothing — a menu with nothing actionable in it is not a menu.

##### Topbar::IconAction

One icon button for the `with_action` slot — the notification bell packaged. A
`<button>` by default, an `<a>` when given `href:`.

```erb
<%= render Bali::Topbar::IconAction::Component.new(
  icon: 'bell', aria_label: 'Notifications', badge: 3, badge_id: 'notifications-badge'
) %>
```

**Options:**
- `icon` (required) - icon name (Bali::Icon pipeline)
- `aria_label` (required) - accessible name (`aria-label` + `title`); an icon-only control without one has no name. It was `label:` in the v3.1 betas — the old keyword raises with a message naming the replacement
- `href` - renders an `<a>` (navigation) instead of a `<button>` (action)
- `badge` - `true` draws the small dot; a number or string draws a count pill; `nil` draws nothing
- `badge_id` - DOM id of the indicator `<span>`, so the host can `turbo_stream.replace` it. Alone (no `badge:`) it renders the span empty and hidden — a stream can light it up later. The component brings no polling and no channel, only the target
- `active` - marks this as the current section: daisyUI's `btn-active` state, plus `aria-current="page"` when the control is a link
- `max_count` - cap for an Integer `badge:` (default 99): anything above renders as "99+". Strings pass through untouched, so a host that formats its own count keeps full control

##### Topbar::Inbox

The one icon for what is waiting on the person and their notices (#1512), in place of an inbox
icon and a bell. A plain click opens a popover over the page and loads it then; a modified click,
or no JavaScript, follows the link to the full page. The pages and the badge come from
[Engine models](engine-models.md#inbox-and-notices-bali_notices).

```erb
<%= render Bali::Topbar::Inbox::Component.new(
  badge: inbox_badge, href: inbox_path, popover_url: popover_inbox_path,
  badge_url: badge_inbox_path, stream: current_user
) %>
```

**Options:**
- `badge` (required) - a `Bali::Inbox::Badge`: `pending` draws the count pill (IconAction's, capped at 99+), `unread` adds a primary dot. `nil` renders nothing
- `href` (required) - the full page
- `popover_url` (required) - what the popover's frame loads on its first open; later opens reload it
- `badge_url` - what the icon fetches when a new notice arrives on `stream:`
- `stream` - the owner; renders `turbo_stream_from owner, :bali_inbox`

The link's accessible name is the badge's own text («Bandeja: 6 pendientes, hay avisos sin
leer»), so a refresh updates the number, the dot and the name together. The popover is a
`role="dialog"` positioned by tippy on `<body>`. Escape closes it and gives the focus back to the
icon; a click outside closes it and leaves the focus where the click put it. Opened while a Turbo
visit is still loading, it is open on the page the visit brings; following a link from the open
popover lands with it closed. The trigger is never prefetched: a hover would load the whole
page for a click that opens the popover instead.

##### Topbar::ToolsMenu

The internal-tools dropdown for the `with_action` slot — jobs dashboard, adoption
dashboard, captured email, Rails routes, repository, Sentry: four apps in the group each
built this separately and converged, on their own, on the same mechanism. The component is
domain-agnostic: it never evaluates permissions.

```erb
<% topbar.with_action do %>
  <%= render Bali::Topbar::ToolsMenu::Component.new(tools: visible_internal_tools) %>
<% end %>
```

**Options:**
- `tools` (required) - array of `Tool`, **already filtered by permission** — the gem never
  decides who can see what, only what exists in this environment
- `icon` - trigger icon (default `"wrench"`)
- `aria_label` - accessible name of the (icon-only) trigger; defaults to the translated
  `"Tools"` / `"Herramientas"`
- `align` - horizontal axis of the dropdown (default `:end`)

A tool is dropped when it is not `available?` against the render's own view context, and
the whole component renders nothing (`render?` → `false`) when none are left — a trigger
that opens an empty panel is worse than not having one. Each item opens in a new tab
**except** `in_app:` ones, which keep the host's chrome.

`Bali::Topbar::ToolsMenu::Tool.new(key:, icon:, route_helper: nil, url: nil, in_app: false, name: nil, meta: {})`
builds one entry. `route_helper` and `url` are exclusive and exactly one is required:
`route_helper` is a route helper name the tool's *view context* (not
`Rails.application.routes.url_helpers`) must respond to **directly** — it has to end in
`_path` or `_url`, or `Tool.new` raises, because a name behind an engine proxy
(`main_app.foo_path`) can't be expressed this way; `url` is a lambda re-read on every call.
`key` picks the default label from seven known translations (es/en); `name:` overrides it,
and a host can override a known key too (`topbar.tools_menu.items.<key>`, same cascade for
the trigger's own label via `topbar.tools_menu.trigger_label`). `meta` is free for the
host — the gem carries it but never reads it.

#### Card

Content container with optional header, image, and actions.

```erb
<%= render Bali::Card::Component.new(style: :bordered, shadow: true) do |c| %>
  <% c.with_image(src: "/photo.jpg") %>
  <% c.with_title("Card Title") %>
  <p>Card description text.</p>
  <% c.with_action do %>
    <%= render Bali::Button::Component.new(name: 'Details', variant: :primary) %>
  <% end %>
<% end %>
```

**Options:**
- `style` - `:default`, `:bordered`, `:dash`, `:flush` (no border, radius or shadow — a section of a container that draws the frame itself; a divider such as `class: "border-b border-base-300"` still applies)
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl`
- `side` - Horizontal layout (image on side)
- `image_full` - Image overlays entire card
- `shadow` - Enable shadow (default: true)
- `href` - Renders the card's root element as an `<a class="card">` with a hover shadow affordance, making the whole card one link (drill-downs). The card's content must not contain links or buttons then — interactive content inside an `<a>` is invalid HTML (default: nil)

**Slots:**
- `with_header(title:, subtitle:, icon:, icon_class:, **html_options)` - The full header row:
  an optional Lucide icon at 24 px, the `<h2 class="card-title">`, an optional subtitle and a
  `with_badge` slot. The badge sits at the far end of the row, and wraps below the title —
  still at the far end — when the two do not fit side by side. `icon_class` paints the icon
  **alone** — a class on the header would tint the title with it too, because the SVG inherits
  `currentColor` from the wrapper.
- `with_title(text, **html_options)` - A bare `<h2 class="card-title">`, for a text-only title.
- `with_image(src:, href:, alt:, figure_class:)`, `with_action(href:, class:)`.

**A title with an icon is `with_header`, not `with_title`.** The title slot takes text and
HTML attributes, nothing else: `with_title("Needs your approval", icon: "triangle-alert")`
renders `<h2 icon="triangle-alert">` — a literal attribute, silently, because every keyword
that is not `class:` is passed through to the tag.

```erb
<%# ❌ paints an `icon` attribute on the <h2> and no icon %>
<% c.with_title('Needs your approval', icon: 'triangle-alert') %>

<%# ✅ %>
<% c.with_header(title: 'Needs your approval', icon: 'triangle-alert',
                 icon_class: 'text-soft-warning') %>
```

#### Modal

Dialog overlay for focused interactions. Renders a native `<dialog>` and opens it with
`showModal()`, so the panel is painted in the top layer, the page behind it is inert, and
Escape comes from the element. Opening gives the focus to the content's `autofocus`, else to
its first control, or to the panel itself when that control is a date or time field (flatpickr),
whose calendar would open by itself. Closing gives the focus back to what opened it; when
nothing did — a modal rendered `active:` — it goes to the page's `<main>`, which outside
`Bali::AppLayout` needs `tabindex="-1"` to take it. See
[Overlays and the top layer](overlays-and-the-top-layer.md) for what that means for
anything you render over it.

There is no trigger slot: a modal opens from OUTSIDE — a `Bali::Link` with `modal: true`
fetches it (remote), or a `Bali::Button` with `modal: { id:, local: true }` opens one
already rendered on the page. The title goes in the `with_header` slot, not in a keyword.

```erb
<%# The trigger, wherever the action lives: %>
<%= render Bali::Button::Component.new(name: 'Open Modal', modal: { id: 'confirm-modal', local: true }) %>

<%# The modal itself: %>
<%= render Bali::Modal::Component.new(id: 'confirm-modal', shared: false, active: false) do |modal| %>
  <% modal.with_header(title: "Confirm Action") %>

  <p>Are you sure you want to proceed?</p>

  <% modal.with_actions do %>
    <%= render Bali::Button::Component.new(name: 'Cancel', variant: :ghost, data: { action: 'modal#close' }) %>
    <%= render Bali::Button::Component.new(name: 'Confirm', variant: :primary) %>
  <% end %>
<% end %>
```

**A pre-rendered ("local") modal** — content already on the page, opened by name with no
fetch — is declared with an explicit `id:` and `shared: false`, and opened from any
trigger carrying `modal: { id:, local: true }` (`Bali::Link`, `Bali::Button`, or a
dropdown item):

```erb
<%= render Bali::Button::Component.new(name: 'Edit health',
                                       modal: { id: 'health-modal', local: true }) %>

<%= render Bali::Modal::Component.new(id: 'health-modal', active: false, shared: false) do |m| %>
  <% m.with_header(title: 'Edit health') %>
  <% m.with_body do %>
    <%# server-rendered content; opening does not fetch anything %>
  <% end %>
<% end %>
```

`shared: false` (which requires the `id:`) keeps the modal out of broadcast opens — an
open event that names no modal must never open this one alongside the layout's shared
`#main-modal` (#854) — and gives it its own controller instance so the event naming it is
answered by this dialog and not the first one in the DOM.

**On a page that refreshes by morph**, an open modal or drawer is left as it is, so what the
reader is looking at or typing does not move under them. A `turbo-frame` with `src:` and
`refresh: :morph` inside it still reloads, as Turbo reloads that frame anywhere else on the
page: put there what has to stay current while the panel is open. Closing puts back the
content of the latest refresh — a remote panel's skeleton, a local panel's server-rendered
content — so a local panel opened again shows what the page shows, and a form left half
typed is discarded.

#### Drawer

Slide-in panel from edge of screen. Like `Modal`, a native `<dialog>` opened with
`showModal()`.

There is no trigger slot here either — a `Bali::Link` with `drawer: true` fetches a page
into the shared drawer, and a `Bali::Button` with `drawer: { id:, local: true }` opens one
already rendered:

```erb
<%= render Bali::Link::Component.new(name: 'Open Settings', href: settings_path, drawer: true) %>

<%# Or, pre-rendered on the page: %>
<%= render Bali::Drawer::Component.new(title: "Settings", position: :right,
                                       drawer_id: 'settings-drawer', shared: false) do %>
  <p>Drawer panel content here.</p>
<% end %>
<%= render Bali::Button::Component.new(name: 'Open Settings', drawer: { id: 'settings-drawer', local: true }) %>
```

**Turbo Stream form submits** (Modal and Drawer): forms submitted with the
`modal#submit`/`drawer#submit` action and `data-turbo="true"` accept
`text/vnd.turbo-stream.html` responses — the streams are applied to the page
and the modal/drawer closes on success (an error stream keeps it open so the
form can re-render inside). Redirect and HTML responses behave as before.
The nearest `data-turbo` decides — the button's, else the form's, else an
ancestor's — and only `"true"` asks for streams, so `data: { turbo: false }`
keeps the plain HTML request.

A `type="submit"` button with a `name` sends its `name`/`value` with the form, as
the browser's own submit does: `f.submit "Approve", name: "decision", value:
"approve", drawer: true`. `Bali::Button` sends no pair: it renders
`type="button"` unless given `type: :submit`, and its `name:` is the label, not
the attribute.

The submit validates when the browser's own would: `novalidate` on the form, or
`formnovalidate` on the button, sends the form as it is, so a required field left
empty reaches the server and its errors are the ones shown. It sends the page's
token (`meta[name="csrf-token"]`) in `X-CSRF-Token`, as Turbo does, so a button
carrying `name: "_method"` is not refused for a form token minted for another
method.

A `type="submit"` button's `formaction` sends the form there instead of the form's
`action`. Its `formmethod: :get` sends a GET with the fields as the query, the
CSRF token left out, asking for HTML only (as Turbo, `data-turbo` or not); an
answer that does not redirect is shown in the panel without
`bali:modal:success`. Any other `formmethod` POSTs, as
`f.button(formmethod: :delete)` renders `formmethod="post"` plus `_method`.

```erb
<%# In the drawer content %>
<%= form_with model: @tag, data: { turbo: true } do |f| %>
  ...
  <%= render Bali::Button::Component.new(name: 'Save', data: { action: 'drawer#submit' }) %>
<% end %>
```

```ruby
# Controller — partial update instead of full-page redirect
respond_to do |format|
  format.turbo_stream do
    render turbo_stream: [
      turbo_stream.replace('systems-card', partial: 'systems_card'),
      turbo_stream.append('toast-notifications', partial: 'toast')
    ]
  end
end
```

#### Columns

Responsive column layout that stacks on mobile and sits side-by-side on `md+`; pass `cols:` to switch to CSS Grid auto-flow mode (no `with_column` wrappers needed).

```erb
<%= render Bali::Columns::Component.new(gap: :lg) do |c| %>
  <% c.with_column(size: :one_third) do %>
    Sidebar content
  <% end %>
  <% c.with_column do %>
    Main content fills remaining space
  <% end %>
<% end %>
```

**Options:**
- `gap` - Space between columns: `:none`, `:px`, `:xs`, `:sm`, `:md`, `:lg`, `:xl`, `:'2xl'` (default: `:md`)
- `cols` - Grid columns 1-12; enables grid auto-flow mode where children render directly (default: `nil`)
- `cols_md` - Grid columns at the `md` breakpoint, 768px+ (default: `nil`)
- `cols_lg` - Grid columns at the `lg` breakpoint, 1024px+ (default: `nil`)
- `cols_xl` - Grid columns at the `xl` breakpoint, 1280px+ (default: `nil`)
- `wrap` - Allow columns to wrap to multiple lines (default: `false`)
- `center` - Center columns horizontally (default: `false`)
- `middle` - Center columns vertically (default: `false`)
- `mobile` - Keep columns horizontal on mobile instead of stacking (default: `false`)

#### Hero

Full-width hero section (DaisyUI `hero`) with title, subtitle, and action slots.

```erb
<%= render Bali::Hero::Component.new(size: :md, color: :primary) do |c| %>
  <% c.with_title('Hello there') %>
  <% c.with_subtitle('Provident cupiditate voluptatem et in.') %>
  <% c.with_actions do %>
    <%= render Bali::Button::Component.new(name: 'Get Started', variant: :secondary) %>
  <% end %>
<% end %>
```

**Options:**
- `size` - Minimum height: `:sm`, `:md`, `:lg` (full screen) (default: `:md`)
- `color` - Background color: `:base`, `:primary`, `:secondary`, `:accent`, `:neutral` (default: `:base`)
- `centered` - Center-align the hero content (default: `true`)

#### Level

> **Deprecated in v3, removed in 4.0.** Level is a flex row with `justify-between` and
> nothing else: `<div class="flex justify-between items-center gap-4">` does the same
> without a component in between. For a page header use
> [PageHeader](#pageheader), which is what Level was holding up.

Horizontal bar that spreads content between left and right sides, wrapping on small screens; use `with_item` directly when positioning is not needed.

```erb
<%= render Bali::Level::Component.new(align: :center) do |c| %>
  <% c.with_left do |l| %>
    <% l.with_item(text: 'Left Item 1') %>
    <% l.with_item(text: 'Left Item 2') %>
  <% end %>
  <% c.with_right do |r| %>
    <% r.with_item(text: 'Right Item 1') %>
  <% end %>
<% end %>
```

**Options:**
- `align` - Vertical alignment of items: `:start`, `:center`, `:end` (default: `:center`)

#### PageHeader

Page-level header with title, subtitle, optional back button, and right-aligned content (the block).

```erb
<%= render Bali::PageHeader::Component.new(
  title: 'Movies',
  subtitle: 'Manage your catalog',
  back: { href: movies_path }
) do %>
  <%= render Bali::Link::Component.new(name: 'New Movie', href: new_movie_path, variant: :primary) %>
<% end %>
```

**Options:**
- `title` - Title text; use the `with_title` slot for a custom tag or classes (default: `nil`)
- `heading` - Element of the constructor-provided `title` (default: `:h1`). Semantic only,
  like the slot's `tag:` — the size stays `TITLE_CLASSES`.
- `subtitle` - Subtitle text; use the `with_subtitle` slot for a custom tag or classes (default: `nil`)
- `align` - Vertical alignment of left/right content: `:top`, `:center`, `:bottom` (default: `:center`)
- `back` - Back button options hash, requires `href` (e.g. `{ href: path }`) (default: `nil`)
- `responsive` - Stack the header, and give the back button its own row, below `sm` (default: `true`)

**Slots:**
- `with_title(text, tag: :h1, **options)` - The page's heading. A block is the heading's
  *content*, not a replacement for it — a heading inside the block nests one heading in
  another. Nothing renders without text or a block.
- `with_subtitle(text, tag: :p, **options)` - Renders a `<p>`; pass `tag:` for a heading.
- `with_title_tag` - Badges beside the title. They render as siblings of the heading so they
  stay out of its accessible name, and the row wraps on narrow viewports.
- `with_title_mark` - An icon in a box or a `Bali::Avatar` before the title, outside the heading
  and `aria-hidden` (beside the name it can only repeat it), so decorative only: nothing
  focusable inside. At the default title size (`text-2xl`) a mark up to 32px (`Bali::Avatar`
  `size: :xs`) is centred on the title's first line however many lines the title wraps to; a
  taller one sits at the top of the row and grows it.

```erb
<%= render Bali::PageHeader::Component.new(title: person.name) do |header| %>
  <% header.with_title_mark do %>
    <%= render Bali::Avatar::Component.new(name: person.name, size: :xs) %>
  <% end %>
<% end %>
```

**Headings.** The title defaults to the page's `h1`. If your layout already renders one,
pass `heading: :h2` on the constructor, or `tag: :h2` on the `with_title` slot — see the
[migration guide](migration-v2-to-v3.md). Both set the element only; the size comes from
`TITLE_CLASSES` and is overridden with `class:`. The page components pass `heading:`
contextually — `h1` on a page, `h2` inside a drawer (see
[the shared surface](#the-shared-surface)).

**Accessibility.** The back button is icon-only, so it carries a default `aria-label` from
`bali_view.page_header.back`. Pass a visible `name:` and the label is skipped, so the
accessible name keeps matching the visible one.

#### Footer

Responsive site footer (DaisyUI `footer`) with brand, link sections, and bottom copyright slots.

```erb
<%= render Bali::Footer::Component.new(color: :neutral) do |footer| %>
  <% footer.with_brand(name: 'ACME Industries', description: 'Providing reliable tech since 1992.') %>
  <% footer.with_section(title: 'Company') do |section| %>
    <% section.with_link(name: 'About us', href: '/about') %>
    <% section.with_link(name: 'Contact', href: '/contact') %>
  <% end %>
  <% footer.with_bottom do %>
    <p>Copyright 2026 - All rights reserved</p>
  <% end %>
<% end %>
```

**Options:**
- `color` - Background color preset: `:neutral`, `:base`, `:primary`, `:secondary` (default: `:neutral`)
- `center` - Center-align footer content (default: `false`)

#### SplitView

The inbox shape: a list on the left, the detail of the selected row on the right
inside a Turbo Frame, so a row click swaps only the right column and the list
keeps its scroll position and its highlight.

```erb
<%= render Bali::SplitView::Component.new(frame_id: "inbox-detail") do |split| %>
  <% split.with_list(header: "Inbox", count: @pagy.count,
                     selected: params[:selected], pagy: @pagy) do |list| %>
    <% @items.each do |item| %>
      <% list.with_item(id: item.id, href: inbox_path(selected: item.id),
                        title: item.title, subtitle: item.subtitle,
                        icon: item.icon, meta: item.due_label,
                        meta_color: (:error if item.overdue?)) do |row| %>
        <% row.with_tag(text: item.kind_label, color: :info) %>
      <% end %>
    <% end %>
  <% end %>

  <% if @selected %>
    <% split.with_detail { render "detail_pane", item: @selected } %>
  <% else %>
    <% split.with_empty_detail do %>
      <%= render Bali::EmptyState::Component.new(title: 'Select an item', icon: 'inbox') %>
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `frame_id` - **Required.** Id of the detail Turbo Frame; rows point at it with `data-turbo-frame`, so it must be unique in the page
- `master_width` - Width of the left column from `lg` up. A CSS length or percentage (default: `"420px"`); anything more expressive overrides `--bali-split-master-width` in your own stylesheet
- `advance` - Emit `data-turbo-action="advance"` on the frame, so a row click pushes its URL into the history and the selection is deep-linkable (default: `true`)
- `frame_options` - HTML attributes for the detail `<turbo-frame>` itself (the other options go to the container). `class:` is added to the component's and `data:` merged into it key by key, so the `turbo_action` of `advance` stays unless you name one, which wins; `id:` raises, because it is `frame_id`. It is how a stacked layout scrolls the detail into view after a click: `frame_options: { autoscroll: true, data: { autoscroll_block: "start" } }`, plus a `lg:hidden` marker as the detail's first child — see `docs/guides/master-detail.md`
- `height` - `:content` (default) grows with the content and lets the page scroll; `:full` fills the nearest ancestor with a definite height and gives **each pane its own scrollbar**. `:full` is `height: 100%` plus a flex chain — no measured offsets, no JavaScript — so pair it with `Bali::AppLayout::Component.new(viewport_locked: true)`, which is what makes `<main>` a bounded box. With no bounded ancestor it fills nothing, visibly. Inert below `lg`, where the panes are stacked and cannot both fill one screen

**Slots:**
- `with_list` - The structured listing, and the way to build a master
- `with_master` - Free-form left column: the escape hatch for a listing `with_list` does not fit
- `with_detail` - What the server renders for the current selection
- `with_empty_detail` - Shown inside the frame when there is no selection; ignored when `detail` is present

**The list writes the row wiring.** `data-turbo-frame`, `data-split-view-target`,
`data-action` and `aria-current` come from the component — they were the same
four attributes in every host template, and one of them missing meant a row that
silently reloaded the page. Selection is decided once: `with_list(selected:)`
takes the id of the selected record and each item its own `id:`.

**`with_list` options:** `header`, `count`, `selected`, `pagy`, `next_url`,
`infinite_scroll` (default `true`), `item_name`, `max_height`. `with_empty_state`
replaces the rows when there are none, `with_filter` adds a pill to the filter
band between the header and the rows, and `with_group` puts runs of rows under
headings.

**`with_item` options:** `title` and `href` are required; `id`, `subtitle`,
`icon`, `meta`, `meta_color` (`:error`, `:warning`; `:success` and `:primary`
are deprecated, removed in 4.0) are optional, `with_tag(text:, color:)` adds any
number of badges, and a block renders free content under the subtitle.

**Grouping is `with_group(key:, label:, count:)`,** and the rows move into it:
`group.with_item(...)` takes exactly what `list.with_item` takes, so the row call
does not change. `count:` is the group's **total** from the server, not the rows
on screen — the client only ever holds the pages loaded so far. Rows and groups
in the same list is refused: loose rows would render above the first heading,
belonging to no group.

Grouping asks one thing of the query: **order by the group key first**
(`order(:kind, :created_at)`). Infinite scroll appends whole pages, so ordered by
the group a page boundary can only fall inside one group — the last on a page
continued by the first on the next — and that single seam is what the controller
merges, dropping the arriving heading and moving its rows under the one on
screen. Ordered by anything else the same heading comes back once per page; the
component leaves the repeat visible and says why in the console rather than
filing rows under an earlier heading, which would silently reorder what the
server sent. Full treatment in `docs/guides/master-detail.md`.

**Paging is infinite by default.** Given a `pagy:`, the list renders ordinary
pagination controls plus a sentinel; the `split-view-list` controller hides the
controls on connect and fetches the same index URL one page further on as the
sentinel comes into view, appending the rows. No endpoint, no Turbo Stream and
no partial of its own — and a reader without JavaScript keeps working controls,
because enhancement removes them rather than summoning them.

**Filtering is links, not a system.** `with_filter(label:, param:, value:, count:)`
adds a pill to a band between the header and the rows — outside the scroll area so
the pills stay put, inside the card so they read as part of the listing. There is
no form, no submit and no clear button: a filter is a URL, and **the component
builds it** from the current request. `with_list(filter_mode:)` picks the
semantics: `:single` (default) is a bucket strip where one value is active and
clicking the active pill drops the param — what replaces a Clear control — and
`:multi` toggles each pill independently over a multi-valued param
(`"q[status_in]"`), adding or removing its own value and leaving the rest alone.
Every other param survives the click; `page` is dropped, because filtering starts
the listing over. `href:`/`active:` are the escapes.

State reaches a screen reader without `aria-pressed`, which browsers drop on
`role=link`: `:single` marks the one active pill `aria-current="true"`, `:multi`
cannot (several are current at once) and both put an `sr-only` note in the active
pill saying clicking removes it. The look hangs off `data-active`, so the modes
look identical while their semantics differ. The band is one group and wraps,
because a master column is ~420px wide and a filter panel does not belong in one.

A pill click is an ordinary full-page GET, so the infinite scroll resets to page
one by itself and the filter params travel into the pages the sentinel fetches
without the controller knowing what a filter is.

Below `lg` the panes stack, master on top, with no extra JavaScript.

The full pattern — the Rails wiring, deep-linking, the two empty states a
filtered list needs, what happens when the detail request fails, and the
full-page-on-a-phone variant — lives in the
[master-detail guide](master-detail.md).

---

### Navigation Components

#### SideMenu

Vertical sidebar with brand row, sectioned nav, optional module switcher, and
bottom-pinned items. Used inside `Bali::AppLayout`'s `with_sidebar` slot.

```erb
<%= render Bali::SideMenu::Component.new(current_path: request.path, collapsible: true) do |menu| %>
  <%# Brand slot — accepts icon + text or any custom HTML %>
  <% menu.with_brand do %>
    <%= lucide_icon('clapperboard', size: 24) %>
    <span class="truncate">My App</span>
  <% end %>

  <%# Optional: multiple modules → renders a switcher dropdown above the lists %>
  <% menu.with_menu_switch(title: 'Admin', icon: 'shield', href: admin_root_path) %>
  <% menu.with_menu_switch(title: 'Reports', icon: 'bar-chart-3', href: reports_path) %>

  <% menu.with_list(title: 'Main') do |list| %>
    <% list.with_item(name: 'Dashboard', href: '/', icon: 'layout-dashboard', match: :exact) %>
    <% list.with_item(name: 'Movies', href: movies_path, icon: 'film', match: :crud) %>
  <% end %>

  <% menu.with_bottom_group(name: 'Settings', icon: 'settings') do |group| %>
    <% group.with_item(name: 'Profile', href: '#', icon: 'circle-user') %>
    <% group.with_item(name: 'Sign out', href: '#', icon: 'log-out') %>
  <% end %>
<% end %>
```

**Options:**
- `current_path` (required) - For active-state matching
- `id` - DOM id every trigger targets through `aria-controls` (default: `DEFAULT_ID`, `"side-menu"`)
- `fixed` - Fixed-to-viewport sidebar (default: true). Must match `AppLayout`'s `fixed_sidebar:`
- `collapsible` - Show desktop collapse toggle and icon-only collapsed state
- `brand` - Simple text brand. For richer brand (logo + text, custom HTML), use the `with_brand` slot instead
- `aria_label` - Accessible name of the `<nav>` landmark (default: translated "Sidebar")
- `group_behavior` - `:expandable` (default, DaisyUI collapse) or `:dropdown` (hover dropdown for nested items)
- `reveal_current` - Scroll the menu so the current page's item is in view (default: true)
- `navigation` - The app's `Bali::Navigation::Base` subclass: a switch per module and the current module's lists, drawn ahead of the block's slots (see [Navigation](navigation.md))

Renders a `<nav aria-label>` whose items are a `ul`/`li` list, with `aria-current="page"` on the
item pointing at the current page.

**The current item is scrolled into view on connect.** Every navigation re-renders the sidebar
and its scroll returns to the top, so in a menu taller than the screen the active item lands
out of view and the sidebar stops answering "where am I" — the whole reason it highlights
anything. `fixed: true` makes it more likely, since the sidebar is pinned and the menu scrolls
inside it (#1099).

It only ever moves the menu's own `scrollTop`, never the page's, and it does nothing when the
item is already visible, so there is no jump on the pages that were fine. In a **closed mobile
drawer** it waits: that panel is `inert` and translated off screen, so it is revealed when the
drawer opens instead. Pass `reveal_current: false` for a sidebar whose scroll position is
yours to manage.

Turning it on is also what makes an inline, non-collapsible sidebar carry the Stimulus
controller at all — before, that combination got none.

**Stacked switchers: a menu subdivided in levels (#1539).** The module switcher is the first
level. Each `with_switcher` adds one more under it, in the order declared, for the context the
module's pages follow (the integration, the branch, the project being viewed). There is no
limit to how many.

```erb
<% menu.with_switcher(label: 'Integración', accent: true) do |switcher| %>
  <% @warehouses.each do |warehouse| %>
    <% switcher.with_option(title: warehouse.name, subtitle: warehouse.kind, icon: 'warehouse',
                            href: selection_path, method: :patch,
                            params: { warehouse_id: warehouse.id, return_to: request.path },
                            badge: 'Ver', active: warehouse == current_warehouse) %>
  <% end %>
<% end %>
```

- An option takes the module switch's arguments (`title`, `subtitle`, `icon`, `href`,
  `active`, `authorized`) plus `method:`, `params:` and `badge:`.
- `method:` other than `:get` makes the option a form (`button_to`) instead of a link. A
  selector that changes state on the server must not be a link: Turbo prefetches links on
  hover, and the hover would change the selection.
- A switcher renders with a single option (it says where you are); the module switcher still
  hides itself with one menu. With no authorized option, it renders nothing, and no empty stack.
- With no `active:` option, a context switcher's trigger shows `placeholder:` (default
  "Choose…"/"Elige…") instead of naming the first option: nothing is selected. The module
  switcher keeps falling back to the first module.
- The current option is marked `is-current` (a primary tint, links and forms alike), not
  daisyUI's `menu-active`, whose neutral fill hides the option's subtitle.
- `label:` puts a small heading above the trigger; `accent: true` gives the trigger the primary
  border and icon, for the selector the screens depend on.
- The `side-menu` controller keeps one level open at a time (opening one closes the others),
  and click-outside and Escape close whichever is open. It does not use an exclusive
  `<details name>`: that needs Safari 17.2+ and would tie the selectors of two side menus on
  one page.
- The trigger's border, padding and hover are defaults in `index.css`, so a host can override
  them with utilities.

#### SideMenu::Trigger

The single button that opens a `SideMenu` — rendered for you by `Topbar`, by `AppLayout`'s
fallback mobile chrome, and by `Navbar::Burger(type: :sidebar)`. Render it directly for custom
chrome.

```erb
<%= render Bali::SideMenu::Trigger::Component.new %>
<%= render Bali::SideMenu::Trigger::Component.new(menu_id: 'reports-menu', icon: 'panel-left') %>
```

**Options:**
- `menu_id` - id of the sidebar it opens; becomes its `aria-controls` (default: `SideMenu::Component::DEFAULT_ID`)
- `icon` - icon name, or `nil` and pass content for custom markup

It keeps `aria-expanded` in sync with the sidebar, and the sidebar hands focus back to it when
the drawer closes.

**Brand row aligns** with `Bali::Topbar` (both 56px) so they form one continuous chrome divider when paired in `Bali::AppLayout`.

**Match types** for `with_item`: `:exact`, `:partial`, `:starts_with`, `:crud` (matches `/path` and `/path/123/edit` etc).

#### Command

⌘K-style command palette / launcher. Modal panel with search input, grouped
results, keyboard navigation, and a global ⌘K (Mac) / Ctrl+K (Windows) shortcut.

```erb
<%# The search-well trigger is built in — size it via `class:`, no slot needed. %>
<%= render Bali::Command::Component.new(placeholder: 'Search…', class: 'max-w-md') do |c| %>
  <% c.with_group(name: 'Pages', mode: :navigation) do |g| %>
    <% g.with_item(title: 'Dashboard', meta: 'Overview', icon: 'layout-dashboard', href: '/') %>
    <% g.with_item(title: 'Movies', meta: 'Catalog', icon: 'film', href: movies_path) %>
  <% end %>

  <% c.with_group(name: 'Recents', mode: :recent) do |g| %>
    <% g.with_item(title: 'Last viewed doc', icon: 'file-text', href: '/docs/1') %>
  <% end %>

  <% c.with_group(name: 'Actions', mode: :action) do |g| %>
    <% g.with_item(title: 'New movie', meta: 'Create a record', icon: 'plus', href: new_movie_path) %>
  <% end %>
<% end %>
```

**Group modes:**
- `:searchable` (default) - Items only show when the query matches `title + meta`
- `:navigation` - The whole list while the query is empty, then filtered like `:searchable`. What a directory of pages wants: browsable the moment the palette opens **and** narrowed as the user types
- `:recent` - Only shown when query is empty (recent activity)
- `:action` - Always shown (used as a fallback when no matches)

Picking between the last three is about what should happen to the group *as the user types*: `:navigation` narrows, `:recent` steps aside, `:action` survives every query. Reaching for `:action` to get a list on screen at open is what left palettes that never filtered (#1016).

**Options:**
- `placeholder` - Search input placeholder
- `trigger_label` - Text of the default trigger (default "Search…"/"Buscar…" via i18n). Independent of `placeholder` — the trigger is usually shorter
- `density` - `:default` (44px rows) or `:compact` (32px rows)
- `no_results_text` / `no_results_subtitle` - Empty-state copy
- `navigation` - The app's `Bali::Navigation::Base` subclass: a group of its modules and one of its pages, ahead of the block's groups (see [Navigation](navigation.md))
- `shortcut_label` - Display label for the shortcut hint on the default trigger. `:auto` (default) renders `⌘K` and lets the Stimulus controller rewrite it to `Ctrl K` on a machine that is not a Mac — the server cannot know which keyboard is in front of the user, and a cached page would hand one machine's answer to every other one. A String is rendered literally and never rewritten; `nil` hides the hint. The binding itself accepts both chords on both platforms; only the label picks a side

**Triggers:**
- Default — a search-well button the component renders on its own (icon + `trigger_label` + `kbd` hint). Deliberately not a `.btn`: a bordered button under the focus-visible ring reads as a double border when Escape returns focus to it. Inside any size container narrower than 7rem (Topbar's search zone is one) it folds to a 32px square with the magnifier; the label stays the button's accessible name and its `title`. 7rem fits "Search…" whole below `sm`, where the `kbd` hint is hidden; from `sm` up the hint takes its own width, so in a container just above 7rem the label can still truncate
- `with_trigger` slot — REPLACES the default for shapes it cannot be (icon-only toolbar button, etc.). The slot content is the whole trigger: bring your own accessible name. A hand-rolled trigger that wants the same platform-aware hint puts `data-command-target="shortcut"` on its own `kbd` — the controller fills it in
- Global keyboard: ⌘K (Mac) / Ctrl+K (Windows/Linux), unless something closer to the focus already took the chord (`preventDefault()`). A `BlockEditor` takes it whenever its formatting toolbar is up: with text selected it opens the link dialog, and with table cells or an image selected it opens nothing
- Window events: `bali:command:open` / `bali:command:close` / `bali:command:toggle`

**Keyboard:** ↑/↓ to navigate, ⏎ to activate, Esc to close. As you type, the first row that
matches the query is the highlighted one, even with an `:action` row listed above it.

**Emits:** `bali:command:select` (bubbles, `detail: { row, value }`) when an item without an
`href` is activated.

#### Breadcrumb

Navigation path indicator.

```erb
<%= render Bali::Breadcrumb::Component.new do |bc| %>
  <% bc.with_item(name: "Home", href: "/") %>
  <% bc.with_item(name: "Products", href: "/products") %>
  <% bc.with_item(name: "Current Page") %>  <%# Last and no href = current %>
<% end %>
```

By default, the last crumb is the current page (`aria-current="page"`), and only when it has
no `href`. A crumb without `href` before it — a menu group, a level the viewer cannot open — is
plain text. `active: true` makes a crumb the current page even with an `href`; `active: false`
never does. Any other option of `with_item` (`id:`, `data:`, `aria:`, `class:`) lands on the
crumb's `<li>`. `url:` and `path:` are not options: they warn and are dropped, and the crumb
stays text. The link is `href:`.

A crumb wider than 40% of the screen (20rem from 800px up) ends in «…», so one long name — a
record's, in the middle of the trail — does not push the crumbs before it out of the box. The
current page is not capped. The whole name stays in the page and in the crumb's `title`; pass
`title:` to say something else there. A trail still wider than its box shows its end and scrolls sideways; the edge where
crumbs are cut fades out. The fade comes from `BreadcrumbController`, which `registerAll` registers; an app
that registers controllers one by one registers it as `breadcrumb` (the identifier the template
sets), or the trail is cut with no fade.

#### Tabs

One component, two widgets. Which one you get depends on whether the triggers navigate.

**Tabs with panels** — the click swaps a panel without leaving the page. Renders the ARIA
tabs pattern (`role="tablist"` / `role="tab"` / `role="tabpanel"`) driven by the `tabs`
Stimulus controller.

```erb
<%= render Bali::Tabs::Component.new(style: :box) do |tabs| %>
  <% tabs.with_tab(title: "Overview", active: true) do %>
    Overview content...
  <% end %>
  <% tabs.with_tab(title: "Details") do %>
    Details content...
  <% end %>
<% end %>

<%# src: loads a panel's content on demand, still without leaving the page %>
<%= render Bali::Tabs::Component.new do |tabs| %>
  <% tabs.with_tab(title: "Activity", src: activity_path(@project), active: true) %>
<% end %>
```

With no tab given `active:`, the first enabled one opens: a set with every panel hidden would
leave every tab at `tabindex="-1"`, out of the tab order.

The triggers and panels are `tab-0` / `tabpanel-0`, and so on. Two sets of panel tabs on one
page need `id_prefix:` on one of them (`id_prefix: "activity"` gives `activity-tab-0`), or the
second set's `aria-controls` names the first set's panels.

**Tabs that navigate** — every trigger has an `href:`, so the click leaves the page. There is
no panel to control, so this renders `<nav aria-label>` with plain links and
`aria-current="page"` on the active one, and no Stimulus controller (except with
`wrap: false`, below).

```erb
<%= render Bali::Tabs::Component.new(style: :border, label: "Project sections") do |tabs| %>
  <% tabs.with_tab(title: "Summary", icon: "layout-dashboard", href: project_path(@project)) %>
  <% tabs.with_tab(title: "Quality", icon: "shield-check", href: project_quality_path(@project)) %>
<% end %>
```

Without `active:`, an `href:` tab decides for itself (`PathHelper#current_link?`): it is the
current page when the URL has its path and the same value for every query parameter that the
set's links to that path name. Tabs told apart by `?scope=` mark only the one in the URL, and a
tab with no query is current until a sibling's parameter is in it; at the bare path, a set whose
every link carries `?scope=` marks none. A parameter no tab names, such as `page`, does not
count, nor does one named only by a link to another path. Pass `active:` to override that.

In navigation mode each link carries `data-turbo-action="advance"` by default. On a full-page
visit that is a no-op (advance is already Turbo's default); the value shows when the tabs
navigate inside a `turbo_frame`, where it promotes the visit to the URL so each scope stays
addressable and the back button works. Pass `turbo_action: false` on a tab to omit the
attribute, or another symbol (e.g. `:replace`) to pass it through. The tab's `**options` land
on the `<a>` itself — there is no panel div to receive them — with `class` composing with the
tab classes.

**The scopes pattern** — tabs as filtered views of one listing (Mine / Team, statuses), each
with a `count:` badge showing how many records wait behind it. `nil` renders no badge; `0`
renders — an empty scope is information. The count stays in the link's accessible name
("Mine 12"), which is what a screen reader user needs.

```erb
<%= render Bali::Tabs::Component.new(label: "Inbox scopes") do |tabs| %>
  <% tabs.with_tab(title: "Mine", count: @counts[:mine], href: inbox_path) %>
  <% tabs.with_tab(title: "Team", count: @counts[:team], href: inbox_path(scope: :team)) %>
  <% tabs.with_tab(title: "Done", count: @counts[:done], href: inbox_path(scope: :done)) %>
<% end %>
```

«Mine» links to the bare `inbox_path` because it is the scope the page opens on: a tab with no
query is the current one until the URL names a `scope`.

`count:` also takes a string (`"99+"`), and renders in panel mode too. When a page has two of
these navs (a hub page plus a sub-navigation), give each its own `label:` — it is the only
thing telling them apart in the rotor.

A count is sometimes an alarm, not just an amount: `count_color:` paints the badge with the
same semantic table every other `color:` takes (`:neutral :primary :secondary :accent :info
:success :warning :error :ghost`), so "3 blocking questions" does not look like "3 items".
`nil` keeps the neutral badge.

```erb
<% tabs.with_tab(title: "Discovery", count: 3, count_color: :warning, href: discovery_path) %>
```

**Disabled tabs.** A bar that always shows the same tabs disables the ones that do not apply
yet, with the reason. `disabled: true` renders no link and no panel (its block is never
rendered), and says so with `aria-disabled`; it is never active, whatever `active:` or the URL
say, and among panel tabs an `active: true` on it opens the first enabled tab. The tab stays reachable
from the keyboard (Tab among links, the arrows among panel tabs), because `disabled_reason:`
is a tooltip on hover and focus and the tab's accessible description. A disabled tab needs no
`href:`.

```erb
<%= render Bali::Tabs::Component.new(label: "Initiative") do |tabs| %>
  <% tabs.with_tab(title: "Summary", href: initiative_path(@initiative)) %>
  <% tabs.with_tab(title: "Approval", disabled: true,
                   disabled_reason: "Opens once the business case is complete") %>
<% end %>
```

**One row on a phone.** daisyUI's tabs wrap: the ones that do not fit drop to the next row,
and on a phone two long tabs stacked one per row read as a list of links. `wrap: false` keeps
them in one row that scrolls sideways, each tab at its natural width, and opens the row scrolled
to the active tab (the `tabs` controller comes along for that, in navigation mode too). It works
with panels as well.

```erb
<%= render Bali::Tabs::Component.new(label: "Administration", wrap: false) do |tabs| %>
  <% tabs.with_tab(title: "Who can organize", href: organizers_path) %>
  <% tabs.with_tab(title: "Cost of minutes and items", href: costs_path) %>
<% end %>
```

**Mixing the two raises `ArgumentError`.** A `role="tablist"` where half the children are
links leaving the page and half own a panel is not a widget ARIA describes, and it used to
render in silence. Split it into two components, or drop `href:` from all of them.

**Options:**
- `style` - `:default`, `:border` (default), `:box`, `:lift`
- `size` - `:xs`, `:sm`, `:md` (default), `:lg`, `:xl`
- `label` - Accessible name for the `<nav>` in navigation mode. Pass it whenever a page has more than one; defaults to `bali_view.tabs.navigation`. Ignored when the tabs have panels (default: nil)
- `wrap` - `false` keeps the tabs in one row that scrolls sideways, opened on the active tab, instead of wrapping onto more rows (default: `true`)
- `**options` - Additional HTML attributes for the wrapper

**Slots:** `with_tab(title:, icon:, active:, src:, reload:, href:, count:, turbo_action:, disabled:, disabled_reason:, **options)`.
In panel mode the tab's `**options` go to its `role="tabpanel"` div; in navigation mode they
go to the `<a>`. `turbo_action:` only applies in navigation mode (default `:advance`,
`false` omits it).

#### ViewSwitch

Segmented control (DaisyUI `join` of buttons) to switch between sibling views of the same content (list / table / board / schedule). Each view is a real link — keep the selected view in the PATH so GET filter forms don't lose it.

> Inside a `DataTable` do **not** use this component directly: `dt.with_view_switch { |switch| switch.with_view(value: :grid, ...) }` renders it and builds the hrefs for you, preserving the listing's query string. See the DataTable section.

```erb
<%= render Bali::ViewSwitch::Component.new(aria_label: "Views") do |switch| %>
  <% switch.with_view(name: "List", icon: "list", href: backlog_view_path("list")) %>
  <% switch.with_view(name: "Board", icon: "grid", href: backlog_view_path("board")) %>
<% end %>

<%# Icon-only for spots that compete for space (tabs row, toolbars) %>
<%= render Bali::ViewSwitch::Component.new(aria_label: "Views", icon_only: true) do |switch| %>
  <% switch.with_view(name: "List", icon: "list", href: backlog_view_path("list"),
                      data: { turbo_action: "replace" }) %>
  <% switch.with_view(name: "Board", icon: "grid", href: backlog_view_path("board"),
                      data: { turbo_action: "replace" }) %>
<% end %>

<%# Selector mode: slicing the data shown, not switching sibling views.
    No icons (a data-slice selector should not dress up as tabs), usually :xs. %>
<%= render Bali::ViewSwitch::Component.new(aria_label: "Months window", mode: :selector, size: :xs) do |switch| %>
  <% switch.with_view(name: "12 months", href: plan_path) %>
  <% switch.with_view(name: "24 months", href: plan_path(months: 24)) %>
<% end %>
```

**A value that is saved** — "Room / Remote" stored on a record, saved on the click — is not
a link: a GET must not change data. `with_option` renders each choice as a submit button of
*your* form, named after the switch's `param:` and carrying its `value:`; the saved one gets
`aria-pressed="true"`, the rest `"false"`. Same look, no JavaScript. `value: ""` is a value
too ("automatic", "none"). A switch holds either views or options, never both, and options
without `param:` raise.

```erb
<%= form_with url: participant_place_path(participant), method: :patch do %>
  <%= render Bali::ViewSwitch::Component.new(aria_label: "Where Ana will be", param: :place) do |switch| %>
    <% switch.with_option(name: "Automatic", value: "", active: participant.place.nil?) %>
    <% switch.with_option(name: "Room", value: "room", active: participant.place == "room") %>
    <% switch.with_option(name: "Remote", value: "remote", active: participant.place == "remote") %>
  <% end %>
<% end %>
```

**Options:**
- `aria_label` - Accessible label for the button group (required)
- `size` - Button size: `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: `:sm`)
- `icon_only` - `true` for square icon-only buttons at every size, or `:responsive` to collapse only the label below `sm` (what `DataTable` uses: above `sm` the switch shrinks instead of folding into the `⋯` menu; below, it sits in the `⋯`, icons only). Either way each view's `name:` becomes the native tooltip (`title`) and the accessible label, so the buttons never lose their accessible name (default: `false`)
- `mode` - `:navigation` for sibling views of the same content — the active view gets `aria-current="page"`. `:selector` for a control that slices the data shown (year, scenario, months window) — the active view gets `aria-current="true"` ("the current item of a set"). The links navigate either way; only the announced semantics change. Never `aria-pressed`: browsers discard it on links (default: `:navigation`)
- `param` - Name of the form field the `with_option` buttons submit, e.g. `"participant[place]"`. Required with `with_option` (default: `nil`)
- `**options` - Additional HTML attributes for the container `div`

**Each `with_view`:**
- `name` - Label of the view (visible text, or tooltip + `aria-label` when `icon_only`)
- `icon` - Icon name rendered before the label; omit it for text-only views, the norm in `mode: :selector` (default: `nil`)
- `href` - Path this view links to
- `active` - Explicit active state; when omitted it is autodetected as in `Tabs`: the request has `href`'s path and the same value for every query parameter the switch's views to that path name, so the default view links to the bare path (default: `nil`)
- `**options` - Additional HTML attributes for the link, e.g. `data: { turbo_action: "replace" }`

**Each `with_option`:**
- `name` - Label of the option (visible text, or tooltip + `aria-label` when `icon_only`)
- `value` - Submitted as the value of `param`
- `icon` - Icon name rendered before the label (default: `nil`)
- `active` - Whether this is the value saved now; there is no path to detect it from (default: `false`)
- `**options` - Additional HTML attributes for the `<button>`, e.g. `form: "place_form"`

#### Dropdown

Action menu that opens on click, on hover, or as a popover. One component: `ActionsDropdown`
is a preset of this one, not a second implementation.

```erb
<%= render Bali::Dropdown::Component.new(align: :end) do |dd| %>
  <% dd.with_trigger { "Options" } %>
  <% dd.with_item(name: "Edit", href: "/edit", icon: "pencil") %>
  <% dd.with_item(name: "Delete", href: "/things/1", method: :delete, icon: "trash-2") %>
<% end %>
```

**Options:**
- `align` - horizontal axis: `:start` (default), `:center`, `:end`
- `direction` - the side the menu opens towards: `:top`, `:bottom`, `:left`, `:right`.
  Left out, daisyUI's default (below the trigger) applies. It composes with `align:`.
- `width` - `:sm` (w-40), `:md` (w-52, default), `:lg` (w-64), `:xl` (w-80)
- `popover` - move the menu into a popper on `<body>` so no ancestor's `overflow` can clip
  it (default: `false`). What a dropdown inside a scrollable table needs. An item that opens a
  `modal:` / `drawer:` then needs that controller on `<body>`: `AppLayout` puts both there, and
  a layout of your own has to as well, or the item navigates to its href. Inside a `<dialog>`
  opened with `showModal()` (`Modal`, `Drawer`) the popper goes into that dialog instead,
  because everything outside it is inert, and there the dialog's own `overflow` still applies
  (see [Overlays and the top layer](overlays-and-the-top-layer.md)).
- `hoverable` - open on hover as well, through daisyUI's CSS (default: `false`)
- `close_on_click` - close on a click outside even when the focus is not inside the dropdown
  (default: `true`). With the focus inside, the click takes it out, and that closes the menu
  either way — the focus in the list of a `slim_select_group` in the panel included.
- `menu` - `<ul role="menu">` semantics (default: `true`). Pass `false` when the panel holds
  a form or checkboxes rather than menu items: `role="menu"` exposes children it does not
  allow and puts a screen reader into menu mode over a form. A `slim_select_group` or a
  `date_group` works in that panel: their list and calendar hang off `<body>`, and a click
  or the focus there still counts as inside the dropdown. Tab walks the panel as if it sat
  right after its trigger in both modes: from the open trigger into the panel, through its
  fields, and on after the trigger once past the last one, which closes it.

**Items.** `with_item` builds the right element from what the item does, and `icon:`
means the same in all of them:

| The item… | Write | Renders |
|---|---|---|
| navigates | `href:` | `<a>` (`Bali::Link`) |
| mutates state | `href:` + `method: :post/:patch/:put` | a real `button_to` styled as an item — the transition survives without JavaScript (#641). `confirm:` asks first, as on a delete item, but there is no default question |
| deletes | `href:` + `method: :delete` | `button_to` via `DeleteLink`, with the confirm dialog |
| opens a remote modal/drawer | `href:` + `modal: true` (or `{ id: }`) / `drawer:` | `<a>` that fetches the href into the overlay |
| opens an overlay already on the page | `modal: { id:, local: true }` / `drawer:` — no `href:` | a real `<button>` that opens the named overlay as it is; nothing is fetched |
| runs JavaScript | `tag: :button` + `data: { action: }` | a real `<button>`. `confirm:` raises here and on a navigating item: only an item that sends a request can ask first |
| heads a section | `tag: :title` | a heading, not a menuitem |
| sets the next items apart | `tag: :divider` | `<li role="separator">`, not a menuitem; dropped with no item on one side of it |

```erb
<% dd.with_item(tag: :title, name: "Export") %>            <%# section heading %>
<% dd.with_item(name: "CSV", href: "/x.csv", icon: "download") %>
<% dd.with_item(name: "Approve", href: "/x/approval", method: :post, icon: "check",
                confirm: "Approve it?") %>                <%# asks first %>
<% dd.with_item(name: "Delete", href: "/x", method: :delete) %>   <%# DeleteLink + confirm %>
<% dd.with_item(name: "Edit health", icon: "heart-pulse",
                modal: { id: "health-modal", local: true }) %>    <%# no fetch %>
<% dd.with_item(tag: :button, name: "Duplicate", icon: "copy",
                data: { action: "thing#duplicate" }) %>    <%# a real <button> %>
<% dd.with_item(tag: :divider) %>                         <%# a rule %>
<% dd.with_item(name: "Retire", href: "/x/retirement", icon: "archive",
                authorized: can_retire) %>
```

Activating an item closes the menu and hands the focus back to the trigger, unless the item took
it elsewhere. It closes also when the item does not leave the page (a download with
`data: { turbo: false }`, a Turbo Stream, a Stimulus action), and also with
`close_on_click: false`, which is about clicks outside. A `menuitemcheckbox` and an
`aria-disabled` item leave it open, and so does any item of a `hoverable:` dropdown, which
closes when the pointer and the focus leave it. An item of a dropdown nested in the panel closes
both.

The local mode requires the `id:` — an open event that names no overlay is a broadcast,
and a broadcast opens every shared overlay on the page (#854). Render the modal it names
on the same page with a matching `id:` and `shared: false` (a drawer with `drawer_id:` and
`shared: false`), so it only ever answers by name. See
[Overlays and the top layer](overlays-and-the-top-layer.md) for the full contract.

A divider is drawn only between two items that are drawn: at either end of the menu, or next to
another divider, it is dropped. So it goes in unconditionally before an item that `authorized:`
may leave out, and it leaves with that item. It takes `authorized:` too, like any item, and it
does not count towards rendering the menu.

**Keyboard.** Tab reaches the trigger without opening it. A click, Enter, Space or `↓` open
it; in a menu of items (`menu: true`) the keys also move the focus to the first one, `↑` opens it
on the last, and the arrows walk them. Escape closes it and puts the focus back on the trigger;
inside a `Modal` or `Drawer` that Escape closes only the menu, and the next one the panel. A
click outside or the focus leaving closes it too. All of that is the same in both modes. Tab
is the one difference: in the CSS mode the panel follows the trigger in the document and Tab
walks its items, while in popover mode it hangs at the end of `<body>` (or of the open
`<dialog>`), so a Tab from inside it closes it and carries on from the trigger, without leaving
a `Modal` or `Drawer` it is in. `hoverable:` is
the exception: daisyUI's CSS still opens it on hover and on focus. `aria-expanded` follows what
is on screen rather than the path that got there.

**Position.** daisyUI places the menu against the trigger and nothing else, so an `align: :end`
trigger that wrapped to the left of a phone opened its menu off screen (#1231). A menu the
controller opens above or below its trigger is shifted sideways to stay at least 5px inside the
viewport — tippy's padding in popover mode. A menu that opens sideways (`direction: :left` or
`:right`), and a `hoverable:` one opened by the pointer, stay where daisyUI puts them.

#### ActionsDropdown

`Bali::Dropdown` with its trigger already chosen: the ⋯ button of a table row. Takes every
Dropdown keyword plus `icon:` for the trigger (default `"ellipsis-h"`).

```erb
<%= render Bali::ActionsDropdown::Component.new(align: :end, popover: true) do |c| %>
  <% c.with_item(name: "Edit", icon: "pencil", href: edit_movie_path(movie)) %>
  <% c.with_item(name: "Delete", icon: "trash-2", href: movie_path(movie), method: :delete) %>
<% end %>
```

#### Stepper

Step indicator for multi-stage flows. Steps accept an optional `sublabel:`
(event date, actor, status note) rendered as a smaller muted line under the
title, or a free content block for arbitrary markup.

```erb
<%= render Bali::Stepper::Component.new(current: 2) do |s| %>
  <% s.with_step(title: "Proposed", sublabel: "07/01 · Luis Pérez") %>
  <% s.with_step(title: "Approved", sublabel: "07/03 · Ana Gutiérrez") %>
  <% s.with_step(title: "Published") do %>
    <span class="text-xs opacity-70">release #12</span>
  <% end %>
  <% s.with_step(title: "Active") %>
<% end %>
```

**What a screen reader hears.** The circle says a step's state in colour, a ✓ or a number, so
each step also says it in words: the active step is `aria-current="step"`, and the others carry a
visually hidden «Completed» or «Pending» after the title (`bali_view.stepper.states.done` and
`.pending`). When the step has `href:` both go on the link, where tabbing lands, and
`current_page: true` makes it `aria-current="page"` instead.

**In a narrow strip.** A label wider than its share of the strip widens its own column and the
others give it room, so it is never cut at the strip's edge. Each step keeps `--step-gutter`
(`.25rem`) either side so labels do not touch; change it through that variable, not with
`px-*`, which the line does not follow. `class: "min-w-16"` on a step brings back daisyUI's
4rem floor.

**Steps that link.** A step with `href:` is a link over the whole step, circle included,
and the list is wrapped in a `<nav>` named by `label:`. `current_page:` marks the step whose
page is open with `aria-current="page"`; it is independent of `current:`, which says how far
the flow got (a meeting on its third stage can show its first). There is no detection from the
URL: the caller says which step is open. Steps with and without `href:` can share a stepper.

```erb
<%= render Bali::Stepper::Component.new(current: 2, label: "Meeting stages") do |s| %>
  <% Meetings::Stages::NAMES.each do |name| %>
    <% s.with_step(title: t(".stages.#{name}"), href: meeting_path(@meeting, tab: name),
                   current_page: name == @tab,
                   link_options: { data: { turbo_frame: "meeting_tab", turbo_action: "advance" } }) %>
  <% end %>
<% end %>
```

**Options:**
- `current` - Zero-based index of the active step
- `orientation` - `:horizontal` (default) or `:vertical`
- `color` - DaisyUI step color for completed/active steps
- `label` - Accessible name of the `<nav>` once any step has `href:` (default: `bali_view.stepper.navigation`, "Steps")

**Step options:**
- `title` - The step's name (required)
- `sublabel` - Smaller muted second line under the title (date, actor, note)
- Content block - Free markup under the title. A block that renders blank draws
  no wrapper, so deciding *inside* the block — "the detail, if there is one" —
  leaves the step exactly as one declared with no block at all. Blank is read off
  the rendered string, so markup that shows no text (a Stimulus mount, a hidden
  field) does keep the wrapper.
- `href` - Makes the whole step a link. Controls inside its block stay clickable
- `current_page` - `aria-current="page"` on that step's link (default: `false`)
- `link_options` - HTML attributes for the `<a>`, e.g. `data: { turbo_frame: }`
- HTML attributes for the `li` pass through

#### WorkflowSteps

Steps of a flow with a verdict per step. Stepper is a wizard by index — one
`current:` and every step's look derives from its position; WorkflowSteps gives
every step its own semantic state, which is the shape of an approval chain, a
signature round or an onboarding checklist. Timeline is chronological; this is
positional.

```erb
<%= render Bali::WorkflowSteps::Component.new do |c| %>
  <% c.with_step(title: "Submitted", state: :success,
                 assignee: "Luis Pérez", date: "Jul 1, 2026") %>
  <% c.with_step(title: "Legal review", state: :error,
                 assignee: "Ana Gutiérrez", date: "Jul 4, 2026") do %>
    Rejected: missing appendix B.
  <% end %>
  <% c.with_step(title: "Finance sign-off", state: :skipped) %>
  <% c.with_step(title: "Director signature", state: :pending) %>
<% end %>
```

**Options:**
- `orientation` - `:vertical` (default), `:horizontal`, `:rail`, `:progress`
  or `:segments`. It was `variant:` in the v3.1 betas; the old keyword raises
  with a message naming the replacement.
- `progress` - The N/M bar, which has nothing to do with `orientation:
  :progress`. On by default in `:horizontal`, off by default in `:rail` and
  `:progress` (their connectors already say how far the flow got); `false`
  drops it and `true` turns it on. Asking for one on `:vertical` raises — that
  shape has no header for it — and so does asking on `:segments`, which are
  that count already. The bar is named by `bali_view.workflow_steps.progress_label`
  ("Resolved steps").
- HTML attributes for the root element pass through, `style:` included: this
  component has no `style:` keyword, so `style: "max-width:40rem"` lands on the
  root as a live inline style.

**Step options:**
- `title` - The step's name (required)
- `state` - `:success`, `:error`, `:warning`, `:current` (ring emphasis),
  `:pending`, or `:skipped` (required)
- `assignee` - Who the step belongs to, rendered with a user icon
- `date` - Preformatted date/time text; the component does not format
- `number` - Circle content, overriding the automatic numbering
- `state_label` - Accessible name for **this** step's state, overriding the
  translation without touching the six global strings
- Content block - Free markup rendered under the meta lines (a rejection
  comment, a `Bali::Tag`, links). A block that renders blank draws no comment
  container, so deciding *inside* the block — "the comment, if there is one" —
  leaves the step exactly as one declared with no block at all. That is also
  how you write a short note: `c.with_step(title: "Evaluation", state:
  :skipped) { "Not taken" }` costs nothing when the note is absent. It renders
  as `.workflow-step-comment`, so it reads like a comment — a note that must
  not is a different request.

The connector under each circle takes the state of the **next** step, so the
line arrives coloured at the step that owns that verdict — the component
computes this; callers only declare states. Auto-numbering counts the real
route only: a `:skipped` step renders muted with a dash instead of a number and
consumes no position (an explicit `number:` always wins).

No marker says the state in anything but colour — a number is a position, not a
verdict — so every step also renders an `sr-only` span with the state's name
next to its marker. The six strings live under
`bali_view.workflow_steps.states.*` (en/es) and a host overrides them like any
other Bali key when its domain has better words: "Signed", "Returned",
"Waiting on legal".

Those six are **app-wide**, which is the wrong reach when one screen's
`:skipped` is "Not taken" and the approval panel's is still "Skipped".
`state_label:` renames the state on one step only:

```erb
<% c.with_step(title: "Evaluation", state: :skipped, state_label: "Not taken") %>
```

It changes nothing visible — the circle keeps its colour and its dash — and
nothing global. `nil` (the default) falls back to the translation; anything
else is taken literally, `""` included, so a step whose title already says the
verdict can ask for silence. Same rule as `Bali::BooleanIcon`'s `label:`.

##### Choosing a shape: `:horizontal`, `:rail`, `:progress` or `:segments`

Four of the five shapes lay the flow out left to right, so the names do not
tell them apart — **`:rail`, `:progress` and `:segments` are horizontal too**.
What separates them is the question the reader arrives with, and where:

| The reader is asking | Shape |
|---|---|
| "what is in this chain, and what does each step carry?" | `:horizontal` |
| "what happened at each step?" | `:rail` |
| "how far did this get?" | `:progress` |
| "where is each of these?", down a table column | `:segments` |

| | `:horizontal` | `:rail` | `:progress` |
|---|---|---|---|
| The picture | a grid of bordered cards, one state dot each | one row of numbered circles joined by a 6px rail coloured per state | the same row, joined by a 2px line in two colours |
| Out of room | **wraps** onto a second row (`auto-fit` from 11rem) | **never wraps**: equal columns down to a `6rem` floor, then the row scrolls inside the component | same as `:rail` |
| Marker | a dot, no number | a circle filled with the state's colour, numbered | filled with a glyph for the three settled states, outlined with its number for the two still to come, dashed for `:skipped` |
| Connectors | none — the bar says how far it got | one per gap, coloured by the *next* step's state | one per gap, monochrome (see below) |
| Label | inside the card | centred under the circle, `font-semibold` | centred under the circle, 12px, bold on the current step only |
| N/M bar | on by default | off by default | off by default |
| Room for `assignee` / `date` / a comment | yes, inside each card, which just grows | yes, under the label, and the tallest step sets the row's height | same as `:rail` |

**The connector rule is where the two rows really part.** In `:rail` every
connector takes the state of the step it leads to and paints it — `bg-error`
into a rejection, `bg-base-300` into a pending step — so the line reads every
verdict a second time. In `:progress` the line answers one question in two
colours: the connector leaving step *i* is `primary` when step *i+1* was
**reached** and grey when it was not. Reached is every state but `:pending`,
`:skipped` included — a step the route went around was still passed — so **the
coloured run ends at the first `:pending` step**, and nowhere else.

That is the whole rule, and three chains show that "ends at the first
`:pending` step" is not the same sentence as "ends at the current step":

| Chain | The line | Why |
|---|---|---|
| `[:success, :pending, :success, :current, :pending]` | grey, **primary**, primary, grey | a `:pending` step *before* a reached one leaves a coloured connector running out of a grey circle |
| `[:skipped, :skipped, :skipped]` | primary, primary | a route that went around every step reached them all, so the line runs full length under three hollow circles |
| `[:success, :current, :error, :pending]` | primary, **primary**, grey | a reached step after the current one carries the colour past it |

All three are the rule working, not failing: the shape reads a chain as a climb
and the data model has no second axis to read instead. The first is the one that
turns up in real screens — parallel approvals, a branch that jumps ahead — and
when a chain can do that, ask for `:rail`, where every connector states its own
step.

Rule of thumb: three or four steps that have to fit a summary card →
`:horizontal`. A table cell → `:segments`, and no other shape: measured with
four steps in a 180px cell, `:vertical` is 200px tall, `:horizontal` stacks its
four 11rem cards 236px tall, and `:rail` and `:progress` need 384px and scroll
inside the cell. Nine steps across the top of a page → one of the two rows,
`:rail` when each verdict is the news and `:progress` when the reader only
needs to know where the thing got to. The same nine as cards are three rows,
and a funnel in three rows is no longer a funnel.

`:vertical` is none of those four: it is the record — the shape with room for
the assignee, the date and the rejection comment of every step, one under the
other.

##### The horizontal quick flow

`orientation: :horizontal` renders the same steps as a row of cards with an N/M
bar on top — the shape for a summary card, where the whole chain has to fit in
a glance. Each card is at least 11rem wide, so a table cell wants `:segments`.

```erb
<%= render Bali::WorkflowSteps::Component.new(orientation: :horizontal) do |c| %>
  <% c.with_step(title: "Submitted", state: :success, date: "Jul 1") %>
  <% c.with_step(title: "Legal review", state: :current, assignee: "Carmen Ríos") %>
  <% c.with_step(title: "Director signature", state: :pending) %>
<% end %>
```

Same `with_step` API. What changes:

- **The marker is a dot**, so `number:` and the auto-numbering do not apply.
  `:skipped` draws a hollow dot rather than the dash — with no number to read,
  two greys at that size were the same dot.
- **No connectors.** The bar already says how far the flow got.
- **N counts the steps with a verdict** — `:success`, `:error`, `:warning` and
  `:skipped`. A skipped step is settled and it is still one of the dots on
  screen, so counting it keeps N/M matching what the reader can count.
  `:pending` and `:current` are the two that have not happened yet.
- **The bar takes the flow's verdict**: `progress-error` if any step was
  rejected, `progress-warning` if any came back with observations, neutral
  otherwise.
- The dot is decorative; the state name is announced by the same `sr-only`
  span the vertical shape uses (see above).

The cards wrap on their own (`auto-fit` from 11rem), so a long chain becomes
rows instead of shrinking each card past reading width. When that is the wrong
answer — a nine-step funnel in three rows is no longer a funnel — the rail is
the shape that does not wrap.

##### The rail

`orientation: :rail` puts every step on one line: numbered circle, coloured
connector to the next one, label centred underneath. The shape for a long flow
at the top of a page, where the reader needs the order and how far it got
before any detail.

```erb
<%= render Bali::WorkflowSteps::Component.new(orientation: :rail) do |c| %>
  <% c.with_step(title: "Capture", state: :success) %>
  <% c.with_step(title: "Triage", state: :success) %>
  <% c.with_step(title: "Evaluation", state: :skipped, state_label: "Not taken") %>
  <% c.with_step(title: "Business case", state: :current) %>
  <% c.with_step(title: "Project", state: :pending) %>
<% end %>
```

It is the vertical shape's marker laid sideways, so everything that shape does
still holds:

- **Numbered circles**, with the same auto-numbering — a `:skipped` step draws
  a dash and consumes no position, and `number:` still wins.
- **Connectors that take the state of the next step**, so the line arrives
  coloured at the step that owns the verdict. They are what replaces the bar:
  **`progress` is off by default here**, unlike the horizontal shape. Pass
  `progress: true` if you want both.
- **The same `sr-only` state name** next to each circle, `state_label:`
  included.

What is specific to the rail:

- **It does not wrap.** Columns are equal (`flex-1`) down to a `6rem`
  readability floor; below that the row scrolls **inside the component**. The
  page never gains a horizontal scrollbar of its own — measured at 400px with
  nine steps, `document.documentElement.scrollWidth == clientWidth`.
- **Nothing is hidden.** `assignee:`, `date:` and the block still render,
  centred under the label. They stack, so they set the row height: a rail that
  has to stay one line tall is one whose caller leaves them out. The component
  does not `display: none` content a caller passed — a screen reader would lose
  it too.
- **The row is a keyboard scroll region.** Because it can overflow and holds
  nothing focusable, the `<ol>` carries `tabindex="0"` and an `aria-label`, so
  a keyboard user can land on it and arrow the hidden steps into view. The name
  comes from `bali_view.workflow_steps.rail_label` ("Workflow steps" / "Pasos
  del flujo"), overridable like any Bali string. It keeps its `list` role — an
  explicit `role="region"` would replace it and stop telling the reader how
  many steps there are.
- **It does not use daisyUI's `.steps`.** That grid draws the same picture, but
  its status comes from position, which is the one thing this component exists
  not to do: `.step` cannot say "step 2 was rejected while step 4 is pending".

##### The progress line

`orientation: :progress` is the rail's quiet sibling: the same row, the same
32px circles, but a **2px monochrome** line, 12px labels, and the verdict left
to the marker. The shape for a page that has to answer "where is this?" before
anything else.

```erb
<%= render Bali::WorkflowSteps::Component.new(orientation: :progress) do |c| %>
  <% c.with_step(title: "Capture", state: :success) %>
  <% c.with_step(title: "Triage", state: :success) %>
  <% c.with_step(title: "Evaluation", state: :skipped, state_label: "Not taken") %>
  <% c.with_step(title: "Business case", state: :current) %>
  <% c.with_step(title: "Project", state: :pending) %>
<% end %>
```

**The line.** `primary` as far as the flow reached, grey after it. The
connector leaving step *i* asks one thing about step *i+1*: was it reached?
Everything but `:pending` counts, `:skipped` included, so a route that went
around a step keeps its line whole and the coloured run ends at the first
`:pending` step. Nothing else touches the line — a rejection does not paint it
red. See "Choosing a shape" above for the three chains where that lands
somewhere a reader would not guess.

**The marker.** It carries the whole verdict, since the line no longer helps:

| State | Marker |
|---|---|
| `:success` | filled `primary`, a check instead of the number |
| `:error` | filled `error`, an ✗ instead of the number |
| `:warning` | filled `warning`, a ⚠ instead of the number |
| `:current` | `primary/10` fill, 2px `primary` border, its number, `primary` bold label |
| `:skipped` | dashed `base-content/55` border, a dash, no fill |
| `:pending` | thin `base-content/55` border, its number, no fill |

A settled verdict gives up its number because the position stops being the news
once the flow is past it. **The numbering underneath does not change** —
`:success` still consumes a position, `:skipped` still does not, and `number:`
still beats the automatic one — but in this shape the glyph beats the number,
automatic or explicit: a `:success`, `:error` or `:warning` step draws its glyph
and nothing else, and a `number:` passed to one of them is not rendered. Use
`:rail` when every step has to show its position.

Everything the rail resolved carries over unchanged: the row is a tab stop with
an `aria-label` (`bali_view.workflow_steps.rail_label`, shared by both rows), it
never wraps, it scrolls inside the component rather than giving the page a
scrollbar, `assignee:` / `date:` / the block still render under the label, and
the `sr-only` state name is the same one — the glyphs are `aria-hidden`, so a
reader still hears "Rejected", not "x".

**The N/M bar is off by default here too**, and it is unrelated to the
orientation that shares its name: `new(orientation: :progress, progress: true)`
is a progress line with an N/M bar over it.

**The half of the flow nobody has reached yet is held to a measured floor.**
`base-300`, which the rail uses for the same job, is 1.16:1 against `base-100`
— a 2px line and a 1px outline nobody can see, in the shape whose whole answer
is that line. So the greys here are `base-content`, measured on all five
themes with `afal` as the floor of both: `/70` for the glyph and the 12px label
(5.54:1 over `base-100`, AA's 4.5:1 for text) and `/55` for the outline and the
line, for the 3:1 a shape carrying meaning needs. The outline is painted over
the disc each marker paints and measured against that disc and against the
surface around it: in a `base-200` card that does not hand its surface over
(below) it is 3.17:1, where `/50` painted 2.77:1. The line, over that card,
is 3.38:1.

**The shape assumes it sits on `base-100`.** The connector runs centre-to-centre
*under* each marker, so an opaque disc is what keeps it out of the circle, and
that disc has to be painted a colour. Dropped in a `bg-base-200` card the disc
is a halo of 1.06:1 in light and 1.05:1 in `afal-dark` — a faint ring around
every marker in both. Hand the shape the surface it is actually on and the halo
measures 1.00:1:

```erb
<div class="card bg-base-200 [--bali-workflow-steps-surface:var(--color-base-200)]">
  <%= render Bali::WorkflowSteps::Component.new(orientation: :progress) do |c| %>
    …
  <% end %>
</div>
```

`--bali-workflow-steps-surface` inherits, so one declaration on the card covers
every flow inside it. The other four shapes need nothing: their markers are
opaque fills or have no line running under them.

**Its root class is `.workflow-steps-progress-rail`**, not the
`.workflow-steps-progress` the other shapes' naming would predict:
`.workflow-steps-progress` is already the N/M header, which this shape renders
inside that same root.

`:rail`, `:progress` and `:segments` are further values of `orientation:`
rather than a second keyword: every keyword this component does not declare
reaches the root as a plain HTML attribute, so declaring `style:` or `shape:`
would turn working host markup into an `ArgumentError`. The cost is the word —
none of the three is an orientation of its own, which is what the table above
is for.

##### Segments: the table cell

`orientation: :segments` draws one short bar per step and paints no title, with
the current step's title beside the bar. It is the shape for a table column —
the "where is each request" column of an inbox.

```erb
<%= render Bali::WorkflowSteps::Component.new(orientation: :segments) do |c| %>
  <% c.with_step(title: "Request", state: :success) %>
  <% c.with_step(title: "Validate · Corporate direction", state: :current) %>
  <% c.with_step(title: "Authorize · Board chair", state: :pending) %>
<% end %>
```

**Every state is a shape**, not only a colour: a solid green bar and a solid
red one are the same bar to a reader who cannot tell red from green (WCAG
1.4.1).

| State | Segment |
|---|---|
| `:success` | solid |
| `:error` | hatched |
| `:warning` | half-filled |
| `:skipped` | a thin line — the route went around it |
| `:current` | solid with an outline, and its title beside the bar |
| `:pending` | hollow |

**The three state colours are 60% the state's own colour and 40%
`base-content`.** Plain, `success`, `warning` and `error` measure 1.96, 1.76
and 2.86:1 on light's `base-100`, below the 3:1 a shape carrying meaning needs
(1.4.11). Mixed, every segment clears 3:1 in the five themes, on `base-100` and
on a zebra row's `base-200`; the lowest is `:current` in `afal` on `base-200`,
3.34:1. Under forced colours (Windows High Contrast) the six shapes are drawn
in `CanvasText`: left to the browser, four of them became the same hollow pill
and `:skipped` disappeared.

**`title:` is still required.** It is not painted, but it names the segment:
the `<ol>` stays a list and each item carries "Title: State" as `sr-only` text,
so a screen reader hears "list, 3 items, Request: Completed, …". The same words
are the segment's `title` tooltip for a pointer. `state_label:` renames the
state as in every other shape, and `state_label: ""` leaves the title alone.

**The title beside the bar is the first `:current` step's**, and there is no
option to set it. That title is `aria-hidden`, because the list has just read
the same step out with its state. A flow that waits on nobody — rejected, or
finished — shows the bar alone; when the screen has to say where it ended, the
text is the host's, beside the component in a row that wraps the way the
component wraps its own title:

```erb
<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
  <%= render Bali::WorkflowSteps::Component.new(orientation: :segments) do |c| %>
    <% c.with_step(title: "Request", state: :success) %>
    <% c.with_step(title: "Register · Committee office", state: :success) %>
    <% c.with_step(title: "Validate · Corporate direction", state: :success) %>
  <% end %>
  <span class="text-sm">Concluded</span>
</div>
```

The text sits 8px after the bar when both fit and drops under it when they do
not. Without `flex-wrap` the row cannot be narrower than the bar and the word
together — 186px for four segments and "Concluded", so a 180px cell grows.

**It never scrolls and is never a tab stop.** A segment is 24px and gives way
to an 8px floor when the cell is narrower than the bar: nine steps in a 160px
column measure 14px each. The title wraps under the bar when the two do not fit
on one line.

**What it does not draw**: `assignee:`, `date:`, `number:` and the step's block
(the block is never evaluated). Nor the N/M bar — `progress: true` raises.

##### The decision form is the host's

Approving or rejecting a step is not part of this component and is not planned
to be: it owns the route, the params and the policy. The shape worth copying,
which is the same in every approval screen, is in the `decision_pattern`
Lookbook preview:

```erb
<%= form_with url: decision_path(request), method: :post, builder: Bali::FormBuilder do |f| %>
  <%= f.text_area_group :notes, label: "Notes", rows: 3, required: true %>
  <%= f.submit_field "Approve", variant: :success,
        name: "decision", value: "approve", formnovalidate: true %>
  <%= f.submit_field "Reject", variant: :error, style: :outline,
        name: "decision", value: "reject",
        data: { turbo_confirm: "Reject this request?" } %>
<% end %>
```

One form, two submits told apart by `name:`/`value:` — the controller reads
`params[:decision]` and the notes are typed once whichever way it goes.
`required: true` plus `formnovalidate` on Approve is what makes the browser
demand a reason to reject and ask nothing to approve, with no JavaScript and no
second field. `turbo_confirm` goes on the destructive half only.

#### Pagination

Pagination controls (DaisyUI `join` buttons) built from a Pagy object; renders nothing when there is no other page to go to. A page past the end — `?page=5` of a one-page list — still gets the way back.

```erb
<%= render Bali::Pagination::Component.new(pagy: @pagy, size: :sm, variant: :outline) %>
```

**Options:**
- `pagy` - The Pagy pagination object (required)
- `size` - Button size: `:xs`, `:sm`, `:md`, `:lg` (default: `:md`)
- `variant` - Button variant: `:default`, `:outline`, `:ghost` (default: `:default`)
- `url` - Base URL for the page links (default: `nil`). Only needed when the Pagy was **not** built by the `pagy()` helper — a bare `Pagy::Offset.new` carries no request and cannot build a URL. When given it wins over the Pagy's own URLs, so it has to carry any query string that must survive paging.
- `fragment` - Anchor appended to every link, e.g. `'#results'`, so a paginator halfway down the page does not send the reader back to the top
- `data` - Data attributes for every link, e.g. `{ turbo_frame: 'movies' }` to page inside a Turbo Frame

```erb
<%# Paging a section without leaving it %>
<%= render Bali::Pagination::Component.new(
      pagy: @pagy, fragment: '#results', data: { turbo_frame: 'movies' }) %>
```

From the controller, `pagy(scope, fragment: '#results')` and `pagy(scope, path: '/movies')` do the same two jobs, and are the better place for them when the whole page paginates.

Everything the component knows about Pagy goes through `Bali::Pagination::PagyAdapter`, the only file in the gem that calls anything Pagy does not promise (`series` is protected; the request lives in an ivar with no reader). Patch the adapter, not the component, if a Pagy upgrade ever calls for it.

#### PaginationFooter

Footer row combining a "Showing X-Y of Z items" summary with `Pagination` controls. This is *the* summary-plus-controls band in the library — `Bali::DataTable` renders it instead of an inline copy, and anything else that needs a listing footer should too. Renders nothing without a Pagy object, and nothing when there is neither a summary nor controls left to draw — including `count == 0`, where "Showing 0-0 of 0 movies" said nothing worth saying. A page past the end has no summary either, only the way back.

```erb
<%= render Bali::PaginationFooter::Component.new(pagy: @pagy, item_name: 'movies') %>
```

**Options:**
- `pagy` - Pagy object for pagination (required)
- `item_name` - Name for items in the summary text (default: `nil`, falls back to "items")
- `show_summary` - Whether to show the summary text (default: `true`)
- `show_pagination` - Whether to show pagination controls (default: `true`)
- `size`, `variant`, `url`, `fragment`, `data` - forwarded to `Pagination` (see above). Note that `data` lands on each page **link**, not on the wrapper — `turbo_frame:` is only useful where the navigation happens. Put wrapper attributes in `data-*` keys of your own if you need them there.
- `divider` - sit under a rule at the foot of a listing instead of standing on its own (default: `false`). The vertical space moves above the line and a `border-t` draws it, because a footer that closes a listing should not pad below itself. This is what `DataTable` passes.
- any other option becomes an HTML attribute on the wrapper `div`

The spacing is deliberately **not** something you pass through `class:`. The standalone band carries `py-4`, and adding `pt-4` on top of it leaves both on one element: Tailwind resolves that pair by stylesheet order rather than by the order you wrote them, and nothing you can add cancels the bottom half of a `py-*`. `divider:` swaps the whole spacing set instead of layering a second one on it.

Slots: `with_controls` replaces the `Pagination` component with your own nav.

```erb
<%= render Bali::PaginationFooter::Component.new(pagy: @pagy) do |footer| %>
  <% footer.with_controls { pagy_nav(@pagy) } %>
<% end %>
```

The sentence and the fallback item name come from `bali_view.pagination.summary` and `bali_view.pagination.default_item_name`, in en and es. That one pair is what `DataTable` uses too.

---

### Data Display Components

#### Table

Data table with optional sorting and pagination.

```erb
<%= render Bali::Table::Component.new(zebra: true) do |table| %>
  <% table.with_header(name: "Name", sort: :name) %>
  <% table.with_header(name: "Email") %>
  <% table.with_header(name: "Status") %>

  <% @users.each do |user| %>
    <%# The row's cells are raw <td> tags — there is no with_cell slot. %>
    <% table.with_row do %>
      <td><%= user.name %></td>
      <td><%= user.email %></td>
      <td><%= render Bali::Tag::Component.new(text: user.status, color: status_color(user)) %></td>
    <% end %>
  <% end %>
<% end %>
```

**A header does not wrap** — daisyUI sets `white-space: nowrap` on a `.table`'s thead and the
header cells inherit it. A header that should break over two lines in a narrow container
takes `class: "whitespace-normal"`, with no `!`: a value set on the cell beats an inherited one.

```erb
<% table.with_header(name: "With the ones below", class: "whitespace-normal") %>
```

**Stacked on a phone (`stack_below: :sm`)** — below the `sm` breakpoint (640px) every
row becomes a block and each cell carries its column's header above it, so a table of five or
six columns fits a phone instead of scrolling sideways. Above it the table is unchanged, and
without the option the markup is exactly what it was.

```erb
<%= render Bali::Table::Component.new(form: @filter_form, selectable: true, stack_below: :sm) do |table| %>
  <% table.with_header(name: "Name", sort: :name) %>
  <% table.with_header(name: "Email") %>
  <% table.with_header(name: tag.span("Actions", class: "sr-only")) %>
  <%# rows as usual %>
<% end %>
```

- The label is the header's text as it shows: an `sr-only` name (the actions column above) and
  a `HelpTip`'s guidance label nothing. CSS prints it from the cell's position, so a row a Turbo
  Stream appends is labelled too. The first twenty cells of a row are labelled — nineteen
  columns with `selectable:`, whose checkbox is the first — and a cell past them stacks
  without one.
- The header row keeps the cells that hold a control — the sort links, the select-all, a
  `HelpTip` — as a wrapping line above the records. The others are hidden from sight, not from
  screen readers.
- A row with a cell that spans columns gets no labels: from that cell on, the position is no
  longer the column. The group band and the empty state are such rows and stay one block; so
  does a totals row in `with_footer` written with `colspan`.
- What hides a cell keeps it hidden: the column selector, a `hidden` or `max-sm:hidden` on the
  cell, a folded group. An empty `<td></td>` is not drawn.
- A cell's own classes still apply when stacked, and beat the stacking. Alignment: write
  `sm:text-right` for a column that should only align as a table. Display: `hidden
  sm:table-cell` is right, but a cell that is `flex` puts the label beside its content rather
  than above it — wrap the content in a `<div class="flex …">` instead.
- The breakpoint is the viewport's, not the table's box: in a narrow side column at laptop
  width the table does not stack.

**Identity (`id:`)** — a `Bali::Table` emits **one** id, on the
`<div class="table-component">` that wraps the `<table>`: the id names the whole component,
and the wrapper is the component's root (the
[options passthrough](../reference/component-patterns.md#options-passthrough) convention).
It is the only `**options` key that does not reach the `<table>` — `class:`, `data:` and the
rest still do. That wrapper is also what a `turbo_stream.replace "my-table"` should replace:
swapping the `<table>` alone would drop the `overflow-x-auto` and the `data-controller` of
the collapsible groups.

Selectors keep working as they did, because everything inside the table is a descendant of
the wrapper (`#my-table tbody tr`, `#my-table td`) and `getElementById`,
`querySelector('#my-table')`, an `#my-table` anchor and `turbo_stream.replace` already
resolved to it — the `<div>` comes first in document order. What changes is a selector that
names the element (`table#my-table`, `#my-table.table`) or uses a direct child
(`#my-table > tbody`), and any assertion that *counts* the bare id
(`assert_select "#my-table", count: 2` now finds one node, not two).

The container's own attributes go in `table_container:`, a sub-hash like `tbody:`:

```erb
<%= render Bali::Table::Component.new(id: "movies", class: "table-sm",
                                      table_container: { class: "rounded-box border" }) %>
<%# → <div id="movies" class="overflow-x-auto table-component rounded-box border">
      <table class="table table-zebra min-w-full table-sm"> %>
```

While the table has no rows the container is also an `@container`, so the empty-state
message can measure the visible width; its own width then stops coming from its content, and
inside a parent that shrinks to fit (a `flex` row without `flex-1`, `w-fit`) the empty table
disappears whole, headers included — give the container a width (`w-full`, `flex-1`).

**`table_container:` is for classes and data attributes, not for the id.** The sub-hash is
splatted onto the `<div>` *after* the component's own id, so an `id:` inside it wins that one
attribute — but it does not become the component's identity: the collapsible row ids and the
empty-state `<tr>` id still derive from the top-level `id:`, and with no top-level `id:` they
fall back to a per-render random prefix (`table-a1b2c3-…`), which is unique but not stable
across requests. Pass both and the top-level id ends up on no element at all: the `<div>`
carries the sub-hash's, and the `<table>` carries none. Give the component its identity with
`id:`.

There is no supported way to put an id on the `<table>` element itself, and nothing needs
one: `Bali::DataTable` already targets the container rather than the table for this reason.
Note that `Bali::PropertiesTable` *does* put its id on the `<table>` — same rule, different
root: there the `<table>` is the component's root element.

**Sorting** — `sort:` needs a `form:` (a `Bali::FilterForm`); without one the header raises
`Bali::Table::Component::MissingFilterForm`. The value is a **Ransack** attribute, so
sorting through an association takes its path, not the column: `sort: :studio_name` for a
`belongs_to :studio`, never the name of a Ruby `alias_method` — Ransack cannot see those and
drops the sort in silence.

Every sortable column paints a dimmed double chevron that brightens on hover and on keyboard
focus, so a sortable header is distinguishable from a fixed one before it is clicked; the
active one shows a single chevron in the sort direction. The `<th>` carries `aria-sort`
(`ascending` / `descending` / `none`), which is what announces the state — the indicator is
`aria-hidden`. Headers without `sort:` get no `aria-sort` and no indicator.

**Row selection** — `selectable: true` renders the checkbox column plus a select-all
header, wired to the `bulk-actions` Stimulus controller. Every row needs a `record_id:`
(missing one raises `Bali::Table::Row::Component::IncompatibleOptions`), and the `<tr>`
itself becomes the selectable item: it carries the record id, the `selected` class and its
own checkbox. Double-clicking a row toggles it too.

```erb
<%= render Bali::Table::Component.new(form: @filter_form, selectable: true) do |table| %>
  <% table.with_header(name: "Name", sort: :name) %>

  <% @movies.each do |movie| %>
    <% table.with_row(record_id: movie.id) do %>
      <td><%= movie.name %></td>
    <% end %>
  <% end %>
<% end %>
```

The controller must live on an **ancestor** element — `DataTable#with_bulk_actions` puts it
on the DataTable container for you. Standalone, wrap the table in a
`Bali::BulkActions::Component`: its default `variant: :floating` renders the fixed bottom
bar with the counter and the action buttons, and it emits the controller itself.

```erb
<%= render Bali::BulkActions::Component.new do |bulk| %>
  <% bulk.with_action(label: 'Archive', href: bulk_archive_movies_path, variant: :info) %>

  <%= render Bali::Table::Component.new(selectable: true) do |table| %>
    <%# ... %>
  <% end %>
<% end %>
```

This is the replacement for the `bulk_actions:` array that `Bali::Table` accepted in v2;
passing it now raises `ArgumentError` (see the migration guide). The selection column shifts
every other column by one: a column selector's 0-based indexes must account for it.

**Rows outside the selection** — `with_row(selectable: false)` keeps a row out: no checkbox,
an empty cell in its place so the columns stay aligned, and the select-all never reaches it.
This is the listing that shows every state on one page and only lets you act on some of them.

```erb
<% @records.each do |record| %>
  <% table.with_row(selectable: record.proposed?, record_id: record.id) do %>
    <td><%= record.code %></td>
  <% end %>
<% end %>
```

A row can only opt **out**. `selectable: true` on a table that is not selectable raises: the
checkbox column and the select-all header are the table's, so a selectable row inside a plain
table would be a stray checkbox with its columns shifted by one. A row that *is* selectable
and simply lost its `record_id:` still raises too — degrading it silently would leave a row
nobody can check and nothing would say so.

**Select-all by subgroup** — `select_group:` narrows a table's select-all to its own rows, so
N listings can live under **one** `Bali::BulkActions`: one bar, one counter, one total to
confirm against. One instance per listing would give N counters and no total, and nesting two
instances does not work at all — Stimulus assigns every target to its closest controller
ancestor, so the outer bar would never see the rows and its counter would sit at 0 in silence.

```erb
<%= render Bali::BulkActions::Component.new do |bulk| %>
  <% bulk.with_action(label: 'Consolidate', href: bulk_consolidate_branches_path, variant: :primary) %>

  <% @departments.each do |department| %>
    <%= render Bali::Table::Component.new(selectable: true, select_group: "department-#{department.id}") do |table| %>
      <%# ... %>
    <% end %>
  <% end %>
<% end %>
```

A **selectable table that also groups its rows** gets a select-all in every group-header row,
scoped to that group. The ids are a space-separated list, like classes, so a row carries its
table's id *and* its group's: the header select-all still covers the whole table while each
group header covers only its run. Group ids are derived from the group value, so the same
value reappearing further down is the same group — its select-all covers both runs, which is
what its label says. Outside a table, `BulkActions#with_item` takes the same `group:`.

The contract is plain HTML, if you need to wire it by hand: a `selectAll` target with
`data-bulk-actions-group="<id>"` only reaches items whose own `data-bulk-actions-group`
includes that id; without the attribute it reaches the whole selection.

**Reacting to the selection** — the controller dispatches `bulk-actions:change` on every
selection change, with `{ selectedIds, selectAllFiltered, count }` in `detail`. Listen to it
rather than to each checkbox: double-click, the toolbar's ✕ and "select all N results" all
write `checkbox.checked` by assignment, which fires no native `change` event.

```erb
<div data-controller="my-summary" data-action="bulk-actions:change@window->my-summary#sync">
```

**Row grouping** — pass `group:` to `with_row` to render a group-header row
whenever the value changes between consecutive rows. The header spans every
column and shows the group value plus the count of rows in that run (e.g.
`Norte (12)`); on a selectable table the selection column is its own cell,
holding that group's select-all.

```erb
<%= render Bali::Table::Component.new do |table| %>
  <% table.with_header(name: "Leader") %>
  <% table.with_header(name: "Role") %>

  <%# leaders must already be ordered by area %>
  <% @leaders.each do |leader| %>
    <% table.with_row(group: leader.area_name) do %>
      <td><%= leader.name %></td>
      <td><%= leader.role %></td>
    <% end %>
  <% end %>
<% end %>
```

Caveats:

- **Ordering is the caller's responsibility.** The component never re-sorts;
  it only compares each row's `group:` against the previous row. The same value
  reappearing later starts a *new* group header. Sort server-side by the group
  field so equal values are adjacent. When you drive grouping through
  `Bali::FilterForm#group_by` (see **Query-aware grouping** below) this is
  handled for you, and user column sorts remain compatible as a *secondary*
  sort.
- **Pagination splits groups.** With Pagy a group that spans a page boundary
  restarts on the next page, because each page only sees its own slice of rows.
  Pass `group_counts:` (below) so the header still shows the group's *global*
  total plus a "showing N" hint on the split page.
- **Zebra striping shifts.** `table-zebra` stripes by `:nth-child`, so injected
  header rows offset the alternating background of the data rows. This is
  cosmetic and expected.
- Rows given `group: nil` (or with no `group:` while other rows have one) are
  collected under a localized "Ungrouped" header (i18n
  `bali_view.table.ungrouped`) — or under the name `group_label:` gives it (below).
  When **no** row has a `group:`, the table renders exactly as it does without the
  feature — no header rows — unless its `form:` is applying a grouping: then a page
  whose rows are all `nil` still gets its NULL band, count included.

**Translating the band label** — the band is labelled with the raw group value, which for
an enum is the database's (`table`, `view`). Do **not** translate it by passing the
translated string as `group:`: the keys of `group_counts` are the ones the `GROUP BY`
returned, so the lookup misses and the header silently falls back to the page-local count —
the very thing `group_counts` exists to avoid. The label is resolved when the band is
painted instead:

```erb
<%# The common case: one key per value, same convention as Bali::Tag.for(i18n_scope:) %>
<%= render Bali::Table::Component.new(form: @filter_form,
                                      group_counts: @filter_form.group_counts,
                                      group_i18n_scope: "movies.genres") do |table| %>
  <% table.with_row(group: movie.genre) do %><%# still the raw value %><% end %>
<% end %>

<%# The escape hatch, for a label that is not a key-per-value lookup %>
<%= render Bali::Table::Component.new(group_counts: counts,
                                      group_label: ->(month) { month&.to_date&.strftime("%B %Y") }) %>
```

`group_label:` wins over `group_i18n_scope:`. Only `group_label:` is asked about `nil`, the
SQL NULL band — so the band of a column that is optional can say "No program" instead of the
global "Ungrouped". A blank answer (`nil`, `""`) leaves it on `bali_view.table.ungrouped`, which
is why the example uses `&.`: a callable that calls a method on the value raises on that band.
And because the label never reaches the row, the group's select-all token keeps deriving from
the value rather than from its translation.

**Collapsible groups** — `collapsible_groups: true` turns every band into a disclosure
button that folds and unfolds the rows of its run, driven by the `table-groups` Stimulus
controller (registered by `registerAllComponents`). The state lives in the DOM — `aria-expanded`
on the button, `hidden` on the rows — so a Turbo cache restore keeps it, and **without JS
nothing is hidden**: the server only marks the button, and the controller folds the rows on
connect. `collapsed_groups:` names the bands born folded: a list of raw values (string/symbol
tolerant, like `group_counts`), a callable over the raw value, or `true` for all of them. It
needs `collapsible_groups:` — a group born folded with nothing to unfold it raises.

```erb
<%= render Bali::Table::Component.new(id: "portfolio", collapsible_groups: true,
                                      collapsed_groups: %w[retired],
                                      group_counts: counts,
                                      group_i18n_scope: "initiatives.statuses") do |table| %>
  <%# Rich band: the block runs once per group, with the label and count already resolved %>
  <% table.with_group_header do |group| %>
    <span class="size-2 rounded-sm <%= STATUS_DOTS.fetch(group.value) %>"></span>
    <span><%= group.label %></span>
    <%= render Bali::Tag::Component.new(text: group.count, size: :sm, style: :soft) %>
    <span class="ml-auto text-xs font-normal text-base-content/70"><%= summaries[group.value] %></span>
  <% end %>

  <% @initiatives.each do |initiative| %>
    <% table.with_row(group: initiative.status, id: dom_id(initiative)) do %><%# ... %><% end %>
  <% end %>
<% end %>
```

`with_group_header { |group| }` replaces the band's default text — `group` carries `value`,
`rows`, the translated `label` and the global `count` (the run size when there is no global
one), so the host paints a colour dot, a pill and a summary without redoing either lookup. It
works with or without `collapsible_groups:`; with it, the content sits **inside** the
disclosure button and is its accessible name, so keep it static — a link or a button in
there is a control inside a control. The group select-all, on a selectable table, stays in
its own cell outside the button and still marks the folded rows.

Each row gets an `id` for the button's `aria-controls` — the one you pass to `with_row`, or
`<container id>-<group token>-row-<n>` otherwise, where `<container id>` is the id on the
wrapper `<div>`. Give the table an `id:` when you want those ids stable; without one the
prefix is random, so two collapsible tables on the same page never share an id. A `form:`
also supplies the prefix, but `FilterForm#id` is the scope's cache key, so it changes
whenever the filters do — it keeps the ids unique, not stable across requests. A
`skip_tr: true` row owns its `<tr>` and stays out of the folding. The same group value
reappearing further down is the same group, as it is for selection: folding one of its bands
folds both runs.

**Query-aware grouping (FilterForm + DataTable)** — driving grouping through
`Bali::FilterForm` upgrades the page-local behavior above: groups are ordered by
the query, counts are global, and the "Agrupar por" control persists the choice
in the URL.

Declare groupable attributes on the form (DSL or constructor):

```ruby
class MoviesFilterForm < Bali::FilterForm
  group_by_attribute :genre, label: "Género"
  group_by_attribute :status, default: true   # the listing opens grouped by status
end

# or, without subclassing (same options, `default:` included):
Bali::FilterForm.new(Movie.all, params,
                     group_by_attributes: [:genre, { attribute: :status, default: true }])
```

##### A listing that opens grouped (`default:`)

`default: true` on **one** declaration is the band the listing opens on when nobody has said
anything about grouping. Declaring it on two attributes raises when the form is built — a
listing opens on one question. It takes `true`/`false`, **not a callable**: the default is
resolved while the form is built, with no instance to evaluate against (the same limit
`filter_attribute default:` has, for the same reason). A grouping that depends on the request
is the host setting `@group_by` after `super`, not a declaration.

Precedence, top down — the first one that speaks wins:

| Source | Beats the default because |
|---|---|
| `?group_by=` in the URL | The user just clicked. **Including "no grouping"** — without that, a listing with a default could never be ungrouped |
| What an applied saved view (`?saved_view=`) **says** about grouping | A view records what the user chose, and "ungrouped" is a choice |
| The choice stored in the filters cache | Persistence promises "remember what I chose", and that includes "I turned grouping off" |
| — | Nothing said: the `default:` applies |

**A saved view speaks by carrying the key, not by carrying a value.** The payload of a view
saved while grouping was off carries `"group_by" => "none"`, and reopening it leaves the
listing ungrouped. A payload with **no** `group_by` key at all is silence, not "no grouping",
so the `default:` still applies there — which is what every view saved before the default
existed looks like, and every view of a listing that declares no default. The two cases are
different on purpose: without the distinction, either a user could not save an ungrouped view
(the default would re-group it on reopen) or every pre-existing view would silently start
opening ungrouped.

> If a host listing already implements "**any** applied view suppresses the default", that is
> a different rule from Bali's and adopting `default:` changes behaviour — see the note at the
> end of this section.

**Unlike `filter_attribute default:`, this default does not travel through the URL.** No
redirect, no `?group_by=` written on a bare entry. Two measured reasons: `redirect_to_default_filters`
switches itself off entirely when filter persistence is on (so the URL route could never
satisfy "respects persistence"), and a redirect writing `?group_by=status` marks the param as
*requested*, which would overwrite the "no grouping" the user chose in the cache on every
visit. Neither reason that pushed filter defaults into the URL applies here: grouping does not
change the **population**, only the order and the bands.

**A default is derived, never stored.** It is not written into the filters cache, does not
enter a saved view's payload (otherwise every view saved without a grouping would read as
"modified" against a listing nobody touched) and does not travel as a hidden field. So
changing the declaration changes what users who already visited the listing see — only what
they chose is remembered.

One consequence worth knowing: **where a default is declared, "no grouping" travels as
`?group_by=none`** instead of the empty `?group_by=`. Ransack's `sort_link` drops empty params
when it composes its href (and so does the filter form's own hidden field, which rejects blank
preserved params), so the empty spelling could not survive a column sort or a filter submit and
the default came back. The same spelling goes into a saved view's payload, for the same reason:
a payload has no way to write an empty value either. Listings without a default keep the empty
spelling and an unchanged payload.

**A listing that uses `Bali::Filters` without a DataTable** has no "Group by" control to hang
the value on, so pass it yourself — `group_by_preserved_value` is public and gives the three
answers in one call:

```erb
<%= render Bali::Filters::Component.new(url: movies_path,
      available_attributes: ...,
      preserved_params: { group_by: @filter_form.group_by_preserved_value }) %>
```

Measured: a default emits no hidden field, an explicit "no grouping" emits `none`, a chosen
grouping emits its name — the same three the DataTable emits.

**Adopting `default:` on a listing that already rolls its own.** A host that sets `@group_by`
after `super` may be enforcing a *different* rule — commonly "any applied saved view suppresses
the default, whether or not it mentions grouping". Bali's rule is narrower (only a view that
says something about grouping suppresses it), so views already saved under the host rule will
start opening grouped. Check for that before deleting the workaround.

##### What can be grouped by

**The same three shapes Ransack sorts by** — a real column, a `ransacker`, or an
association path. The `GROUP BY` runs on the very Arel the `ORDER BY` uses, so the
two halves of a grouping cannot drift apart:

```ruby
class UsersFilterForm < Bali::FilterForm
  group_by_attribute :status                              # column
  group_by_attribute :account_status, label: "Estado"     # ransacker (a SQL CASE)
  group_by_attribute :worker_legal_entity_name,           # association path
                     label: "Empresa",
                     value: ->(user) { user.worker&.legal_entity&.name }
end
```

Each row still has to say **which band it is in**, and that is a Ruby question, not a
SQL one. `form.group_value_for(record)` answers it: the declared `value:` when there
is one, `record.public_send(attribute)` otherwise. A column and a ransacker with a
Ruby twin need nothing; an association path has no `user.worker_legal_entity_name` to
call, so it needs `value:`. Whatever it returns must equal the key the `GROUP BY`
returned — the global-count lookup is by value.

For an expression neither a column nor a ransacker can name, `sql:` is the escape
hatch. It drives **both** halves — grouping by one expression and ordering by another
groups nothing — so it needs no Ransack-visible name at all:

```ruby
group_by_attribute :budgeted,
                   sql: -> { "CASE WHEN budget IS NULL THEN 'sin' ELSE 'con' END" },
                   value: ->(movie) { movie.budget.present? ? "con" : "sin" }
```

A String `sql:` goes through `Arel.sql` — it is the developer's SQL, never the user's;
the raw `group_by` param can only ever match a declared name.

**Grouping and `SELECT DISTINCT` do not mix on PostgreSQL.** Grouping orders by the group
expression, and a `SELECT DISTINCT` only accepts `ORDER BY` expressions that are in its select
list. Of the four shapes, only a column of the **base table** is: an association path
(`ORDER BY "tenants"."name"`), a ransacker and a `sql:` expression are all absent from
`SELECT DISTINCT movies.*`, so the query dies with *"for SELECT DISTINCT, ORDER BY expressions
must appear in select list"*. MySQL says the same thing in other words; SQLite accepts all
four.

Bali cannot fix it for you — adding the expression to the select list changes **what** gets
deduplicated, and the `.distinct` is usually there to deduplicate a join. What it does is
replace the driver's error with `Bali::FilterForm::GroupByOrderingError`, which names the
listing, the grouping, the offending `ORDER BY` and the three ways out (drop the `.distinct`
and deduplicate with a subquery; put the expression in the select list yourself; or group by a
base-table column). The adapter's own error stays available as `#cause`.

**A declaration that cannot work raises when the form is built**, not when someone
picks that grouping on screen. `group_by_attribute :whatever` used to be accepted in
silence and reach the database as a bare identifier — a `PG::UndefinedColumn` in
production on a page that had loaded fine a thousand times. Same contract `input:` and
`auto_submit:` already have.

`group_by` is a **whitelisted top-level param** (not a `q[...]` predicate). The
raw value only takes effect when it matches a declared attribute — anything else
is ignored, so it can never reach `.group()`/`.order()` (Ransack does not
authorize `.group`). When **applied**, the form:

- orders the query by the group field **first**, keeping any user column sort as
  the **secondary** sort — so column sorting and grouping now coexist
  (sort-within-groups); and
- exposes `group_counts`, the **global** per-group totals over the full filtered
  (unpaginated) result.

##### State vs. application (three predicates, three questions)

Grouping only **applies in table mode**: a table is the only surface of
contiguous rows where a group band means something. In cards or a timeline the
same ordering would rearrange the content invisibly, with nothing on screen to
explain it. So outside a grouping mode the control **hides**, the grouping is
**suspended** — and the `group_by` param **survives** in the URL and in the
hidden fields of the filter forms, so switching back to the table finds the
grouping exactly as it was left.

| Question | API | Governs |
|----------|-----|---------|
| Is a grouping **chosen**? (state) | `group_by`, `group_by_active?` | Preservation: hidden fields, filters cache, saved-view payload |
| Does this display mode **apply** grouping? (mode) | `group_by_applies?` | Visibility of the "Group by" control |
| Is it **being applied** right now? | `group_by_applied`, `group_by_applied?` | Ordering, `group_counts`, `group_value_for` |
| Chosen but not applied here | `group_by_suspended?` | The "Grouped by Genre — applies in table view" hint the DataTable paints where the control used to be |

Use `group_by_applied` (not `group_by`) wherever you paint the grouping, and
never null out `group_by` yourself to suspend it: the state has to survive.

Three options tune it:

- `group_by_modes:` — display modes that apply grouping (default `[:table]`).
  `[]` means *no* mode applies it: the param is still preserved and still saved
  into a view, it is simply never applied.
- `view_param:` — the URL param carrying the display mode (default `:view`).
  It must be the **same** one you give the DataTable; a DataTable whose
  `view_param:` disagrees with its form raises `ArgumentError` at build time,
  because desynced there is nothing visible to give the bug away.
- `display_mode:` — the mode the listing is going to **render**. Only needed when
  the URL cannot say it: a listing whose first declared view is not a grouping
  mode lands with no `?view=`, and the form — which only sees the URL — would
  assume the grouping applies and sort the cards by group with nothing on screen
  to explain it. Pass the same value you give the DataTable
  (`display_mode: params[:view] || :grid`). While the two disagree the DataTable
  raises `ArgumentError` on render.

Known limit: an invalid `?view=` (hand-typed) makes the DataTable fall back to
the first declared view while the form suspends — a table with no bands. The
state survives and the next click fixes it. That one does **not** raise: a
user can type it, and a 500 is not the answer to a typo.

"No grouping" leaves `?group_by=` (empty) in the URL rather than dropping the
param: with filter persistence on, an absent param means "restore the cached
state", so removing it resurrected the grouping the user just turned off. Where the form
declares a `default:`, the same item emits `?group_by=none` instead — an empty param does not
survive Ransack's `sort_link`, and an absent one means "apply the default".

Wire it into the view — `DataTable` auto-renders the "Agrupar por" control
whenever the form declares group_by attributes, and the `Table` shows global
counts when you pass `group_counts:`:

```erb
<%= render Bali::DataTable::Component.new(url: request.path, filter_form: @filter_form, pagy: @pagy) do |c| %>
  <% c.with_simple_filters %>          <%# control renders itself beside the filters %>
  <% c.with_table do %>
    <%= render Bali::Table::Component.new(form: @filter_form, group_counts: @filter_form.group_counts) do |t| %>
      <%= t.with_header(name: "Name", sort: :name) %>
      <%= t.with_header(name: "Genre", sort: :genre) %>
      <% @movies.each do |movie| %>
        <%= t.with_row(group: @filter_form.group_value_for(movie)) do %>
          <td><%= movie.name %></td>
          <td><%= movie.genre %></td>
        <% end %>
      <% end %>
    <% end %>
  <% end %>
<% end %>
```

A split group then reads e.g. `Norte (30) — showing 25` (i18n
`bali_view.table.group_partial`). The count lookup is tolerant of string-vs-symbol
keys and falls back to the page-local count on a miss.

Constraints:

- **Do not `.reorder` the relation after `result`** when grouping — it drops the
  group-first ordering and rows stop cohering into groups. Let the form own the
  order.
- **`group_by` travels with the state, always.** The "Agrupar por" links carry
  it, the filter forms round-trip it as a hidden field, the filters cache stores
  it and a saved view records it — including while it is suspended in card mode.
  Suspension is a derived predicate, never `@group_by = nil`.

#### Avatar

User avatar display: an image when there is one, derived initials when there is not.

```erb
<%# Image avatar %>
<%= render Bali::Avatar::Component.new(
  src: user.avatar_url,
  name: user.name,
  size: :md,
  shape: :circle
) %>

<%# No image: `name:` derives the initials and a stable background color %>
<%= render Bali::Avatar::Component.new(name: 'Ana García López') %>

<%# Explicit initials override the derivation %>
<%= render Bali::Avatar::Component.new(initials: 'AG') %>
```

**Options:**
- `src` - Image URL (default: nil)
- `name` - Full name; derives two initials and a deterministic background when no image renders (default: nil)
- `initials` - Explicit initials, overriding the `name:` derivation (default: nil)
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: `:md`)
- `shape` - `:square`, `:rounded`, `:circle` (default: `:circle`)
- `mask` - `:heart`, `:squircle`, `:hexagon`, `:triangle`, `:diamond`, `:pentagon`, `:star` (default: nil)
- `status` - `:online`, `:offline` presence indicator (default: nil)
- `ring` - Ring color: `:primary`, `:secondary`, `:accent`, `:neutral`, `:success`, `:warning`, `:error`, `:info` (default: nil)

**Initials rule:** Spanish names run given names, then two surnames, so the letters are the first
letter of the *first* word and of the *penultimate* one — the first surname — from three words up,
and of the first and the last with two. Words that do not start with a letter, and the particles
`de`, `del`, `la`, `las`, `los` and `y` (any case), do not count: "Federico Gonzalez Lutteroth" →
FG, "Luis Roberto Mendoza Huerta" → LM, "María Fernanda Rodríguez de la Garza" → MR, "María de la
Luz" → ML, "Alberto Aprobador (demo)" → AA. A single such word yields one letter, and a name with
none renders no initials. The letter is the first grapheme, so a decomposed "Á" ("A" plus U+0301)
keeps its accent; Unicode-aware upcase.

No position tells a surname from a second given name, so a name with **one** surname after two
given names reads the second given name — "Juan Carlos Pérez" → JC, "María del Carmen López" → MC,
"María de la Luz Hernández" → ML (before v3.29.1 these were JP, ML, MH). Pass `initials:` for those
people, which always wins over the derivation.

**Deterministic color:** the name is hashed (`Bali::Utils::ColorCalculator#deterministic_color`)
into the fixed `Bali::Status` palette minus `slate`/`gray`, rendered as an inline style — the same
person gets the same color on every render, process and DaisyUI theme. Collisions (two people, one
color) are expected. The manual `placeholder` slot still exists for fully custom content and keeps
the static neutral background.

**Precedence:** picture slot > `src:` > `placeholder` slot > `name:`/`initials:`.

**Accessibility:** with `name:`, an initials avatar gets `role="img"`, `aria-label` and `title`
with the full name; an image avatar uses the name as `alt` (explicit `alt:` wins) plus `title`.
An avatar passed `aria: { hidden: true }` — the name is printed beside it, as in
`CommentThread` — gets none of the three.

#### Tag (Badge)

Labels and status indicators.

```erb
<%= render Bali::Tag::Component.new(text: "New", color: :primary) %>
<%= render Bali::Tag::Component.new(text: "Pending", color: :warning, style: :outline) %>
<%= render Bali::Tag::Component.new(text: "Docs", href: "/docs", color: :info, size: :sm) %>
<%= render Bali::Tag::Component.new(text: "Custom", custom_color: "#3b82f6") %>
<%= render Bali::Tag::Component.new(text: "Done", icon: "check", color: :success) %>
```

**Options:**
- `text` - Label; falls back to the block content when omitted (default: nil)
- `href` - Renders an `<a>` instead of a `<span>` (default: nil)
- `color` - `:neutral`, `:primary`, `:secondary`, `:accent`, `:ghost`, `:info`, `:success`, `:warning`, `:error` (default: nil, daisyUI's own)
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: nil, which renders like `:md`)
- `style` - `:outline`, `:soft`, `:dash` (default: nil)
- `custom_color` - Hex string applied as an inline background, with black or white text, whichever has the higher WCAG contrast ratio (default: nil)
- `text_color` - Hex text color, written inline: over the one `custom_color` picks, which a class such as `text-white` cannot beat, and over a `color` variant's own text too (default: nil)
- `rounded` - Fully rounded pill (default: false)
- `icon` - Icon name, drawn before the text at the pill's own font-size so it fits every badge size (default: nil)
- `truncate` - Cuts the label with «…» at the width of its container; the whole label stays in the page and in the `title`. A `title:` of your own (not `nil`) replaces it, so the tooltip shows yours instead of the whole label (default: false)
- `removable` - Draws a ✕ that takes the tag off a list; see below. Not with `href:`: a `<button>` cannot sit inside an `<a>`, so the pair raises (default: false)
- `value` - What `bali:tag:remove` carries in `detail.value` (default: nil, the label's text)

**Slots:** `with_icon(name, **options)` — the `icon:` keyword written as a slot; it takes
`Bali::Icon` options (`size:`, `class:`, …) and wins over the keyword when both are given.

**Enum sugar:** `Bali::Tag.for(value, map:, i18n_scope:, default:, **tag_options)` turns a
domain value plus a host-owned `value => color/options` map into a ready-to-render Tag,
resolving the label through i18n. An unmapped value raises unless `default:` is given. The
full recipe — and when to reach for `Status.for` instead — is in the
[enum badges guide](enum-badges.md).

An unknown `color:`, `size:` or `style:` raises `ArgumentError` naming the valid values —
a CSS string in `style:` too, since `style:` is the variant. The Bulma
names v2 accepted (`:danger`, `:small`, `light: true`, …) are gone; the error names their
replacement, and the full table is in the [migration guide](migration-v2-to-v3.md).

**A removable tag.** `removable: true` draws a ✕ button after the label, named
«Remove <label>» («Quitar <label>» in Spanish) for screen readers. Pressing it sends
`bali:tag:remove`, which bubbles from the tag with `{ value }` in its `detail`, and then takes the
tag off the page. If the ✕ had the focus, it moves to the next tag's ✕ (or the previous one's); a
listener that moves the focus somewhere else keeps it there, which is how to place it once the
last tag is gone (otherwise it falls to `<body>`). A listener that calls `event.preventDefault()`
keeps the tag where it is — to confirm first, or to let the server draw the list again. The app
only listens:

```erb
<div data-controller="invitees" data-action="bali:tag:remove->invitees#remove">
  <%= f.hidden_field :emails, value: invitees.map(&:email).join("\n"),
                      data: { invitees_target: "emails" } %>
  <%= render Bali::Tags::Component.new(gap: :xs) do |tags| %>
    <% invitees.each do |person| %>
      <% tags.with_item(text: person.name, value: person.email, removable: true,
                        style: :soft, rounded: true) %>
    <% end %>
  <% end %>
</div>
```

```javascript
// app/javascript/controllers/invitees_controller.js
import { Controller } from '@hotwired/stimulus'

export default class extends Controller {
  static targets = ['emails']

  remove ({ detail: { value } }) {
    this.emailsTarget.value = this.emailsTarget.value.split('\n').filter((email) => email !== value).join('\n')
  }
}
```

The ✕ comes from `TagController`, which `registerAll` registers; an app that registers
controllers one by one registers it as `tag`.

**A Tag never wraps.** daisyUI's `.badge` is a fixed-height box, so a wrapped label renders
its extra lines outside the pill. The component sets `white-space: nowrap`, which means a
long tag widens its container instead of breaking — inside `Bali::Table` the table scrolls,
inside a fixed-width card the pill overhangs. Where the label can be longer than the room it
has — a record's name beside a page title, a list of e-mails — pass `truncate: true`: the pill
stops at its container's width (and gives way in a flex row, a `Bali::Tags` list included) and
the label ends in «…»; the icon is never cut. The cap is `max-width: 100%` in
`@layer components`, so a `max-w-*` of yours wins. Opt out of the nowrap per call site with
`class: "whitespace-normal"`; the rule is in `@layer components`, so a plain utility wins.

#### Status

Colorful, SmartSuite-style status pill with optional inline editing. Presentational and domain-agnostic — colors come from a fixed palette or a hex string, rendered as inline styles so it looks the same across DaisyUI themes with no Tailwind safelist.

```erb
<%# Read-only %>
<%= render Bali::Status::Component.new(
      selected: record.status,
      options: Model.status_options) %>

<%# Editable (auto-submits via Turbo); readonly toggles by permission %>
<%= render Bali::Status::Component.new(
      id: dom_id(record, :status),
      selected: record.status,
      options: Model.status_options,
      form: { url: record_status_path(record), method: :patch, param: "model[status]" },
      readonly: !policy(record).manage?,
      clearable: true) %>
```

**Options:**
- `selected` - Currently selected value, matched against each option's `value:` (default: nil)
- `options` - Array of `{ value:, label:, color: }` or `{ value:, label:, custom_color: }`. `color:` takes either the fixed status palette (`:slate :gray :red :orange :amber :yellow :green :teal :blue :indigo :violet :pink`), which deliberately does not follow the theme, or one of the semantic names shared with every other component (`:neutral :primary :secondary :accent :info :success :warning :error :ghost`), which does. `custom_color:` takes a hex — in v2 a hex went in `color:` (default: `[]`)
- `form` - `{ url:, method:, param: }`; when present (and `readonly:` is false) the pill becomes clickable and opens a portaled panel of colored option rows that submits via Turbo on selection (default: nil)
- `readonly` - Forces the read-only pill even when `form:` is given, e.g. permission-gated call sites (default: false)
- `clearable` - Adds a clear (X) button and a "no status" row to the panel; only applies when editable (default: false)
- `size` - `:xs`, `:sm`, `:md` (default: `:sm`)
- `placeholder` - Text shown when nothing is selected (default: i18n `bali_view.status.no_status`, "No status")
- `**html_options` - Additional HTML attributes for the wrapper `span`; the consumer owns the Turbo target id via `id:` passthrough

The consuming controller responds with a Turbo Stream replacing the element identified by the `id:` you pass.

**Enum sugar:** `Bali::Status.for(value, map:, i18n_scope:, default:, **status_options)`
mirrors `Bali::Tag.for`: one host-owned `value => color/options` map builds the whole
`options:` array (labels through i18n), so the same map powers the editable panel too. An
unmapped selected value raises unless `default:` is given. Recipe and the Tag vs Status
criterion: [enum badges guide](enum-badges.md).

**Public palette:** the twelve fixed pairs are public API — `Bali::Status.palette(:green)`
returns `{ bg: "#15803d", fg: "#fff" }` (raising on an unknown name), for painting
something that is *not* a pill (a Gantt bar, a chart slice) in the same colour as the
pill for the same state. The names are frozen; a hex can change to keep its pair at AA,
which is why hosts read it through the accessor instead of copying it.

#### Progress

Progress bar indicator.

```erb
<%= render Bali::Progress::Component.new(value: 75, max: 100, color: :primary,
                                         "aria-label": "Coverage of Supplier One") %>
```

`**options` land on the wrapping `<div>`, except the ARIA that names the bar: `aria-label`,
`aria-labelledby` and `aria-describedby`, in either spelling (`"aria-label":` or
`aria: { label: }`), go on the `<progress>` itself. With none of them, the bar is labelled by its
visible percentage; with `show_percentage: false` as well it has no name, so give it one, or hide
a purely decorative bar with `aria: { hidden: true }`, which stays on the wrapper and hides the
percentage too.

#### ImageGrid

Responsive image gallery with optional lightbox and empty state.

```erb
<%= render Bali::ImageGrid::Component.new(columns: 4, expandable: true) do |grid| %>
  <% grid.with_empty_state do %>
    <p class="text-sm text-base-content/70"><%= t('bali_view.image_grid.empty_state.title') %></p>
    <%= render Bali::Link::Component.new(name: t('bali_view.image_grid.empty_state.add_image'),
          href: new_image_path, variant: :primary) %>
  <% end %>
  <% @images.each do |image| %>
    <% grid.with_image(full_src: image.full_url) { image_tag image.thumb_url } %>
  <% end %>
<% end %>
```

The `empty_state` slot renders inside a dashed-border centered box instead of
the grid when there are no images; it is ignored when images are present.
i18n keys `bali_view.image_grid.empty_state.{title,add_image}` ship in en/es.

#### Attachments

The files attached to a record: an image as a thumbnail that opens it, anything else as a
chip with its name that downloads it, and a remove button where the host allows one.

```erb
<%= render Bali::Attachments::Component.new(
      attachments: @defect.files,
      remove_path: ->(attachment) { attachment_path(attachment) if policy(@defect).update? }) %>
```

**Options:**
- `attachments` - `record.files`, or any list of `ActiveStorage::Attachment`. Only the saved ones render: after a failed validation the record carries its new upload unsaved, and asking that attachment for a URL raises `Cannot get a signed_id for a new record` (required)
- `remove_path` - `->(attachment) { path }`: the DELETE route for that attachment, or `nil` to leave it without a remove button. Who may delete is the host's policy, and the route its controller (default: nil, no remove buttons)
- `badge` - `->(attachment) { html }`, drawn beside each file (default: nil)
- `empty_text` - What the list says while it holds no file; `false` renders nothing for an empty list (default: `bali_view.attachments.empty`, "No attachments")
- `**options` - HTML attributes for the `<ul>`

Each item is `<li id="<%= dom_id(attachment) %>">`, so the destroy action answers with
`turbo_stream.remove attachment`. The empty text is an item that shows only while it is alone
in the list, so the stream that removes the last file brings it up with nothing else to send.

**Inside a form too.** The list can sit in the record's own form, between its fields and its
submit button: each remove button is a `DeleteLink` rendered `in_form: true` (see DeleteLink),
so it sends its own DELETE and the form keeps every field after the list.

A file Active Storage can resize (`variable?`) is a thumbnail drawn from a variant of at most
512×256, so it stays sharp on a 2x screen in its 256×128 box. That needs a working variant
processor in the host: `image_processing` plus libvips (`:vips`, the default) or ImageMagick
(`:mini_magick`). Without one Rails warns at boot and every thumbnail request answers 500 — the
page renders, each `<img>` broken and showing its filename.
`config.active_storage.variant_processor = :disabled` serves the original file instead: fine
for PNG, JPEG, GIF or WebP, but a TIFF, HEIC or PSD, which `variable?` also admits, is one
Chrome and Firefox do not draw.

Anything that is not variable is a chip capped at 16rem with its name truncated — an SVG too,
which Active Storage serves as `application/octet-stream` and an `<img>` does not draw.

The `badge` lambda runs in the host's view, so it can render a partial that a stream replaces
on its own later:

```erb
<%= render Bali::Attachments::Component.new(
      attachments: initiative.context_documents,
      badge: ->(document) { render 'documents/read_status', document: }) %>
```

#### BooleanIcon

Displays a boolean as a coloured icon plus an `sr-only` name — a green check for true, a red cross for false, and a neutral dash for nil. Useful in table cells and lists.

The value is **ternary**. `nil` is missing data, not `false`: announcing "No" for a column nobody filled in states something the record does not say. Pass `value: false` explicitly if an unset value should read as no.

```erb
<%= render Bali::BooleanIcon::Component.new(value: movie.indie) %>

<%# The default name is generic; supply the subject where the surrounding markup doesn't %>
<%= render Bali::BooleanIcon::Component.new(value: movie.indie, label: t('.indie_film')) %>
```

**Options:**
- `value` - `true`, `false`, or `nil` for "not specified". Any other truthy value still reads as true (required)
- `label` - Accessible name for this cell. Defaults to `bali_view.boolean_icon.true` / `.false` / `.blank` — "Yes" / "No" / "Not specified" (default: nil)
- `**options` - Additional HTML attributes for the wrapper div

The icon is `aria-hidden`, so the `sr-only` label is the only accessible name the component has. Without it the colour is the sole difference between the two states, which also fails WCAG 1.4.1.

#### BarList

Horizontal bars written as HTML, for counts a reader compares and follows: one row per item with
its label, the figure at the end of the label's line, and a track under them filled in proportion
to the largest value. A row with `href:` is a link. There are no axes and no canvas; for a chart
with scales, see [Chart](#chart).

```erb
<%= render Bali::BarList::Component.new(aria_label: 'People by job profile', items: [
  { label: "GERENTE DE RESTAURANTE CARL'S", value: 12, href: '/job_profiles/1' },
  { label: 'COCINERO', value: 9, href: '/job_profiles/2' },
  { label: 'Sin puesto', value: 1 }
]) %>
```

**Options:**
- `items` - one hash per row (required): `label:` and a Numeric `value:` (anything else raises);
  `href:` makes the whole row one link, named by its label and figure; `color:` overrides the
  list's for that row; `id:` lands on the row's `<li>` (`id: dom_id(district)`). Any other key
  raises.
- `color` - colour of the bars, a name from [Colors](#colors) (default: `:primary`). `:neutral` and
  `:ghost` both paint `base-content`. There is no `custom_color:`: each track is a
  `Bali::Progress`, which takes names only.
- `format` - a callable that turns a value into the figure's text, e.g.
  `->(count) { t('cafeteria.lunches', count:) }` (default: `Bali::Number`, a thousands comma and
  a decimal point whatever the locale — `13,887.5` also under rails-i18n's `es`, as the inbox's
  counts)
- `aria_label` - the list's accessible name (default: nil)
- `**options` - HTML attributes for the `<ul>`

Rows are an `items:` array, the shape a listing already has (`rows.map { … }`), as with
`Bali::Chart`'s `data:`; there is no `with_item` slot.

The list is a `<ul role="list">` that grows with its rows: there is no height to pick. A label
longer than its line wraps instead of being cut, and the figure stays at the end of the first
line. A linked label is underlined at rest, faintly, and in full under the pointer or the focus;
a row without a link has no line. Each track is hidden from assistive tech, so a row reads as its
label and its figure. With no items, nothing renders.

The bar goes with the figure, which carries the value as text (13.7:1 or more in every theme).
Only `neutral` and `ghost`, which paint `base-content`, reach 3:1 against their own track in the
six themes Bali ships; `primary` falls to 2.75:1 on `dark`, and every other colour to 1.5–2.3:1
on at least one light theme.

**From a horizontal `Bali::Chart`.** gobierno-corporativo's record pages
(`mdm/masters/_bar_chart.html.erb`) draw these rows as a `type: :bar` chart with
`indexAxis: "y"`, repeat them in `with_data_table` to carry the links, and pick a height preset
by the number of rows. The partial becomes one call, and the height preset, `indexAxis:` and
the table go away:

```erb
<%= render Bali::BarList::Component.new(id: id, aria_label: caption,
      items: rows.map { |row| { label: row[:label], value: row[:count], href: row[:href], id: row[:dom_id] } }) %>
```

`href:` is the record's path, or nil where the row was plain text: the condition
`master_record_link` reads (`policy(record).open?`) moves to the caller. The rows' `id:` lands on
each `<li>`, so a test that finds a row by its `dom_id` and reads `/Name\s+1/` keeps passing; one
that looks for the chart's `canvas` or its table's `tr` looks for the `li` instead.

#### Chart

Renders a Chart.js chart (bar, line, pie, doughnut, polarArea) with theme-aware colors, optionally wrapped in a DaisyUI card.

```erb
<%= render Bali::Chart::Component.new(
  data: {
    labels: %w[Mon Tue Wed Thu Fri],
    datasets: [
      { label: 'Sales', data: [120, 190, 300, 250, 420] },
      { label: 'Returns', data: [20, 30, 25, 35, 40] }
    ]
  },
  type: :bar,
  title: 'Weekly Sales Report',
  legend: true,
  card_style: :default
) %>
```

**Options:**
- `type` - Chart type or array of types for mixed charts: `:bar`, `:line`, `:pie`, `:doughnut`, `:polarArea` (default: `:bar`)
- `data` - Simple hash `{ "Mon" => 10 }` or multi-series `{ labels: [...], datasets: [...] }` (default: `{}`)
- `title` - Chart title shown in the card header (default: nil)
- `legend` - Show the legend (default: false)
- `display_percent` - Display values as percentages (default: false)
- `order` - Dataset draw order, one entry per dataset (default: `[]`)
- `y_axis_ids` - Y-axis IDs per dataset for multi-axis charts (default: `[]`)
- `options` - Custom Chart.js options, deep-merged over defaults (default: `{}`)
- `card_style` - Card wrapper: `:default`, `:bordered`, `:compact`, `:none` (default: `:none`)
- `height` - Height preset: `:sm`, `:md`, `:lg`, `:xl` (default: `:md`)
- `use_theme_colors` - Use DaisyUI theme colors for series, grid, and tooltips (default: true)
- `color` - Semantic name the palette starts from (`:neutral :primary :secondary :accent :info :success :warning :error :ghost`). A single-series chart is painted in it; a multi-series one cycles from it (default: nil, i.e. `:primary` first)
- `custom_color` - Hex colour the palette starts from. It drops the theme palette entirely and the remaining series fall back to the fixed hex list (default: nil)
- `aria_label` - Accessible name for the canvas. Falls back to `title:`, then to `bali_view.chart.default_label` (default: nil)

**Series colours:** with `use_theme_colors`, the series of a multi-series chart (or the slices of
a pie) take the theme's colours in this order — `primary`, `accent`, `secondary`, `success`,
`warning`, `info`, `error` — and an eighth starts over at `primary`. It is not daisyUI's order on
purpose: in it, neighbouring series stay apart for a reader with protanopia, deuteranopia or
tritanopia in every theme Bali ships, where `afal`'s primary and secondary differ in hue alone.
`color:` rotates it so the colour it names comes first. Every ring of a doughnut starts the order
over, so slice i is the colour the legend gives label i in all of them. A series' own colours
reach the canvas as written; one that names a `var(--color-*)`, such as `Bali::Color.css(:error)` or
`Bali::Color.with_alpha(:error, 50)`, is resolved in the page's theme, and again when the theme
changes. On a line, the points and legend swatch take the palette's colour; a series with its own
`borderColor:` hands them its `backgroundColor:`, or that border when it gives no fill.

**Slots:** `with_data_table` — a real `<table>` visually hidden next to the canvas.

Everything Chart.js draws is pixels, so the canvas is `role="img"` with a name. A name is not
a number: `with_data_table` is the only way a screen reader user reads a value off the chart.
The same table doubles as the chart's no-JS fallback: with scripting off the canvas never
draws, so the component reveals the table (`@media (scripting: none)`) and collapses the empty
canvas box instead of leaving a container-height hole.

```erb
<%= render Bali::Chart::Component.new(data: @sales, title: t('.weekly_sales')) do |c| %>
  <% c.with_data_table do %>
    <table>
      <caption><%= t('.weekly_sales') %></caption>
      <thead><tr><th scope="col"><%= t('.day') %></th><th scope="col"><%= t('.sales') %></th></tr></thead>
      <tbody>
        <% @sales.each do |day, total| %>
          <tr><th scope="row"><%= day %></th><td><%= total %></td></tr>
        <% end %>
      </tbody>
    </table>
  <% end %>
<% end %>
```

#### CommentThread

A list of comments — avatar, author, time, body and actions — and the form that adds to it.

```erb
<%= render Bali::CommentThread::Component.new(id: dom_id(story, :comments_list),
                                              empty_text: t('.empty')) do |thread| %>
  <% story.comments.each do |comment| %>
    <% thread.with_comment(id: dom_id(comment), author: comment.user.name,
                           timestamp: comment.created_at) do |c| %>
      <%= markdown(comment.body) %>
      <% c.with_action { button_to 'Delete', [story, comment], method: :delete } if policy(comment).destroy? %>
    <% end %>
  <% end %>
  <% thread.with_form { render 'comments/form', story: } %>
<% end %>
```

**`Bali::CommentThread::Component`**

- `id` - DOM id of the `<ul>`, and the target of the host's streams (required)
- `empty_text` - What the list says while it holds no comment (default: from the locale files)
- `form_position` - `:bottom` or `:top`: where the `form` slot sits (default: `:bottom`)
- `**options` - HTML attributes for the wrapper around the form and the list
- `with_comment(**)` slot - One `Comment` below, built in place
- `with_form` slot - The form; its fields, its route and its reset are the host's

Whatever the block outputs also lands in the list, after the `with_comment` items. That is
the way in for a host whose stream renders a partial: the page renders that same partial
(`render partial: 'comments/comment', collection: @comments`) instead of `with_comment`.

**The empty state never needs replacing.** It is an item of the list that shows only while
it is the list's sole child, so the first comment and the last one come and go with the same
streams as any other:

```ruby
turbo_stream.prepend dom_id(story, :comments_list), partial: 'comments/comment', locals: { comment: }
turbo_stream.remove dom_id(comment)
```

**`Bali::CommentThread::Comment::Component`** — one comment, renderable on its own for a
stream.

- `author` - The commenter's name; the avatar derives its initials and colour from it
- `timestamp` - When it was written
- `relative` - `true` shows the distance ("5 minutes ago", `Bali::Timeago`) with the
  `I18n.l(format: :short)` date in its tooltip; `false` shows that date itself (default: `true`)
- `**options` - HTML attributes for the `<li>`: `id:` is what a `remove` stream targets
- `with_action` slot - One per action (delete, …), beside the author

The body is the block, rendered as given: escaping, Markdown and sanitising are the host's.
The avatar is hidden from screen readers, because the name is printed beside it.

#### DataTable

Complete data table wrapper with filters, quick search, summary, and pagination. Integrates with `Bali::FilterForm` — when a `filter_form` is given, `with_filters_panel` auto-configures attributes, filter groups, and search.

The component owns three bands: a **bare** toolbar (identical in every display mode), the **content**, and a footer (summary + pagination). The surface travels with the content slot and the footer travels with the surface — inside the table's card, under the table; bare under a grid — so the host does **not** wrap the DataTable in `Bali::Card`.

The canonical composition — the seven toolbar control families, row selection and
pagination — is the `Complete` scenario of the DataTable preview, and the same body inside
a page is `bali/index_page/complete`. Copy one of those rather than assembling from the
option list below.

```erb
<%= render Bali::DataTable::Component.new(filter_form: @filter_form, url: movies_path, pagy: @pagy) do |dt| %>
  <% dt.with_filters_panel(search: { placeholder: 'Search movies...' }) %>
  <% dt.with_table do %>
    <%= render Bali::Table::Component.new(form: @filter_form) do |t| %>
      <% t.with_header(name: 'Name', sort: :name) %>
      ...
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `url` - Base URL for filtering/sorting links (required). It is also the base for the **page**
  links, but only when the `pagy` cannot build its own — that is, when it was not created by
  the `pagy()` helper and so carries no request. With the helper (the normal case) Pagy keeps
  building them from the real request, which is what preserves an applied filter across a page
  change; `url:` is a filtering base and does not carry the query string, so letting it win
  would drop that filter. When it *is* used, the listing composes it the way the view switch and
  "Group by" do: `url` plus the current query string, minus the one-shot params.
- `filter_form` - `Bali::FilterForm` instance for Ransack integration (default: nil)
- `pagy` - Pagy object for pagination (default: nil)
- `show_summary` - Show record summary (default: true when pagy present). Suppressed either way when there are no results — a "Showing 0-0 of 0" line under an empty table tells nobody anything.
- `summary_position` - `:top` or `:bottom` (default: `:bottom`). At the bottom it is the left half of a [`PaginationFooter`](#paginationfooter), which the DataTable renders rather than duplicating.
- `item_name` - Item name used in the summary text (default: `bali_view.pagination.default_item_name`)
- `table_class` - CSS class for the content scroll wrapper (default: `"overflow-x-auto"`)
- `display_mode` - Display mode requested by the host, typically `params[:view]`. It does
  **not** select a slot — there is only one content band, and the host chooses what to
  declare, reading the already-validated value from `dt.display_mode` (see
  `with_view_switch`). Omitted, it falls back to `params[<view_param>]` and then to the
  first declared view, so a switch still works if you forget to wire it; pass it explicitly
  when the mode does not come from the URL.
- `view_param` - URL param that carries the view (default: `:view`)
- `id` - Listing identity: the container id, the column selector's `querySelector` target
  (`#<id> table`) and the localStorage key of its columns (`bali:columns:<id>`) — one name
  for everything the listing persists. Resolved in this order: explicit `id:`, then
  `filter_form.storage_id`, then a random hex. The value is sanitized into a valid CSS
  identifier (case preserved). With the random hex the id cannot survive the next render,
  so **column persistence turns itself off** rather than writing a key nothing can read
  back. `with_column_selector` and `with_saved_views` take no `table_id:` — they read this.
  What that key *holds* is described under [Column memory and saved views](#column-memory-and-saved-views).
  The key's **name** never changes; the value inside it is versioned.

If the host replaces the listing over Turbo Streams, target the **resolved** id — not the raw
`storage_id`, which is not the same string whenever sanitizing changes it (`'admin/movies'` →
`admin-movies`). Turbo looks the target up with `getElementById`, so a miss replaces nothing
and reports nothing:

```erb
<%= turbo_stream.replace Bali::DataTable::ListingIdentity.for(@filter_form) do %>
  <%= render 'listing' %>
<% end %>
```

`Bali::DataTable::ListingIdentity.for` accepts the form (or a raw value) and applies exactly
the rule the component applies.

**That recipe is only correct from a request that already carries the listing's state.** It
re-renders the listing from `params`, so it needs the grouping, the filters and the sort the
page had. `index` has them. A form submitted from inside a `Modal` or `Drawer` does not: the
controller posts to the **form's** action with `fetch`, adding only `layout=false`, so
`request.query_parameters` is `{"layout" => "false"}` and nothing else. Re-rendering from
there answers 200 with an ungrouped, unfiltered listing, and writes that single param into the
toolbar's links and into every ransack `sort_link` on the way out. Nothing raises.

From an overlay, ask Turbo to revisit the page instead — the browser's URL is the one that
still has the state:

```erb
<%# create.turbo_stream.erb, answering a form inside a Drawer %>
<%= turbo_stream.refresh(method: :morph, scroll: :preserve) %>
```

The controller renders no listing at all on that branch; `index` rebuilds it from the real
URL. `method: :morph` keeps scroll and focus instead of repainting the page, and the overlay
still closes, because closing is what the stream response itself triggers.

One thing to know before relying on it: Turbo drops a refresh whose `X-Turbo-Request-Id` it
has seen recently (`isRecentRequest`). `Modal`/`Drawer` submit through plain `fetch`, not
`Turbo.fetch`, so they never send that header and the refresh always fires. A host that
submits the same form through `Turbo.fetch`, or from inside a `turbo-frame`, has to send the
listing's params along and go back to the `replace` above.

**Content slot.** There is exactly ONE content band, and it decides its own surface:

| Slot | Surface | Scroll wrapper |
|------|---------|----------------|
| `with_table` | yes (a table needs a background of its own) | yes |
| `with_grid` | no (the cards *are* the surface) | no |
| `with_content(surface:, scroll:)` | `surface:` (default `true`) | `scroll:` (default `false`) |

`with_table` and `with_grid` are sugar over `with_content`. Extra keywords go straight to
the `Bali::Card` surface (`style:`, `class:`, `shadow:`, `body_class:`); the footer sits inside
that card too, so its `id:` and `body_class:` reach the footer as well. Content that brings
its own chrome — a calendar, a map — passes `surface: false`, and the footer goes bare under it.

Declaring two content slots raises `Bali::DataTable::Component::DuplicateContent`: to
alternate between modes, pick which one you declare with an `if` on `dt.display_mode`.

```erb
<% if dt.display_mode == :grid %>
  <% dt.with_grid do %>...<% end %>
<% else %>
  <% dt.with_table do %>...<% end %>
<% end %>
```

**View switch.** `with_view_switch` puts a `Bali::ViewSwitch` in the toolbar. Unlike the
standalone component, each view declares a `value:` — the DataTable builds the href itself,
merging the current query string so filters, sorting, grouping and the applied
`saved_view` survive the mode change (`page` is dropped, so switching returns to page one).
`href:` is still accepted per view, for a mode that lives on another route.

```erb
<%= render Bali::DataTable::Component.new(
      url: movies_path, filter_form: @filter_form, pagy: @pagy,
      display_mode: params[:view]) do |dt| %>
  <% dt.with_view_switch do |switch| %>
    <% switch.with_view(name: 'Table', icon: 'list', value: :table) %>
    <% switch.with_view(name: 'Cards', icon: 'grid', value: :grid) %>
  <% end %>

  <% if dt.display_mode == :grid %>
    <% dt.with_grid do %>...<% end %>
  <% else %>
    <% dt.with_table do %>...<% end %>
  <% end %>
<% end %>
```

`dt.display_mode` is the value **validated against the declared views**: an unknown
`?view=` falls back to the first declared view instead of leaving the listing empty, so a
raw URL param never reaches the content unchecked. Declare the switch before reading it.
`aria_label:`, `size:`, `icon_only:` and any HTML attribute pass through to
`Bali::ViewSwitch` (the DataTable defaults it to `icon_only: :responsive`).

Passing `display_mode:` also makes the view travel as a hidden field on the filter forms,
so applying a filter or a search from the cards view does not drop the user back into the
table. A filter submit rebuilds the URL from `url:` — which hosts pass without a query
string — so anything that must survive it has to be an explicit hidden field; the active
`group_by` travels the same way.

**Toolbar layout.** The row reads left to right as
`search + filters · group by · columns ￨ saved views · persistence` and, pinned to the far
right, the view switch. The left side is the **state of the listing and how it is
remembered**, the right side is **how it is displayed** — the display mode is not part of a
saved view's payload, which is why the view switch is the only thing on that side. The
vertical rule between `columns` and `saved views` marks the boundary between the two left
subgroups; it is rendered only when both sides have content and hidden below the breakpoint
(see below).

Four home groups back this: `left` (filters, group by, columns), `memory` (saved views,
the filter-persistence bookmark), `host` (your `toolbar_buttons`) and `right` (the view
switch, alone). Host buttons get their own group precisely so the view switch stays pinned
to the edge: inside `right` the JS orders by priority and they landed to its right. A
listing without a view switch pins the `host` group to the edge instead.
Export is NOT a toolbar control — it lives in the page's `⋯` menu, see
[Secondary page actions](#secondary-page-actions-and-export). Nor is the page's primary action
("New census"): `with_toolbar_button` is the first thing the row folds into the `⋯`, on every
phone, while the page's `with_action` stays in view at any width.

**SimpleFilters on a phone.** The row of simple filters wraps at every width, so on a phone each
control sits on a line of its own when it has to: none is cut at the edge.

**Keyboard.** Group by, columns and saved views are each a [`Bali::Dropdown`](#dropdown), so
the row has one keyboard: Tab reaches a trigger without opening it, a click, Enter, Space or
`↓` open it, and Escape closes it and gives the focus back. In the columns menu the arrows
walk the checkboxes. They are CSS dropdowns, not `popover:` ones: like the `⋯`, an ancestor of
the toolbar with `overflow` (a drawer, a card with `overflow-hidden`) clips their panels.

**When the row does not fit.** The toolbar measures its row and folds secondary controls
into a `⋯` menu, lowest priority first, until the row fits, and unfolds them when there is
room again; below `sm` (640px) it folds every collapsible control without measuring. The
nodes are **moved**, never duplicated: two copies of the column selector would be two
Stimulus controllers driving one table. Survival order lives in `OVERFLOW_PRIORITIES` —
search/filters stay in the row; group by, columns, saved views, the persistence bookmark and
host `toolbar_buttons` collapse; and the view switch collapses only below `sm`
(`NARROW_OVERFLOW_THRESHOLD`), first in the `⋯`, so on a phone the search has the row to
itself. Three consequences worth knowing:

- **The order inside a group** is defined by `OVERFLOW_PRIORITIES`, not by the template:
  each control goes back to its place by descending priority, which is what lets the
  controller be stateless across Turbo reconnects. **The order of the groups** is the
  template's. The numbers descend in reading order, so the `⋯` lists the collapsed controls
  in the same order the row does — except the view switch, last in the row and first in the
  phone's `⋯`.
- The separator is not a control: it carries no priority and is not an `item`, so it can
  never travel into the `⋯`. The controller only hides it — when a collapse empties either
  of the two groups it flanks, and by CSS (`max-sm:hidden`) when the bundle has not loaded.
  An empty group is hidden too, so it does not keep stealing the row's `gap`.
- The `⋯` is a server-side decision (it is not rendered when nothing is collapsible), so a
  host that adds or removes `toolbar_buttons` from JavaScript after render can leave the
  gate stale. The controller hides an empty `⋯`, but it cannot create one.

Anything placed in a collapsible slot (`with_toolbar_button` is arbitrary host content)
must therefore:

1. have an **idempotent `connect()`** — moving a node fires `disconnect()` then `connect()`;
2. carry **no `data-turbo-permanent`**;
3. keep its label readable inside the menu — mark a label that hides on mobile with the
   `toolbar-control-label` class, or, for a `Bali::Button`/`Bali::Link`, pass
   `responsive: false` (their responsive mode hides the label below `sm`, which inside the
   `⋯` leaves an anonymous icon).

**Row selection and bulk actions**

```erb
<%= render Bali::DataTable::Component.new(url: movies_path, filter_form: @filter_form) do |dt| %>
  <% dt.with_bulk_actions do |bulk| %>
    <% bulk.with_action(label: 'Mark as done', href: bulk_actions_path(bulk_action: 'mark_done'), variant: :success) %>
    <% bulk.with_action(label: 'Delete', href: bulk_actions_path(bulk_action: 'delete'), variant: :error) %>
  <% end %>

  <% dt.with_table do %>
    <%= render Bali::Table::Component.new(form: @filter_form, selectable: true) do |t| %>
      <% @movies.each do |movie| %>
        <% t.with_row(record_id: movie.id, select_label: movie.name) do %>...<% end %>
      <% end %>
    <% end %>
  <% end %>
<% end %>
```

Pass `select_label:` on every selectable row: without it all the checkboxes share the label
"Select row", and in a screen reader's form-controls rotor a 25-row page is 25 identical
entries.

`with_bulk_actions` renders a `Bali::BulkActions(variant: :toolbar)` contextual row that
**replaces the toolbar** while a selection exists and restores it when it is cleared. The
`bulk-actions` Stimulus controller goes on the DataTable container, so the bar and the
table rows share one scope. Each action is its own form carrying `selected_ids` (a JSON
array injected by the controller); a parameter of your own goes in the action's
`with_control` slot, or in its query string. When the DataTable has a `pagy`, the bar also
offers to act on the whole filtered result and re-emits the `filter_form`'s `q[...]` so the
server can rebuild the same scope — see [BulkActions](#bulkactions).

##### Column memory and saved views

A listing remembers its columns in two different places, and they answer the question "should
this column be visible?" differently **on purpose**. Adding a column to a listing that is
already in production is the case where the difference shows, so it is worth knowing which is
which before a user asks.

| | Column selector memory | Saved view |
|---|---|---|
| Where | `localStorage`, key `bali:columns:<id>` | `bali_saved_views.payload["columns"]`, in your database |
| Scope | this browser, this device | the view, for whoever applies it |
| What it records | the columns the user **switched**, against the `visible:` defaults in force at the time | the columns the view **shows** |
| A column it never saw | inherits the `visible:` default the host declares **today** | stays hidden |
| A column the user never switched | inherits the `visible:` default the host declares **today** | stays as the view recorded it |

The selector's memory is **implicit**: nobody asked for it, the user just switched a column
off. So it only claims what it can prove, and proof is a **difference**: it records the state
it left on screen *and* the `visible:` defaults the server had declared, and a column only
counts as the user's doing when the two disagree. "The user hid column 3, which the host was
showing" is a claim; "column 5 was off, and the host had it off too" is not — that one goes
back to the host on every load. A column that was not on screen at all is not recorded either.

Both halves of that matter. The first is #1144: a column added later is born with whatever
`with_column(visible:)` says, which is what the host wanted for a first-time visitor. The
second is the same bug one size smaller: if the memory wrote down every `visible: false` the
host declared as though the user had chosen it, then flipping that column to `visible: true`
later would never reach anyone who had loaded the page before.

A saved view is the opposite: an **explicit**, named choice ("these five columns"). It keeps
recording visible columns, so applying it shows exactly the five it recorded, and a column
added afterwards is not one of them. Re-save the view (or create a new one) to take the new
column in. This is also why the payload format did not change — still a list of visible
columns, named by key when the columns have one: those rows are already written in your
database, and flipping their meaning would silently rewrite every saved view.

Consequences worth spelling out:

- Without keys, column identity is the **position** of the `<th>`, in both places. Adding a
  column at the end is safe; inserting one in the middle, or reordering them, shifts every
  preference by one. **Give each column a `key:`** and both places name it by key instead:

  ```erb
  <% dt.with_column_selector do |cs| %>
    <% cs.with_column(index: 0, label: t(".name"), key: :name) %>
    <% cs.with_column(index: 1, label: t(".region"), key: :region) %>  <%# inserted later %>
    <% cs.with_column(index: 2, label: t(".status"), key: :status) %>
  <% end %>
  ```

  `index:` still says where the column is in the table; the key is what the memory and the
  views remember. A key starts with a letter or `_` and holds letters, digits, `_` or `-`
  (64 at most); anything else raises, and so does a key used twice.

  What was saved before the keys can only mean positions. The device memory is read by
  position once and rewritten by key on that same load. **A saved view is read by position
  for as long as it exists**, so the release that adds the keys migrates the views, while the
  layout is still the one they were saved against — and the column is inserted in a later
  release:

  ```ruby
  # Data migration, in the release that adds `key:` — keys in column order.
  KEYS = %w[name status amount created_at].freeze

  Bali::SavedView.where(storage_id: "affiliations_index").find_each do |view|
    columns = view.payload["columns"]
    next unless columns.is_a?(Array) && columns.none?(String)

    view.update!(payload: view.payload.merge("columns" => columns.map { |i| KEYS[i.to_i] || i }))
  end
  ```

  A user who did not open the listing between the two releases still has a positional device
  memory, read once against the new layout.
- Without keys, a `selectable:` table's checkbox column is a real `<th>` that occupies index
  0, so a listing whose selection column depends on the user's role has two different column
  layouts under one name — give each layout its own `id:`.
- The device memory is per browser. Clearing it for one user is `localStorage.removeItem`;
  clearing it for everyone means changing the listing's `id:`, which also changes the
  container id the host's Turbo Stream targets. There is no "reset columns" button.

Upgrading from 3.4.0 or earlier: values written by those releases are a bare array of visible
indices. They are read, translated and rewritten in place on the next load **in table mode** —
a listing sitting in cards or calendar mode has no selector on screen, so nothing rewrites its
key until someone switches back to the table. See the CHANGELOG entry for #1144 for exactly
what survives the translation.

Slots: `with_filters_panel`, `with_simple_filters`, `with_content` (`with_table` / `with_grid`), `with_summary`, `with_toolbar_button`, `with_view_switch`, `with_saved_views`, `with_column_selector`, `with_bulk_actions`, `with_custom_pagy_nav`.

Export is not one of them: `page.with_export` on the surrounding page component puts it in
the page's `⋯` — see [Secondary page actions](#secondary-page-actions-and-export).

#### DescriptionList

A set of label/value pairs laid out in the component's own responsive grid — the middle ground between `LabelValue` (one pair you place yourself) and `PropertiesTable` (one set read as a table). Renders one `<dl>` whose items are `<div><dt/><dd/></div>` cells, with `dt`/`dd` reusing LabelValue's typography.

```erb
<%= render Bali::DescriptionList::Component.new(columns: 2) do |c| %>
  <% c.with_item(label: 'Name', value: 'Juan Perez') %>
  <% c.with_item(label: 'Email', value: 'juan@example.com') %>
  <% c.with_item(label: 'Status') do %>
    <%= render Bali::Tag::Component.new(text: 'Active', color: :success) %>
  <% end %>
<% end %>
```

**Options:**
- `columns` - Grid columns: `1`, `2`, or `3`; `2` and `3` collapse to one column on small screens (default: 2)
- `layout` - `:stacked` (label above value) or `:horizontal` (label and value side by side inside each cell) (default: :stacked)
- `**options` - Additional HTML attributes for the `<dl>`

**Slots:** `with_item(label:, value:)` — items accept block content instead of `value:` for rich values (a `Tag`, a link, any HTML), and pass extra HTML attributes through to the item's `<div>`.

**LabelValue, DescriptionList, or PropertiesTable?** They render the same information and read differently.

| | LabelValue | DescriptionList | PropertiesTable |
|---|---|---|---|
| Markup | one `<dl>` per pair | one `<dl>`, a grid cell per pair | one `<table>`, `<th scope="row">` per row |
| Layout | you place each pair — a grid cell, a card, a column | its own responsive grid | rows, stacked, zebra-striped |
| Screen reader | a run of them is a run of separate one-pair lists | one list announced once | one set, with table navigation and a row count |

Use `PropertiesTable` when the pairs form **one set read top to bottom**, which is most detail
pages. Use `DescriptionList` when the pairs form one set but want **a grid, not table rows** —
the dense header block of a show page, a two-column details card. Use `LabelValue` for a pair
that stands on its own, or when each pair needs its own placement in a layout neither grid can
express.

None of the three is the right call for a **grid of figures** — a metric snapshot, a financial
summary — where the number is the content and the label is its caption. That is
`StatCard` with `surface: :cell`; see [Card or cell?](#card-or-cell) under StatCard.

#### BpmnEditor

BPMN 2.0 diagrams with lanes, drawn and edited in a React Flow island built like the Gantt.
The component knows BPMN; the app knows its business. It takes one document
(`Bali::BpmnEditor::Data`), saves the **whole** document back to `urls[:save]` with its version
(200 / 409 / 422), checks modelling rules (R01–R26 and B01–B13, configurable) and reaches the app
through drawers, remote searches and the `bali-bpmn:*` events. Without `editable:` or without
`urls[:save]` it is a viewer. **It needs JavaScript.**

```erb
<%= render Bali::BpmnEditor::Component.new(
  data: FlowDiagram.new(@flow).to_h,       # the contract — see Bali::BpmnEditor::Data
  editable: policy(@flow).edit_diagram?,
  palette: :analytic,                      # :descriptive (default), :analytic, :full, or a Hash
  rules: { disabled: %i[R17], options: { min_lanes: 2 } },
  urls: { save: flow_diagram_path(@flow), diagram: flow_diagram_path(@flow),
          finalize: flow_finalization_path(@flow) },
  id: dom_id(@flow, :bpmn)) %>
```

Everything else — installation, the data and save contracts, the palette and legend options,
the rule catalogue, field schemas, the extension points and the events — is in
[docs/api/bpmn-editor.md](../api/bpmn-editor.md).

#### Gantt

Timeline of scheduled work: groups (one nesting level), items (sub-items, milestones as
diamonds), dependencies and a server-computed critical path, all described by one frozen data
contract (`Bali::Gantt::Data`). **One renderer:** the React Flow island — drag to move,
resize to change duration, draw dependencies, plus zoom, search, filtering, the column
selector, colour-by, the minimap and fullscreen. A read-only board is the same island with
no `urls:` and `editable`/`manageable` left false. The server-rendered `:static` renderer
was removed in #970; the component always mounts the island, and the skeleton it renders
inside the mount is the loading state (React retires it from inside its first commit, so no
frame shows an empty box). **It needs JavaScript** — a `<noscript>` notice inside the mount
says so.

```erb
<%= render Bali::Gantt::Component.new(
  data: gantt.to_h,                 # the contract — see Bali::Gantt::Data
  zoom: params[:gantt_zoom],        # :auto/:day/:week/:month; :auto resolves server-side
  statuses: gantt.statuses,         # [{ value:, label:, color: }]
  catalogs: gantt.catalogs,
  editable: true, manageable: true, # a viewer passes neither, and no urls
  urls: { patch: schedule_path(project), schedule: schedule_path(project),
          dependencies: dependencies_path(project) },
  id: dom_id(project, :gantt)       # also the broadcast target
) %>
```

**Options:**
- `data` - The Gantt document: `{ window (optional), groups: [], items: [], dependencies: [], critical_ids: [] }`; contract, renames and validation rules documented in `Bali::Gantt::Data`
- `zoom` / `zoom_param` - Zoom level (`:auto` default, resolved server-side against the window so the island does not rescale on mount) and the namespaced query param it persists into (default: `gantt_zoom`)
- `statuses` - Status catalog `[{ value:, label:, color: }]` — `color` is a daisyUI variable name (`'--color-info'`) or `nil` for neutral
- `catalogs` / `i18n` / `editable` / `manageable` / `urls` / `date_locale` - Island catalogs (`{ statuses:, priorities: }`, defaults to `statuses`), its string table (defaults to `Bali::Gantt::Translations.island`), what the visitor may do, the endpoints (`patch:`, `dependencies:`, `schedule:`, `item_template:`, `new_group:`, `new_item:` — an unknown key raises) and the date-fns locale
- Removed in #970 and refused by name: `mode`, `fallback`, `limit`, `zoom_links`, `group_label`, `color_by`

**The island (npm):** `bali-view-components/gantt` exports `GanttController` (a
`ReactIslandController` subclass — see `docs/api/react-island.md`); `/gantt-entry` is the
dedicated bundler entry (registers on `window.Stimulus`, emits the island CSS) and
`/gantt-loader` lazy-loads it on first sight of `data-controller="gantt"`. Optional peers:
`react`, `react-dom`, `@xyflow/react >= 12`, `date-fns`, `@rails/request.js`. The controller's
values mirror the props: `data`, `catalogs` (`{ statuses:, priorities: }`), `i18n`
(`Bali::Gantt::Translations.island`), `editable`/`manageable`, `patchUrl`/`dependenciesUrl`/
`scheduleUrl`, `itemUrlTemplate`, `newGroupUrl`/`newItemUrl`, `zoomParam`, `dateLocale`. The
mutation contract (PATCH item / POST-DELETE dependency → always the complete document; 422
`{errors}` → rollback; 404 → re-GET) has an executable reference in the dummy's
`Admin::Projects::SchedulesController`, and the Lookbook previews `bali/gantt/default` /
`editable` / `stress` / `empty` exercise the island end to end.

**Full API, including the mutation and broadcast contracts a host implements:**
`docs/api/gantt.md`.

#### Heatmap

Grid visualization that shows magnitude as color intensity across two dimensions, e.g. activity by day and hour.

```erb
<%= render Bali::Heatmap::Component.new(
  data: {
    Mon: { 9 => 5, 10 => 8, 11 => 3 },
    Tue: { 9 => 3, 10 => 6, 11 => 9 }
  },
  color: :primary
) do |c| %>
  <% c.with_x_axis_title('Days') %>
  <% c.with_y_axis_title('Hours') %>
  <% c.with_hovercard_title('Clicks by hour of day') %>
  <% c.with_legend_title('Clicks') %>
<% end %>
```

**Options:**
- `data` - Hash of `{ x_label => { y_label => value } }` (required)
- `color` - Semantic name (`:neutral :primary :secondary :accent :info :success :warning :error :ghost`). The ramp is built from the DaisyUI theme variable, so it repaints when the theme changes; in v2 these were hardcoded hex and `:primary` was indigo whatever the theme said (default: `:primary`)
- `custom_color` - Hex base colour for the ramp; does not follow the theme. In v2 a hex went in `color:` (default: nil)
- `cell_size` - Cell size in pixels (default: 28)
- `responsive` - Stretch to fill container width (default: true)

Slots: `with_x_axis_title`, `with_y_axis_title`, `with_legend_title`, `with_hovercard_title`.

The value lived only in the hover card through v2, which put every number behind a mouse. The
axis labels are `<th scope="col">` (x, at the foot) and `<th scope="row">` (y), so both axes
reach each cell as headers, and each cell carries its value as `sr-only` text — a coloured
cell with no text is an empty cell to a screen reader. Nothing moved visually.

#### Icon

Renders an icon by name, resolving Lucide icons first (1,600+ available), then kept brand/regional icons, then legacy Bali icons.

```erb
<%= render Bali::Icon::Component.new('check', size: :large) %>
<%= render Bali::Icon::Component.new('check', class: 'size-5') %>
<%= render Bali::Icon::Component.new('alert', class: 'text-soft-error') %>
```

**Options:**
- `name` - Icon name: Bali name, Lucide name, or kept brand/regional icon (required, positional)
- `tag_name` - Wrapper HTML tag (default: `:span`)
- `size` - `:small`, `:medium`, `:large`, or an integer in pixels (default: nil, renders at 16px);
  any other key warns through `Bali.deprecator`, renders at 16px and raises in 4.0. A size
  utility in `class:` (`size-5`, `w-5 h-5`) sizes the icon too, and wins over `size:`. A
  responsive or state variant needs a base size, `size-4 md:size-6`: with `md:size-6` alone, a
  custom or kept SVG with no width/height attributes measured 0×0 below the breakpoint
- `**options` - Additional HTML attributes (e.g. `class`). A display utility in `class:`
  (`hidden`, `inline-block`) applies

#### InfoLevel

> **Deprecated in v3, removed in 4.0.** Each item is a stat card with a third design of its
> own; the one that stays is [StatCard](#statcard), which is also what
> `DashboardPage#with_stat` renders since v3. For a row of figures, a grid of StatCard.

Horizontal row of heading/title stat items, useful for profile counts or summary metrics.

```erb
<%= render Bali::InfoLevel::Component.new(align: :center) do |c| %>
  <% c.with_item do |i| %>
    <% i.with_heading('Posts') %>
    <% i.with_title('128') %>
  <% end %>
  <% c.with_item do |i| %>
    <% i.with_heading('Followers') %>
    <% i.with_title('12.3K') %>
  <% end %>
<% end %>
```

**Options:**
- `align` - Item alignment: `:start`, `:center`, `:end`, `:between` (default: `:center`)
- `**options` - Additional HTML attributes

Slots: `with_item` (each item takes `with_heading` and `with_title`, as text or block).

#### LabelValue

Displays a small bold label above its value — a common pattern on show pages. Renders as a single-pair `<dl>`: `<dt>` for the label, `<dd>` for the value.

```erb
<%= render Bali::LabelValue::Component.new(label: 'Name', value: 'Juan Perez') %>

<%# Block content is used when value: is nil %>
<%= render Bali::LabelValue::Component.new(label: 'URL') do %>
  <a href="#" class="link link-primary">Download link</a>
<% end %>
```

**Options:**
- `label` - Label text shown above the value (required)
- `value` - Value to display; when nil, block content is rendered instead (default: nil)
- `**options` - Additional HTML attributes

**LabelValue, DescriptionList, or PropertiesTable?** LabelValue is the right call for a pair
that stands on its own, or when each pair needs its own placement in a layout — every instance
is its own one-pair list, so a run of them is a run of lists, not one set. When the pairs form
one set, reach for `DescriptionList` (its own grid) or `PropertiesTable` (table rows) — the
full comparison lives under [DescriptionList](#descriptionlist).

It was a `<div>` holding a `<label>` through v2. A `<label>` with no control to point at
labels nothing: the text and the value beside it were two unrelated nodes in the
accessibility tree.

#### Legend

The key to a colour code — the states of a listing, the pins of a map: a dot, an optional icon
and a label per colour, wrapping in a row. The card around it, if there is one, is the host's.

```erb
<%= render Bali::Legend::Component.new(title: t('.states')) do |legend| %>
  <% legend.with_item(label: t('.current'), color: :success, icon: 'circle-check',
                      description: t('.current_help')) %>
  <% legend.with_item(label: t('.draft'), color: :ghost, icon: 'file-pen') %>
<% end %>

<%# A hex for a code that does not follow the theme, e.g. map pins %>
<%= render Bali::Legend::Component.new(aria_label: t('.location_types')) do |legend| %>
  <% legend.with_item(label: t('.office'), custom_color: '#7C3AED') %>
<% end %>
```

**Options:**
- `title` - shown before the entries; it is also the list's accessible name (`aria-labelledby`)
- `aria_label` - the list's name when there is no title (default: "Legend", `bali_view.legend.label`)
- `**options` - HTML attributes for the root `<div>`

**`with_item`:**
- `label` - what the colour means (required)
- `color` / `custom_color` - a semantic name or a hex, as in [Colors](#colors); one of the two is
  required, and `custom_color:` wins
- `icon` - an icon after the dot, in the colour's ink: `text-soft-<color>`, or for a hex the mix
  described under [Colors](#colors)
- `description` - a longer explanation: the label becomes the trigger of a `Bali::Tooltip`,
  underlined with dots and reachable with Tab, and no icon is added; blank leaves a plain label
- `**options` - HTML attributes for the `<li>`

The dot paints the same value `Bali::Color.css` returns, so a host that paints its own marks
through `Bali::Color` gets the identical colour in the legend. `:ghost` is the one exception, and
the one place a Legend tells it apart from `:neutral`: it paints muted, the dot at 55% of
`base-content` and the icon at `/60`, like the rows of a state with no colour of its own (a draft).
The entries are a `<ul role="list">`; dots and icons are hidden from assistive tech, so each entry
reads as its label.

#### List

Vertical list of rows (DaisyUI `list`) where each item has a title, subtitle, optional actions, and extra content.

```erb
<%= render Bali::List::Component.new do |c| %>
  <% c.with_item do |i| %>
    <% i.with_title('First item') %>
    <% i.with_subtitle('Description of the first item') %>
    <% i.with_action do %>
      <%= render Bali::Button::Component.new(name: 'Delete', variant: :error, size: :sm, icon: 'trash-2') %>
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `borderless` - Remove the outer border and rounded box (default: false)
- `**options` - Additional HTML attributes

Slots: `with_item` (each item takes `with_title`, `with_subtitle`, and repeatable `with_action`; extra block content renders in the middle column).

#### LocationsMap

Interactive Google Map with location markers, optional info views, clustering, and linked location cards. Requires a Google Maps JavaScript API key in `Bali.google_maps.api_key`, which falls back to the `GOOGLE_MAPS_KEY` environment variable, and renders nothing without one; `google_maps_meta_tags` in the layout's `<head>` gives it a map ID. The map is in the language of the `<html lang>`. The page can move the markers after connect through `data-locations-map-locations-value` ([External Services](external-services.md#moving-the-markers)).

```erb
<%= render Bali::LocationsMap::Component.new(zoom: 12, clustered: false) do |c| %>
  <% c.with_location(latitude: 32.5253, longitude: -117.0166) %>
  <% c.with_location(latitude: 32.5284, longitude: -117.0197, color: 'green') %>
  <% c.with_location(latitude: 32.5162, longitude: -117.0129) do |location| %>
    <% location.with_info_view { tag.p('This is an info view') } %>
  <% end %>
  <% c.with_card(latitude: 32.5253, longitude: -117.0166) { tag.p('Card 1') } %>
<% end %>
```

**Options:**
- `center_latitude` - Map center latitude (default: 32.5036383, Tijuana)
- `center_longitude` - Map center longitude (default: -117.0308968)
- `zoom` - Initial map zoom level (default: 12)
- `clustered` - Enable marker clustering (default: false)
- `map_class` - Classes for the map, 450px tall by default (`map_class: "h-56"`)

**Slots:** `with_location` (markers, support `color`, `label`, `icon_url`, and a nested `with_info_view`), `with_card` (cards rendered beside the map that highlight when their marker is clicked).

#### PropertiesTable

Displays key-value pairs in a zebra-striped table — useful for showing object attributes on detail pages.

```erb
<%= render Bali::PropertiesTable::Component.new do |c| %>
  <% c.with_property(label: 'Name', value: 'John Doe') %>
  <% c.with_property(label: 'Email', value: 'john@example.com') %>
  <% c.with_property(label: 'Member Since', value: 'January 2024') %>
<% end %>
```

**Options:**
- `**options` - Additional HTML attributes for the table (e.g. `class`)

**Slots:** `with_property(label:, value:)` — properties also accept block content for rich values like tags or links.

Prefer this over `LabelValue` or `DescriptionList` when the pairs form one set read top to bottom — the comparison of the three lives under [DescriptionList](#descriptionlist).

#### QrCode

A QR code generated server-side and rendered as inline SVG — no JavaScript, no image request, nothing to serve.

It needs the [`rqrcode`](https://github.com/whomwah/rqrcode) gem, which Bali deliberately does **not** depend on: most apps never render a QR code and would carry the gem for nothing. Add it to the host's Gemfile:

```ruby
gem 'rqrcode', '~> 3.1'
```

Without it the first render raises `Bali::QrCode::Component::MissingDependency` — a `LoadError` subclass whose message repeats that line, so an app that forgets is told what to add rather than left with `cannot load such file`.

```erb
<%= render Bali::QrCode::Component.new(payload: movie_url(@movie)) %>

<%# TOTP enrolment: name it, or the screen reader announces only "QR code" %>
<%= render Bali::QrCode::Component.new(
      payload: @totp.provisioning_uri,
      size: 240,
      level: :q,
      label: t('.scan_with_your_authenticator')
    ) %>
```

**Options:**
- `payload` - What the code encodes — a URL, an `otpauth:` URI, plain text (required)
- `size` - Rendered edge length in pixels (default: 200)
- `level` - Error correction: `:l`, `:m`, `:q`, `:h`. Denser levels survive a dirtier or partly covered surface and make the code bigger for the same payload (default: :m)
- `label` - Accessible name. Defaults to `bali_view.qr_code.label` — "QR code", which says nothing about what scanning it does (default: nil)
- `**options` - Additional HTML attributes for the `svg` element

The code is always black on white and includes the spec's four-module quiet zone. Neither is configurable: a scanner reads dark-on-light, so theme colours would leave the code unreadable under a dark theme — while still looking like a QR code — and one rendered flush against its neighbours is one some scanners never find.

The SVG carries a `viewBox`, so `class: 'w-full h-auto'` overrides `size` where a fluid code is wanted.

#### QrScanner

The other half of [QrCode](#qrcode): a camera viewfinder that decodes QR codes in the browser and announces each one as a DOM event. One app prints the label, another reads it.

It needs the [`qr-scanner`](https://github.com/nimiq/qr-scanner) npm package, an **optional** peer Bali does not bundle — loaded with a dynamic `import()` the first time a scanner connects:

```sh
yarn add qr-scanner
```

Without it the component renders its "unavailable" state and the console names the line to run, rather than failing silently.

```erb
<%= render Bali::QrScanner::Component.new %>

<%# Inside a modal, or anywhere the prompt should follow a deliberate press %>
<%= render Bali::QrScanner::Component.new(autostart: false) %>

<%# Keep reading, front camera, own wording under the viewfinder %>
<%= render Bali::QrScanner::Component.new(
      camera: :user,
      stop_on_scan: false,
      hint: t('.scan_the_label_on_the_box')
    ) %>
```

**Options:**
- `camera` - `:environment` (rear — the one pointed at the thing being scanned) or `:user` (front) (default: :environment)
- `autostart` - Ask for the camera as soon as the component connects. `false` renders an idle state with a button instead (default: true)
- `stop_on_scan` - Release the camera after the first code and show the "scan again" state. `false` keeps reading and keeps emitting (default: true)
- `highlight` - Draw qr-scanner's scan-region frame and code outline over the picture (default: true)
- `hint` - The line under the viewfinder. `false` drops it (default: the localized "Point the camera at the QR code.")
- `**options` - Additional HTML attributes for the container

##### Reading a code

The component decodes and announces; it never decides what a code means. Everything past that is one listener:

```js
document.addEventListener('bali:qr-scanner:scan', ({ detail }) => {
  const input = document.querySelector('#token')
  input.value = detail.value
  input.form.requestSubmit()
})
```

| Event | `detail` |
|---|---|
| `bali:qr-scanner:scan` | `{ value, result }` — `value` is the decoded string; `result` is qr-scanner's own result object, which also carries `cornerPoints` |
| `bali:qr-scanner:error` | `{ state, error }` — `state` is `'denied'` or `'unavailable'`; `error` is what the browser threw |

Both bubble from the component's own element, so a listener can sit on it or on `document`.

##### A camera needs a secure context

`getUserMedia` is only exposed over **https, or http on `localhost`**. On any other host over plain http the browser exposes no camera at all — and it arrives looking exactly like a device that has none, which is why the controller says so in the console rather than leaving you to check the hardware. Testing from a phone against a dev machine means https or a tunnel; the IP address on your LAN will not do.

##### The states

Six, and every one of them is in the document from the first render — the controller shows one by taking `hidden` off it. A host restyles `denied` from a stylesheet, and a test asserts on visibility rather than on text that was never there.

| State | When |
|---|---|
| `idle` | `autostart: false`, before the button is pressed |
| `requesting` | The permission prompt is up |
| `scanning` | The camera is live. The only state with no panel — the picture is the state |
| `scanned` | A code was read and `stop_on_scan` released the camera |
| `denied` | The visitor, or a policy, refused |
| `unavailable` | No camera, one another application is holding, or no secure context |

The current one is on the container as `data-qr-scanner-state`, so `.qr-scanner-component[data-qr-scanner-state="scanning"]` is a selector a host can hang its own rules on.

The panels are white on a dark scrim under every theme, deliberately: what they sit on is the camera preview — black before the stream arrives, arbitrary photography after — not a themed surface. Same reasoning as the always-black-on-white [QrCode](#qrcode).

#### Rate

Star rating built on DaisyUI's rating classes, with Rails form integration, auto-submit, and readonly display modes.

```erb
<%# Form input %>
<%= render Bali::Rate::Component.new(form: f, method: :rating, value: 3) %>

<%# Readonly display %>
<%= render Bali::Rate::Component.new(value: 4, readonly: true) %>
```

**Options:**
- `value` - Current rating value (required)
- `form` - Rails form builder for form integration (default: nil)
- `method` - Model attribute name for the input (default: nil)
- `scale` - Range of selectable ratings (default: 1..5)
- `size` - Star size: `:xs`, `:sm`, `:md`, `:lg` (default: :md)
- `color` - Star color: `:warning`, `:primary`, `:secondary`, `:accent`, `:success`, `:error`, `:info` (default: :warning)
- `auto_submit` - Submit the form immediately when a star is clicked (default: false)
- `readonly` - Display-only mode with disabled inputs (default: false)

#### Skeleton

Loading placeholder with preset patterns for common layouts (text, paragraphs, cards, avatars, buttons, modals, lists).

```erb
<%= render Bali::Skeleton::Component.new(variant: :paragraph, lines: 3) %>
<%= render Bali::Skeleton::Component.new(variant: :list, lines: 4) %>
```

**Options:**
- `variant` - Preset pattern: `:text`, `:paragraph`, `:card`, `:avatar`, `:button`, `:modal`, `:list` (default: :text)
- `size` - Line height / avatar size: `:xs`, `:sm`, `:md`, `:lg` (default: :sm)
- `lines` - Number of lines/items for `:paragraph` and `:list` variants (default: 3)

#### StatCard

Metric card showing a title, value, and colored icon — ideal for dashboard KPI rows.

```erb
<%= render Bali::StatCard::Component.new(
  title: 'Total Users',
  value: '1,234',
  icon: 'users',
  color: :primary
) do |c| %>
  <% c.with_footer { tag.span('+12% from last month', class: 'text-soft-success') } %>
<% end %>
```

**Options:**
- `title` - Metric label (required)
- `value` - Metric value to display (required)
- `note` - A discreet muted line under the value (`'Creates value · 12.5% rate'`). Not the `footer` slot, which is the trend/status row at the bottom (default: nil)
- `icon` - Bali/Lucide icon name; omit it and the card renders without one (default: nil). `icon_name:` still works, warns through `Bali.deprecator`, and goes away in v4
- `color` - Icon accent — and the cell tint when `emphasis:` is on: `:neutral`, `:primary`, `:secondary`, `:accent`, `:info`, `:success`, `:warning`, `:error`, `:ghost`. The icon is `text-soft-<colour>` over `bg-<colour>/10`; `:neutral` and `:ghost` paint it `text-base-content`, over `bg-base-content/10` and `bg-base-200` (default: :primary)
- `custom_color` - Hex icon accent, applied inline instead of the semantic pair: the tint is the hex at 10%, the icon the hex mixed 40% into the theme's `base-content`, like `text-soft-*` (default: nil)
- `surface` - `:card` (default, and what `nil` falls back to) or `:cell`. Anything else raises `ArgumentError`. See "Card or cell?" below
- `emphasis` - Cell surface only: paints the cell with the soft pair of `color:` to single out one figure. On `surface: :card` it raises (default: false)
- `value_class` - Classes appended to the value, after the library's own. Additive, and it filters nothing — see "What `value_class:` actually does" below (default: nil)
- `href` - Renders the whole card as an `<a>` (KPI drill-down to its listing) with a hover shadow affordance. Don't wrap the card in `link_to` anymore; and the footer must not contain links then — an `<a>` inside an `<a>` is invalid HTML (default: nil)

**Slots:** `with_footer` — optional footer for trends or status text. It renders on **both**
surfaces: it is content, and content does not change with the box. On a cell it lands right
under the figure (or under `note:`, when there is one), in the same
`flex items-center gap-1 text-sm` row the card surface uses.

This is the one stat card. `DashboardPage#with_stat` renders it, and both `InfoLevel` and
DashboardPage's own inline card — the other two designs — are gone or deprecated in v3. It
has **two surfaces, not two components**: `surface:` changes the box, never the figure.

##### Card or cell?

```erb
<%# A grid of figures INSIDE a section card: nothing here may be a card %>
<%= render Bali::Card::Component.new do |card| %>
  <% card.with_title('Business case') %>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <%= render Bali::StatCard::Component.new(
          surface: :cell, emphasis: true,
          title: 'NPV', value: '$6.14M', value_class: 'tabular-nums',
          note: 'Creates value · 12.5% rate'
        ) %>
    <%= render Bali::StatCard::Component.new(
          surface: :cell, title: 'BCR', value: '2.41', value_class: 'tabular-nums',
          note: 'Benefit / cost'
        ) %>
  </div>
<% end %>
```

| | `surface: :card` | `surface: :card, size: :sm, shadow: false` | `surface: :cell` |
|---|---|---|---|
| Root | `.card.bg-base-100.card-border.shadow-sm` | `.card.bg-base-100.card-border.card-sm` | `.rounded-box.border.border-base-300.p-4.bg-base-100` — **no `.card`** |
| Inner padding | 24px | 16px | 16px |
| Border | 1px `base-200` | 1px `base-200` | 1px `base-300` |
| Icon badge | yes | yes | no |
| Where | a KPI row that owns its stretch of page | a quiet card, on a page where nothing else is a card | a grid of figures inside a card |

**`size: :sm, shadow: false` already gets you most of the way** — a quiet bordered box with
1rem of padding, measured the same 16px the cell has. Reach for `surface: :cell` when the
figures sit **inside** something that is already a card: the cell is the only one of the three
that does not emit `.card`, so it cannot become a card in a card, and its `base-300` border
marks it off from the `base-100` the section card paints behind it — 1.24:1 on `afal`, 1.09 on
`afal-dark`, as faint as daisyUI's own `dark`.

The cell's own `bg-base-100` is a no-op in exactly that case — measured, the section card
paints the same `oklch(1 0 0)` behind it — and it is there for the other one: dropped
straight onto a page, the cell sits on `Bali::AppLayout`'s `bg-base-200`
(`oklch(0.98 0 0)`, measured), where a transparent box would read as a grey panel with a
line around it.

A cell **takes no icon**: six badges in one grid is noise, and there is nowhere quiet to put
them. `icon:` with `surface: :cell` raises `ArgumentError` rather than being dropped in
silence. The same goes for `Bali::Card`'s own keywords — `size:`, `shadow:`, `side:`,
`image_full:`, `body_class:` and `style: :bordered` — which mean nothing without a card and
used to land on the root as invalid HTML attributes (`<div size="sm" shadow="false">`,
measured). They raise too, naming every one you passed: drop them when you switch surfaces.

Everything that is not a keyword of this component still passes through to the root on both
surfaces — `class:`, `id:`, `data:` and a **string** `style:` (an inline style is legitimate
on a root element; only the Symbol spelling, which is `Bali::Card`'s, is rejected).

`DashboardPage#with_stat` renders the card surface and does not forward `surface:` — its
parameter list is fixed (`label:, value:, icon:, change:, color:, href:`). A dashboard row
wants tiles, so that is on purpose; to put cells inside a dashboard card, render
`Bali::StatCard::Component` yourself.

**`emphasis:` is an emphasis axis, not a colour axis.** The colour contract is the one every
component shares — `color:` / `custom_color:` (see [Colors](#colors)); there is no `tone:`.
`emphasis: true` says *paint this cell*, and `color:` says *which colour*: `bg-primary/10` +
`border-primary/30` for a name, the same `color-mix` the icon badge uses for a
`custom_color:` hex. It is a cell option — on the card surface it raises, because the card
brings its own `bg-base-100` and tinting over it would come down to Tailwind's output order.

##### What `value_class:` actually does

It **appends**, and it filters nothing. The value renders
`class="text-3xl font-bold mt-1 <your classes>"`, and what the browser does with a class that
sets a property the library already set is decided by the **order of the compiled sheet**, not
by the order in the attribute. Measured on the sheet this package builds (`text-xl` at byte
337394, after `text-3xl` at 336827):

| `value_class:` | rendered value |
|---|---|
| *(nothing)* | 30px / 700 |
| `tabular-nums`, `font-mono` | 30px / 700, monospaced — the reason the option exists |
| `text-xl` | **20px** |
| `text-4xl` | **36px** |
| `text-2xl` | 30px — the one size that loses, because Tailwind emits it before `text-3xl` |
| `font-semibold` | weight **600** |

So it does resize the figure, in seven of the eight steps. The numbers above are from the
browser, on the `emphasised_cell` preview, whose `value_class` parameter is there so you can
repeat them.

Which is a reason to use it for what it is for. The winning is an artifact of Tailwind's
output order — `text-2xl` already behaves the other way, and an upgrade that reorders the
sheet flips the rest without touching this repo. **Use it for properties the library does not
set** (`font-mono`, `tabular-nums`, a colour). If a screen needs a different type scale for
its figures, that is a change to `VALUE_CLASSES` in the component, measured across the call
sites — not a class threaded through one call site at a time.

There is deliberately **no `title_class:` and no `note_class:`**. The label and the note are
the library's typography; a component that takes a class per element is a skin, not a
component, and the way it ends is fifteen `*_class:` keywords. If you need different
typography for the label, you need a different design — say so in an issue.

##### Replacing a hand-painted metric cell: what changes

Apps that painted this box by hand before the cell existed can drop their partial — but the
cell is **the library's design, not a copy of theirs**, and the difference is visible. The
reference case is afal-apps' `td_flow/shared/_metric_cell` (+ `TDFlow::MetricCellsHelper`),
the partial #1146 was opened to replace. Measured against it on `origin/main`:

| | the partial | `surface: :cell` |
|---|---|---|
| Box | `rounded-box border p-3.5 flex flex-col gap-1.5` — 14px padding, 6px between lines | `rounded-box border p-4` — 16px padding, 4px (`mt-1`) between lines |
| Figure | `text-xl font-semibold` + `font-mono tabular-nums` **by default** — **20px / 600**, monospaced | `text-3xl font-bold` — **30px / 700**, proportional. `value_class: 'font-mono tabular-nums'` brings the mono back |
| Label | `text-xs font-semibold` at `text-base-content/45` — 12px / **600** | `text-xs font-medium` at `text-base-content/70` — 12px / **500**. Not configurable |
| Note | `text-xs text-pretty` at `/60` | `text-xs` at `/70`, plus `mt-1` |
| Highlight | `tone: :primary` → `bg-primary/10` + `border-primary/20`, **and label, figure and note all turn `text-primary`** | `emphasis: true, color: :primary` → `bg-primary/10` + `border-primary/30`. The tint is the box; **the text keeps its colour** |
| Defaults | `tone: :neutral`, `mono: true` | `color: :primary` (only visible under `emphasis:`), no mono |
| Long values | `truncate` + a `title` attribute on the figure | neither. `value_class: 'truncate'` gets the clipping; the tooltip has no keyword (`title:` is the label) |
| Test hook | `data-metric-cell="<key>"` | same, through the passthrough: `data: { metric_cell: key }` |

Read the first three rows together: **the figure grows 50% and gains weight, the label loses
weight and gains transparency, and a highlighted cell stops recolouring its text.** A
mechanical `tone: X → color: X` is wrong twice over — the defaults differ (`:neutral` vs
`:primary`), and `emphasis:` has to be passed explicitly for `color:` to show at all.

That is the trade the cell asks for, and it is the point: #1146 asked for a metric box that
does not emit `.card`, is highlightable, and ships in the gallery. Pixel parity with one
app's partial was never a requirement, and chasing it is how a component ends up with a class
keyword per element. **Migrate the partial when the app is ready to adopt this typography**,
in one commit that deletes it — keeping both is how the divergence survives.

**Screen readers.** Both surfaces render the label and the figure as two `<p>`s, which is a
caption and a number, not a term/definition pair. When the pairing is the point — a details
block someone reads field by field — reach for `PropertiesTable` or `DescriptionList`, which
render real `<dl>`/`<dt>`/`<dd>`. See [accessibility.md](accessibility.md#label--value-pairs).

#### Tags

Groups multiple Tag components in a wrapping flex container with configurable gap spacing. Renders nothing when no items are given.

```erb
<%= render Bali::Tags::Component.new(gap: :sm) do |c| %>
  <% c.with_item(text: 'Ruby', color: :primary) %>
  <% c.with_item(text: 'Rails', color: :success, style: :outline) %>
  <% c.with_item(text: 'Docs', href: '/docs', color: :info) %>
<% end %>
```

**Options:**
- `gap` - Spacing between tags: `:none`, `:xs`, `:sm`, `:md`, `:lg` (default: :sm)

**Slots:** `with_item(text:, href:, **options)` — each item accepts any `Bali::Tag` option (`color`, `style`, `size`, `rounded`, `truncate`, `removable`, `value`); `href` renders it as a link.

#### Timeago

Displays relative time ("5 minutes ago") using date-fns for localized formatting, with optional auto-refresh.

```erb
<%= render Bali::Timeago::Component.new(article.created_at, add_suffix: true) %>

<%# Live-updating timestamp %>
<%= render Bali::Timeago::Component.new(user.last_seen_at, add_suffix: true, refresh_interval: 30000) %>
```

**Options:**
- `datetime` - The time to display, passed as the first positional argument (required)
- `add_suffix` - Append "ago"/"in" to the output (default: false)
- `refresh_interval` - Auto-refresh interval in milliseconds, `nil` disables (default: nil)
- `include_seconds` - Include seconds for distances under a minute (default: true)

#### Timeline

Vertical timeline for chronological sequences of events, using DaisyUI's timeline with headers, icons, and color variants.

```erb
<%= render Bali::Timeline::Component.new(position: :left) do |c| %>
  <% c.with_header(text: 'Start', color: :primary) %>
  <% c.with_item(heading: 'January 2022', icon: 'check', color: :success) do %>
    <p>Timeline event 1</p>
  <% end %>
  <% c.with_item(heading: 'February 2022') do %>
    <p>Timeline event 2</p>
  <% end %>
  <% c.with_header(text: 'End') %>
<% end %>
```

**Options:**
- `position` - Timeline layout: `:left`, `:center`, `:right` (default: :left)
- `compact` - Collapse to a single column (DaisyUI `timeline-compact`); every content box lands on the end side, so `position:` no longer alternates (default: false)

**Slots:** `with_header(text:, color:, custom_color:, class:)` (badge separators) and `with_item(heading:, icon:, color:, custom_color:, state:, timestamp:, href:)` with block content. Any other `with_item` option becomes an HTML attribute of the content box — `data: { action: 'click->drawer#open' }` makes the box Stimulus-clickable.

`color:` takes a semantic name (`:neutral :primary :secondary :accent :info :success :warning :error :ghost`); `custom_color:` takes a hex. The line paints the colour itself and the marker, an icon on the page, its soft mix (`text-soft-<color>`). An item defaults to `:ghost`, which leaves the marker and the connecting line their DaisyUI colour — in v2 that value was spelled `:default`. `color: :outline` is gone from headers: it named a style, not a colour, so pass `color: :primary, class: 'badge-outline'`.

`state:` is tracking sugar over `icon:`/`color:`: `:done` renders a `circle-check` primary marker, `:current` a `circle-dot` primary marker, and `:pending` the plain circle with a muted heading. Explicit `icon:`/`color:` win over the state's defaults (`state: :done, color: :success` for the green check). The line below an item takes the colour of the item that follows it, so the coloured line runs exactly as far as the journey has. `timestamp:` (a string, or anything `l`-localizable; the `with_timestamp` slot replaces it when the metadata needs markup) renders muted on the free side of the line — or inside the box when compact. `href:` renders the content box as a link with hover feedback.

Every entry renders exactly once. Which side of the line an item lands on is decided in Ruby, and for `position: :center` it alternates across items, so a header between two items does not flip the alternation.

**Tracking preset** — the custody-chain / itinerary look (event + date + author per entry):

```erb
<%= render Bali::Timeline::Component.new(compact: true) do |c| %>
  <% c.with_item(state: :done, heading: 'Package received',
                 timestamp: 'Jul 28, 09:14 · A. García') %>
  <% c.with_item(state: :done, heading: 'Left warehouse',
                 timestamp: 'Jul 28, 11:02 · R. Ortiz') %>
  <% c.with_item(state: :current, heading: 'In transit', href: shipment_path(@shipment)) %>
  <% c.with_item(state: :pending, heading: 'Delivered') %>
<% end %>
```

#### TreeView

File/folder-style navigation tree with expandable nested sections. Branches containing the `current_path` expand automatically and the active item is highlighted.

```erb
<%= render Bali::TreeView::Component.new(current_path: request.path) do |c| %>
  <% c.with_item(name: 'Home', path: '/') %>
  <% c.with_item(name: 'Documentation', path: '/docs') do |docs| %>
    <% docs.with_item(name: 'Introduction', path: '/docs/introduction') %>
    <% docs.with_item(name: 'Installation', path: '/docs/installation') %>
  <% end %>
<% end %>
```

**Options:**
- `current_path` - Path of the active item, used for highlighting and auto-expanding branches (default: nil)

**Slots:** `with_item(name:, path:)` — items nest recursively via a block to build sub-trees.

#### Widget

One card in a user-arrangeable dashboard, rendered at one of three sizes. Takes a widget
instance, not its data, so the card can derive a widget's copy from `widget.key` and
delegate `count`/`items`/`view_all_path` without knowing where they came from. Meant to
render inside `Bali::WidgetGrid::Component`, not alone.

**The size changes how much context the same fact gets — never the subject.** Three regions
fill in as the canvas grows:

| Size | Grid | Shows |
|---|---|---|
| `small` | 1×1 | The fact alone. The whole tile is one link, and nothing inside it is focusable. |
| `medium` | 2×1 | The fact, and a sparkline beside it — axis-less, because below roughly 2×2 axes cost more room than they explain. |
| `large` | 2×2 | The fact, a chart with axes, and the breakdown below. |

**The pattern is the type.** A widget inherits from one of five bases, and that choice is what
gives it its rungs — `Bali::Widget::ValueBase` (one figure), `ListBase` (how many and which),
`TrendBase` (a figure and how it moved), `ProgressBase` (a ring toward a goal) and `CheckBase`
(does it pass?). The card
asks the widget directly; there is no result object between them, and `Base` answers every
question a pattern does not have with a null, so the card reads one interface at every size.

```ruby
class OverdueTasks < Bali::Widget::TrendBase
  default_size :medium

  # "Up" is NOT universally good. Overdue tasks up 12% and revenue up 12% are opposite
  # news, so the widget says which direction is good and the card colours from that.
  # Get this wrong and the trend indicator confidently lies.
  trend do |t|
    t.current  { 8 }
    t.previous { 4 }
    t.positive_when :down
    t.period_label "vs last week"
  end

  series do |s|
    s.labels %w[Mon Tue Wed Thu]
    s.values [ 3, 5, 4, 8 ]
  end

  view_all_path { tasks_path }

end
```

`t.previous` returning **`nil` means the trend is absent, not zero** — a widget's first week has
nothing to compare against, and the card drops the indicator rather than drawing a flat 0%.

For the ring ladder — progress toward a goal, then how you got there — the ring replaces the
number as the headline at every size:

```ruby
class Onboarding < Bali::Widget::ProgressBase
  default_size :large

  goal do |g|
    g.value 7
    g.max   10
    g.label { "of #{max}" }
  end

  series { |s| s.values [ 2, 4, 3, 6, 7 ] }
end
```

For a pass/fail state, `CheckBase` is ternary — `nil` means "not checked yet" and draws a muted
icon, distinct from a failing check:

```ruby
class BackupsHealthy < Bali::Widget::CheckBase
  default_size :small

  check do |c|
    c.value { Backup.last&.succeeded? }
    c.pass  "Healthy"
    c.fail  "Failing"
  end
end
```

Phrase it so `true` is good — the card colours from the value, and the check's name is what
carries the polarity.

`ValueBase` and `CheckBase` offer `small` alone, because one fact at `large` is a title, an
answer and most of a 2×2 cell of whitespace; the other three offer all three sizes. Say `supports` in the
class body to override that.

`display_value` is what the headline actually prints, defaulting to an abbreviation of
`count` (`1_234_567` → `"1.2M"`) because a ~215px tile at `text-4xl` has room for four to
six characters. Set it explicitly for a headline that isn't a count — `"72%"`, `"$1.2k"`.

**The edit-mode param is configurable.** The grid remembers the mode in the URL so Back
leaves the mode rather than the page. It defaults to `?editing`; pass `editing_param:` when
your app already uses that name for something of its own:

```erb
<%= render Bali::WidgetGrid::Component.new(url: …, editing_param: "arranging") %>
```

**The row budget is overridable.** It is a pixel measurement against Bali's own type sizes — the
only thing a size says that the size itself does not. If your base font is larger, or your
subtitles wrap to two lines, set your own in an initializer rather than living with clipping:

```ruby
Bali::Widget::Card::Component.rows_budget =
  Bali::Widget::Card::Component::ROWS.merge(large: 5)
```

**Answer a resize with the card.** Resizing writes a single attribute client-side, but the
card's interior is server-rendered — so a card grown from `medium` to `large` would keep the
axis-less sparkline and missing breakdown it had at the smaller size. The grid sends
`resized_key` alongside the layout for exactly this, and a host that answers with a Turbo
Stream gets the right card back for one widget query on an already-debounced write:

`Bali::Concerns::Controllers::DashboardWidgets` does this for you — its `arrange` action is
exactly the code below. By hand:

```ruby
def arrange
  store.arrange(submitted_layout)

  resized = store.widgets.find { |placement| placement.key == params[:resized_key].presence }
  return head :no_content unless resized

  render turbo_stream: turbo_stream.replace(
    Bali::Widget::Component.dom_id(resized.key),
    renderable: Bali::Widget::Component.new(resized.widget, size: resized.size)
  )
end
```

`head :no_content` remains a valid answer for every gesture — reorder and remove change
position, not shape, so the DOM the browser already has is correct. Only a resize needs the
round trip.

```erb
<%= render Bali::Widget::Component.new(low_stock_items_widget) %>
```

The card that gets built is decided by the widget's pattern — `ValueBase` renders a figure,
`ListBase` a list, `TrendBase` a chart — so there is nothing to pass and nothing to pick:

```erb
<%= render Bali::Widget::Component.new(compliance_widget, size: :medium) %>
```

**Slots:** none. A widget's card is built from what its pattern declares — there is no way to
inject markup into one, and at `small` there would be nowhere to put it: a ~215px tile is a
single fact and a single tap target.

See [Dashboard widgets](engine-models.md#dashboard-widgets-bali_dashboard_widgets) for the
widget contract (`Bali::Widget::Base`) and the persisted arrangement
(`Bali::DashboardWidget::Store`).

---

### Interactive Components

#### The shared button taxonomy

`Button`, `Link` (in button dress), `DeleteLink` and `BulkActions::Action` all render
DaisyUI's `.btn`, and they take the same three keywords for it. The three are independent
axes and they compose:

| Keyword | Means | Values |
|---|---|---|
| `variant:` | the colour | `:neutral :primary :secondary :accent :info :success :warning :error :ghost :link` |
| `style:` | the fill | `:outline`, `:soft` |
| `size:` | the scale | `:xs :sm :md :lg :xl` |

```erb
<%= render Bali::Button::Component.new(name: 'Discard', variant: :error, style: :outline, size: :sm) %>
<%= render Bali::Link::Component.new(name: 'Discard', href: path, variant: :error, style: :outline, size: :sm) %>
```

A value outside its table raises `ArgumentError` at construction rather than rendering a
button with no colour at all. The message names the keyword that does take it, so
`variant: :outline` is told to become `style: :outline`. The tables live in
`Bali::ButtonTaxonomy`.

#### Button

Primary interactive element for actions.

```erb
<%# Basic %>
<%= render Bali::Button::Component.new(name: 'Save', variant: :primary) %>

<%# With icon %>
<%= render Bali::Button::Component.new(name: 'Add', variant: :success, icon: 'plus') %>

<%# Loading state — `loading:` already disables the button, no second keyword needed %>
<%= render Bali::Button::Component.new(name: 'Processing...', loading: true) %>

<%# Icon slots %>
<%= render Bali::Button::Component.new(name: 'Next', variant: :primary) do |btn| %>
  <% btn.with_icon_right('arrow-right') %>
<% end %>
```

**Options:**
- `name` - Button text
- `variant` - Colour (see the shared taxonomy above)
- `style` - `:outline` or `:soft`
- `size` - Size modifier
- `icon` - Left icon name. `icon_name:` still works, warns through `Bali.deprecator`, and goes away in v4
- `type` - The HTML attribute: `:button`, `:submit`, `:reset`. Never a look
- `disabled` - Disable button
- `loading` - Draw a spinner beside the label and disable the button (`disabled` plus `aria-busy`). A button that is waiting is not one you can press, and it keeps its box: `loading` on the `<button>` itself is a daisyUI 5 spinner, not a modifier
- `modal` / `drawer` - `{ id:, local: true }` opens an overlay already rendered on the page, by name and with no fetch (`id:` is mandatory). Only the local mode: a button fetches nothing, so the remote mode stays on `Link`. Not with `href:`
- `responsive` - With `icon:`, the label hides below `sm` and the button goes square, with the name as its `aria-label` (default: `true`)
- `input_name` - The HTML `name` attribute, which `name:` cannot be because it is the label. With `value:` (passed through like any attribute), a submit button that sends a value: `input_name: 'person_id', value: person.id, type: :submit`
- `href` + `method` - The button submits a form of its own to `href` (Rails' `button_to`): a change of state that works without JavaScript. `method` is `:post`, `:patch`, `:put` or `:delete`, and is required; a GET is navigation, which is `Link`
- `params` - Hash sent along as hidden fields, nested hashes included
- `form_class` - Class of the `<form>`, `contents` by default so the button lays out as a plain `Button` would in a flex row. A class of yours replaces it
- `form` - The `<form>`'s other attributes, as in `button_to` (a confirm written on the form, say)
- `in_form` - `true` when the button sits inside another `<form>`. HTML drops a nested form's start tag, so the button renders on its own and its form waits in a `<template>` that the `detached-form` controller places before the outer form when it is pressed (`Bali::DetachedForm`, shared with DeleteLink). `form_class` does not apply: there is no form around the button

**A button that submits a form.** `aria:` and `data:` reach the `<button>`: `aria-pressed` for a
toggle, `data-turbo-confirm` and `data-bali-confirm-*` for a confirm.

```erb
<%= render Bali::Button::Component.new(name: 'Wrong', icon: 'x', href: '/lookbook/verdict', method: :patch,
                                       params: { verdict: 'rejected' }, size: :sm, aria: { pressed: false }) %>
<%= render Bali::Button::Component.new(name: 'Correct', icon: 'check', href: '/lookbook/verdict', method: :delete,
                                       size: :sm, aria: { pressed: true },
                                       data: { turbo_confirm: 'Remove the verdict?', bali_confirm_variant: 'warning' }) %>
```

**Icon only at any width: `.is-icon-only`.** With `icon:` and `name:`, the name is drawn in a
`<span class="btn-label">`. The class `is-icon-only` on the button — rendered with
`class:`, or toggled at runtime by the app's own JavaScript (a panel compacting its actions
when it narrows) — draws it square and takes the label out of view, at any breakpoint. The
label stays in the accessibility tree, so the button keeps its accessible name. The same
class works on a button-styled `Link`.

```erb
<%= render Bali::Button::Component.new(name: 'Filter', icon: 'filter', class: 'is-icon-only') %>
```

#### Link

Navigation links, optionally styled as buttons.

```erb
<%# Plain link %>
<%= render Bali::Link::Component.new(name: 'View Details', href: item_path(@item)) %>

<%# Link styled as button %>
<%= render Bali::Link::Component.new(
  name: 'Create New',
  href: new_item_path,
  variant: :primary  # Button styling
) %>
```

**When to use Button vs Link:**
- Use `Button` for **actions** (submit, click handlers, and a change of state sent to a URL with `href:` + `method:`)
- Use `Link` for **navigation** (goes to a URL)

`method:` other than `:get` is deprecated and goes in 4.0: the link carries
`data-turbo-method`, and without JavaScript it sends a GET. `Bali::Button` with `href:` and
`method:` sends a real form, with `in_form: true` inside another form.

`disabled: true` drops the `href` and renders `role="link" aria-disabled="true"`, out of the tab
order. It also writes a `disabled` attribute: the browser ignores it on an `<a>`, but it is what
greys out a Link without a `variant:` (`a[disabled]` in `bali/general.css`). In tests, select
`[aria-disabled=true]`.

A GET link raises on `confirm:`: it sends nothing a question could hold, so the attribute
was painted and the click went ahead. Ask before the request that changes something:
`confirm:` on a `DeleteLink` or a Dropdown item with a non-GET `method:`, or
`form: { data: { turbo_confirm: } }` on a `Button` with `method:`. A blank `confirm:` asks
nothing and is dropped.

**Overlay triggers.** `modal: true` fetches the href into the shared modal;
`modal: { id: }` addresses the modal with that id; `modal: { id:, local: true }` opens a
modal already rendered on the page as it is — no fetch, and the `id:` is mandatory.
`{ size: }` composes with all three, and `drawer:` has the same contract.

#### Tooltip

Contextual information on hover or focus. The block is the balloon; the `trigger` slot is
what opens it.

```erb
<%= render Bali::Tooltip::Component.new(placement: :top) do |c| %>
  <% c.with_trigger do %>
    <%= render Bali::Button::Component.new(name: 'Export', variant: :ghost) %>
  <% end %>
  <p>Downloads the current slice as CSV.</p>
<% end %>
```

**Options:**
- `placement` - `:top` (default), `:bottom`, `:left`, `:right`
- `trigger_event` - tippy trigger string, `"mouseenter focusin"` by default. `"click"` and
  `"manual"` are the other useful values.
- `append_to` - `:body` (default since v3.1, #992), `:parent`, or a CSS selector. The default
  portals the balloon to `<body>` so it escapes ancestors whose `overflow` would clip it —
  AppLayout's own `<main>` under `viewport_locked` is one. Pass `:parent` to keep the balloon
  inside the trigger's subtree. Inside an open modal/drawer the balloon goes to the top-layer
  host regardless, so it never paints under an overlay.
- `trigger_label` - accessible name for a trigger with no text of its own, such as an icon: the
  trigger becomes `role="img"` with that `aria-label`. A trigger with text is named by it.

**Keyboard.** The default trigger is `focusin` rather than tippy's `focus` because the
element tippy watches is the wrapper around the slot, and a `focus` on the caller's own
control inside the slot does not reach it — `focusin` bubbles and does. When the slot holds
nothing focusable (the classic `?` help tip), the controller gives the wrapper `tabindex="0"`
so the balloon has a keyboard route at all; when the slot brought its own button or link it
does not, so there is no second, unnamed tab stop in front of it.

**The balloon takes markup, including markup with no text in it.** The block is rendered
into a `<template>` and handed to tippy with `allowHTML`, so an image preview, an icon
legend or a small inline chart is a supported balloon — the `markup_content` preview shows
two. The one case that builds nothing is a tooltip with *no* content: `with_trigger` and no
block. That one gets no tippy instance and no `tabindex`, because a balloon that will never
open should not claim a stop in the tab order.

#### HelpTip

The help icon with a tooltip, packaged (#993): the "?" next to a heading, a label or a
domain term. `FieldGroupWrapper` renders a field's `tooltip:` option through this same
component, so the icon on a form field and the one in a table header are one drawing — no
hand-rolled Tooltip + Icon pair per call site.

```erb
<%= render Bali::HelpTip::Component.new(t('.sipoc_help')) %>
<%= render Bali::HelpTip::Component.new(text, icon: 'circle-help', placement: :right) %>

<%# Rich content, as a block %>
<%= render Bali::HelpTip::Component.new do %>
  <p>SIPOC: suppliers, inputs, process, outputs, customers.</p>
<% end %>
```

**Options:**
- First positional: the balloon text (or pass a content block instead)
- `icon` - icon name, `"info-circle"` by default (Bali::Icon pipeline)
- `placement` - `:top` (default), `:bottom`, `:left`, `:right`
- Everything else passes through to `Bali::Tooltip` (`append_to:`, `class:`, `data:`, …)

The trigger is keyboard-reachable out of the box and named "More information"
(`bali_view.help_tip.label`), with the balloon's text as its description once open; pass
`trigger_label:` for a more specific name. The balloon inherits Tooltip's `:body` portal
default, so it escapes clipping ancestors without per-call opt-ins.

#### Kanban

Kanban board built on SortableList with drag-and-drop between columns. Each
column maps to a status value sent to the server on drop. Columns accept an
optional `footer` slot rendered outside the sortable list (never draggable) —
the classic "+ add card" action.

```erb
<%= render Bali::Kanban::Component.new(resource_name: "task", group_name: "board",
      layout: :flow, height: :viewport) do |k| %>
  <% k.with_column(title: "To Do", status: "todo", color: :ghost) do |col| %>
    <% col.with_card(update_url: task_position_path(task), label: task.title, record_id: task.id) { render TaskCard.new(task:) } %>
    <% col.with_footer do %>
      <%= link_to "+ Add card", new_task_path(status: :todo) %>
    <% end %>
  <% end %>
  <% k.with_column(title: "Brand", status: "brand", custom_color: "#7c3aed") %>
  <% k.with_column(title: "Blocked", status: "blocked", disabled: true) %>
<% end %>
```

**Layout and height are board-level.** `layout: :grid` (the default) places up
to 4 columns side by side and stacks on mobile; `layout: :flow` puts every
column on a single horizontally scrolling row (`w-72` each) — the shape for
boards with 5+ status columns. `height:` is opt-in: `nil` (default) lets the
board grow with its content; `:viewport` caps it to
`calc(100dvh - var(--bali-kanban-offset, 17rem))` — override
`--bali-kanban-offset` on any ancestor to match your app's header chrome —
`:full` fills what its page leaves instead of guessing an offset (see
[Filling the screen height](#filling-the-screen-height-height-full)), and
any string is taken as a height utility class (`height: "h-[40rem]"`). On a
height-capped board each column's card list scrolls internally; there is no
separate `scrollable:` knob, and no per-column `max_height:` — bound the board,
not the columns (a one-off column cap is a `max-h-*` utility via the column's
`class:` option).

**An empty column stays a visible drop target.** When a column has no cards its
list keeps a 100px floor and a dashed border. The affordance is CSS `:has()`,
not a render-time `cards.empty?` flag, so it tracks the drag live: drag the
last card out and it appears, hover a drag over the empty column and it yields
to SortableJS's preview. The rule lives in `kanban/index.css` inside
`@layer components` — a host utility on the list still wins.

**The lane is a surface and the card sits on it.** Each column is a
`base-300` lane with no border or shadow; each card is a `base-100` card with
a border and a small shadow, and one whose drop is saved (it has `update_url:`
and its column is not `disabled:`) lifts under the pointer. Their fill, border
and shadow live in `kanban/index.css` inside `@layer components`, so a utility
passed through `class:` beats them without `!`:
`with_column(class: "bg-base-100")`, `with_card(class: "shadow-none")`. So does
a `cursor-*` over the grab cursor of a card in a live column, which comes from
SortableList's sheet (`sortable_list/index.css`) in the same layer:
`with_card(class: "cursor-pointer")`. The card's class is `kanban-card`, not
daisyUI's `card`; a stylesheet that reached the board's cards through `.card`
targets `.kanban-card` instead.

`disabled: true` on `with_column` freezes that column (forwarded to the
underlying SortableList): its cards cannot be dragged out and it stops
accepting drops. To only stop specific cards from *leaving* a live column,
render those cards with `data: { sortable_item_pull: "false" }` instead.

##### Wiring the drop PATCH

A drop sends one `PATCH` to the dragged card's `update_url` — there is no
board-level endpoint. With `resource_name: "task"`, the default
`list_param_name: "status"` and a card rendered with `record_id:`, the body is:

```
task[position]  = 3        # 1-based position within the target column
task[status]    = "done"   # the target column's `status:`
task[after_id]  = "41"     # record_id of the card it now sits below; "" at the top
task[before_id] = "58"     # record_id of the card it now sits above; "" at the bottom
```

`position` is **1-based** (SortableJS's `newIndex + 1`), as `acts_as_list`'s
`insert_at` and `positioning`'s `position:` count. Without
`resource_name:` the params arrive unnamespaced (`position`, `status`,
`after_id`, `before_id`).

**With a filter on the board, place the card by `after_id` and `before_id`.**
`position` counts the cards the board shows, and a filter hides some of the
ones between. The two ids are the `record_id:` of the cards around the dropped
one *in the browser* — the visible ones — read at the drop. A card without
`record_id:` sends neither param (the body is exactly what it was before they
existed), and a neighbour without one is `""`.

The Rails side is a resource nested in your task routes, and one action. The
[`positioning`](https://github.com/brendon/positioning) gem places the card by
`after_id` itself — right after the card it now sits below, or first in the
column when `after_id` is `""` — and changing `status` in the same update moves
it to the other column's list:

```ruby
# config/routes.rb
resources :tasks do # your task routes, new_task_path among them
  resource :position, only: :update, module: :tasks # task_position_path(task)
end

# app/models/task.rb
class Task < ApplicationRecord
  positioned on: :status # one list per column
end

# app/controllers/tasks/positions_controller.rb
class Tasks::PositionsController < ApplicationController
  def update
    task = Task.find(params[:task_id])
    move = params.require(:task)
    task.update!(status: move[:status], position: { after: move[:after_id] })

    head :no_content # the board already moved the card; any 2xx confirms it
  end
end
```

**The card moves first and the server confirms.** `response_kind:` is
`:turbo_stream` here (SortableList's own default is `:html`), on the board and on
a standalone `Column`, for two reasons: a 2xx that reached the page through a
redirect — a session that expired mid-drag answering with the sign-in page —
puts the card back, and the request asks for a turbo-stream, so a `respond_to`
that declares `format.html` first still runs its `format.turbo_stream` branch.
A refusal's own toast shows under either: `@rails/request.js` renders a stream by
the content type of the answer, not by what the request asked for.
What counts as a confirmation, what happens to a refused move, the toast and
the `bali:sortable-list:revert` event are written once, under
[SortableList → The server confirms the move](#the-server-confirms-the-move).
On a board a refusal also puts the counts back with the card, and the board's
live region says so, also when the refused move was a reorder inside one column
(both below). One limit is the board's own: a stream that re-renders a column
while one of its cards is being saved takes the card's destination with it, and
if the save then fails the card cannot come back — it left with the old column —
so the column's own stream is the place to say what happened. The `bali/kanban/rejecting_board`
scenario in Lookbook is a board whose server refuses some moves, each with a toast of its own;
Bali's default toast shows in `bali/sortable_list/confirmation`.

To answer a refusal with your own toast, answer a 422 whose turbo-stream
appends it — only that toast shows. Here a validation of the task refuses the
move:

```ruby
def update
  task = Task.find(params[:task_id])
  move = params.require(:task)
  return head :no_content if task.update(status: move[:status], position: { after: move[:after_id] })

  render turbo_stream: turbo_stream.append(
    "toast-notifications",
    Bali::Toast::Component.new(color: :error).with_content(task.errors.full_messages.to_sentence)
  ), status: 422
end
```

A server that re-renders — it answers a 2xx turbo-stream that replaces the
board or a column — is a confirmation like any other 2xx. Cards without
`update_url:` still drag (the DOM moves) but send nothing and do not lift under
the pointer — fine for a demo, wrong for persistence.

A column's header indicator is a `Bali::Tag`, so `color:` takes the same semantic names it does (`:neutral :primary :secondary :accent :info :success :warning :error :ghost`) and `custom_color:` takes a hex. A name outside that list raises — the private `BADGE_COLORS` table this component used to keep answered `:ghost` to anything it did not recognise.

##### Counts, announcements and the keyboard

**Counts follow the cards.** The badge in each column's header and the
`aria-label` of its card list change in the browser when a card moves in or out
and when a refused move puts it back. They change **by difference** — one less in
the column the card leaves, one more in the one it enters — and never by
recounting the cards on the page, so a column rendered with `count: 24` and two
cards shows 25 after a drop. That makes the starting number the app's to get
right: pass no `count:` (the column counts its cards) or the count of what the
board shows — under a filter, the filtered one. A `count:` above the cards rendered
is right for a column that shows only its latest cards (the `Rejecting Board`
scenario in Lookbook renders `count: 24` beside two), but **a total passed under a
filter stays a total**: the badge keeps saying 24 beside three visible cards, and
moves go on from there. The badge is always rendered, with `data-kanban-count`, and
`hidden` at zero — so a column emptied by a drag fills its badge again when a card
arrives — and the list's
`aria-label` follows the plural form of its count (`"Backlog, 0 cards"`,
`"Backlog, 1 card"`) through `bali_view.kanban.column_label`.

**A drop is announced.** Moving a card changes the DOM and nothing else — focus stays put, no
text changes — so the board renders a `role="status" aria-live="polite"` region and writes
into it on every drop: *"Design landing page moved to Done, position 1 of 2"*. The sentence
comes from `bali_view.kanban.card_moved` and is interpolated in the browser. A refusal is
announced the same way, from `bali_view.kanban.card_reverted`: *"Couldn't move Design
landing page; it went back to To Do"*. The board listens to the list's two events with
`kanban#moved` and `kanban#reverted` (its own `data-action`, which an app does not write).

`label:` on a card is what both sentences call it. The default is the card's own text,
truncated to 60 characters, which reads badly on a card that leads with a date or an avatar
rather than a title.

**Cards take the arrow keys.** A card is a SortableList item (`sortable-item`), so the
[keyboard](#sortablelist) is the same: Up and Down within the column, Left and Right to the
end of the nearest enabled column. A card whose moves are saved — it has `update_url:` and its
column is not `disabled:` — renders `tabindex="0"` and an `aria-describedby` that points at a
hidden sentence on the board saying so (`bali_view.kanban.keyboard_hint`), because nothing else
tells a screen-reader user the arrows do anything. A card in a `disabled:` column is neither
a tab stop nor described; one without `update_url:` in a live column is a tab stop the list
itself adds, and its arrows move it in the DOM without saving, like a drag. A read-only board
passes `disabled: true` to its columns. The card has a focus ring (`:focus-visible`).

The hint belongs to the board, whose id derives from the board's own: the board renders the
`id:` you pass it (`Bali::Kanban::Component.new(id: "task-board")`) — not on a wrapper of yours
as well — and its hint's id is `Bali::Kanban::Component.keyboard_hint_id("task-board")`.
**Two boards on one page** each take their own `group_name:` too (the default is `"kanban"`):
with one name, the arrows, the drag and the save queue treat them as one board. **A card you
render on its own** — a turbo-stream `append` into a column — knows neither the board nor its
column, so tell it:

```ruby
Bali::Kanban::Card::Component.new(
  update_url: task_position_path(task), record_id: task.id,
  keyboard_hint_id: Bali::Kanban::Component.keyboard_hint_id("task-board"), column_disabled: false
)
```

Without them the card still moves, with no description, and in a `disabled:` column it would be
a tab stop.

Each column's card stack is `role="list"` with an `aria-label` carrying the count,
including `"Backlog, 0 cards"` — an empty column used to have no badge, no cards and no
name at all. Each card is `role="listitem"`.

The `kanban` Stimulus controller ships in the core bundle and `registerAll` picks it up. An
app that registers controllers one at a time needs `application.register('kanban',
KanbanController)`.

##### Filling the screen height (`height: :full`)

`height: :full` makes the board fill what its page leaves of the screen, with no
`--bali-kanban-offset` to guess. Like ShowPage's and SplitView's `height: :full` it is
`height: 100%` and a flex chain — nothing measured, no JavaScript — so every link of the chain
has to be there, from `lg` (1024px) up:

1. `Bali::AppLayout::Component.new(viewport_locked: true)`: its `<main>` and body container
   become the bounded box.
2. `Bali::ShowPage::Component.new(height: :full)`, rendered straight into `layout.with_body`:
   its body (`.show-page-body--full`) fills what the header leaves.
3. Whatever sits between that body and the board. Kanban gives every such element its flex with
   a descendant `:has()` rule in `@layer components`, so a plain `div` of yours needs nothing.
4. The board: `.kanban-component--full` and its `.kanban-board` container fill the body, every
   column fills the board, and **each column's card list scrolls on its own**; the page does
   not, as long as the screen leaves the board 22rem.

**The board does not shrink below 22rem.** Every link of the chain gives up height, so on a short
screen the board would get only what the page above it leaves: under 400px of header, tabs and
filters, a laptop at 125% (1093×526) left it 84px, less than a card, with nothing to scroll. From
`lg` up the `.kanban-board` has `min-height: 22rem` instead, and when the screen leaves less, the
board keeps it and `<main>` scrolls to it; scrolled to the end, the board's bottom edge meets
`<main>`'s, without the body container's bottom padding under it. A board the screen leaves more
room (458px at 1440×900 under the same page) is untouched. The floor is in `@layer components` on
the element `class:` reaches, so a utility of yours replaces it without `!`:

```erb
<%= render Bali::Kanban::Component.new(layout: :flow, height: :full, class: "lg:min-h-[28rem]") do |k| %>
  <%# … %>
<% end %>
```

`lg:min-h-0` takes it away. `box: short` in the `bali/kanban/full_height` scenario is that short
screen.

Below `lg` the board is capped like `:viewport` (`calc(100dvh - var(--bali-kanban-offset,
17rem))`) and the page scrolls as it always did. With no bounded ancestor the board grows with
its cards, from the floor up. The `bali/kanban/full_height` scenario in Lookbook is the whole
pairing.

**What an element between the body and the board can be** (measured on that scenario, 1280×800):

- A plain `div`, or one with `flex`, `flex-row` or `grid` of your own, passes the height down.
  A utility of yours wins over the board's rule, with one consequence: a bare `flex` (no
  direction) becomes a column from `lg`, and whatever sits beside the board stacks above it.
  Write `flex-row` and a row stays a row.
- `block` on a wrapper takes the flex away from the element inside it, and that element then
  has no height to pass on: the board grows with its cards. Give it `h-full`, or make the
  board the wrapper's direct child.
- A ShowPage `sidebar:` is a `grid` between the body and your content: the board fills its row,
  which is as tall as the body unless the sidebar is taller, and then the board grows with it.
- **Outside a ShowPage nothing carries the chain**, because the rule is scoped to
  `.show-page-body--full`. The board has to be a direct child of the box that has the height, or
  every element between them needs `h-full`.

#### ConfirmDialog

DaisyUI-styled `<dialog>` that replaces Turbo's native `window.confirm` for
every `data-turbo-confirm` (including `DeleteLink` and `ActionsDropdown`
delete items). Auto-installed via `registerAll` — no per-app code needed.

```erb
<%# Any turbo confirm gets the styled dialog automatically %>
<%= button_to "Delete", thing_path(thing), method: :delete,
      data: { turbo_confirm: "Delete this thing?" } %>

<%# Per-trigger customization %>
<%= button_to "Close project", close_project_path(project),
      data: {
        turbo_confirm: "Close this project?",
        bali_confirm_title: "Close project",
        bali_confirm_variant: "warning",
        bali_confirm_accept: "Close it"
      } %>
```

The `data-bali-confirm-*` are read off the button that submits, then off its form. An action is
a button (`button_to`, `Bali::Button`), and it also works without JavaScript; a link with
`data-turbo-method` is read too, off the link itself, because Turbo submits it through a form of
its own that carries none of them.

**A list under the message.** `data-bali-confirm-details` names a `<template>` on the page,
and the dialog shows a copy of its content under the `data-turbo-confirm` text — what the
action does not undo, say. It is read like the other `data-bali-confirm-*`. The content is
yours: the classes on it have to be in your Tailwind build, as anything in your views is.

```erb
<template id="reopen-consequences">
  <ul class="list-disc space-y-1 pl-5">
    <li>The email the 12 attendees received stays sent.</li>
    <li>The 4 tasks created from the action items stay open.</li>
  </ul>
</template>

<%= button_to "Reopen", reopen_minute_path(minute), method: :post,
      form: { data: {
        turbo_confirm: "The minutes go back to draft. Reopening does not undo:",
        bali_confirm_title: "Reopen the minutes?",
        bali_confirm_details: "reopen-consequences"
      } } %>
```

A visit to the page stops a submission to the page that is asking or on its way, so from the
question until that submission ends a refresh of the page waits. It comes once nothing is left
to protect: right after a cancel, or after a submission that succeeded or got no answer. It is
dropped after a 422, whose errors it would erase, after an answer that is a page of its own (a
redirect brings the page), and while another submission to the page is on its way, which it
would stop. Several refreshes in that time come as one. Any visit to the same URL waits, a `Turbo.visit(location.href, { action:
"replace" })` included, and comes back as `Turbo.session.refresh`. A form that submits to a
`<turbo-frame>` is not stopped by a visit, so its refresh is not held: the page morphs under the
open dialog, which stays, and accepting sends the form as it was when Turbo asked. A form inside
a frame that submits to the page (`data-turbo-frame="_top"`) is a submission to the page.

A button the trigger leaves unlabelled reads **Aceptar**/**Cancelar** under
`<html lang="es">` (or any `es-*`) and **OK**/**Cancel** under any other
`lang`, or none — taken each time the dialog opens, so a Turbo visit that
changes the language is followed. `installConfirmDialog({ acceptText,
cancelText })` replaces them in every language.

Opt out globally with `window.BALI_DISABLE_CONFIRM_DIALOG = true` before
`registerAll` runs.

#### BulkActions

Selectable item list with a floating action bar that appears when items are selected, showing a counter and bulk action buttons.

```erb
<%= render Bali::BulkActions::Component.new do |c| %>
  <% c.with_action(label: 'Archive', href: bulk_archive_users_path, variant: :info) %>
  <% c.with_action(label: 'Delete', href: bulk_delete_users_path, variant: :error) %>

  <% @users.each do |user| %>
    <% c.with_item(record_id: user.id, class: 'flex items-center gap-3 p-3') do %>
      <input type="checkbox" class="checkbox checkbox-sm">
      <p><%= user.name %></p>
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `variant` - `:floating` (default, fixed bar at the bottom) or `:toolbar` (contextual row
  with a counter, the actions and a clear button — what `DataTable#with_bulk_actions` uses).
  `:floating` wrapped around a `Bali::Table(selectable: true)` is the standalone replacement
  for the `Bali::Table(bulk_actions:)` array removed in v3.
- `standalone` - Emit the `data-controller="bulk-actions"` (default: `true`). `false` when
  the controller already lives on an ancestor, as inside a `DataTable`. Two nested
  `bulk-actions` controllers split the targets between them and the bar stops seeing the
  items, silently.
- `total_count` - Size of the **filtered result**, not of the page. Turns on the "select all
  N results" offer described below (default: `nil`, no offer). A `DataTable` fills it from
  its own `pagy`.
- `filter_params` - The `q[...]` in effect, re-emitted as hidden fields inside every action's
  form. Accepts `[name, value]` pairs or a nested hash (`{ q: { name_cont: 'Iron' } }`). Only
  used together with `total_count`. A `DataTable` fills it from its `filter_form`.
- `**options` - HTML attributes for the wrapper (e.g. `class`, `data`)

**Action options** (`with_action`): `label:`, `href:`, `method:` (default `:post`;
`:get` renders a link instead of a form), `variant:`, `size:`, `target:`, plus a
`with_control` slot. The two below.

**Item options** (`with_item`): `record_id:`, `group:` (one id or a list — the select-alls
that reach this item, see [Table row selection](#table)) plus HTML attributes.

Selection is **per page** unless you opt into `total_count:`: the controller only knows the
DOM it was rendered with, so paginating, filtering or switching display mode clears it (all
of those re-render the node that carries the controller). Record ids go through `parseInt`,
so non-numeric ids (UUIDs) serialize as `null` in the `selected_ids` payload.

**`bulk-actions:change`** is dispatched on every selection change, carrying
`{ selectedIds, selectAllFiltered, count }` in `detail` — the hook for a summary, a running
total or anything else outside the bar. Listen to it rather than to each checkbox's `change`:
double-click, the ✕ and "select all N results" write `checkbox.checked` by assignment, and
assigning the property fires no native event.

```erb
<div data-controller="my-summary" data-action="bulk-actions:change@window->my-summary#sync">
```

##### An input that travels with one action

`with_control` mounts your own markup **inside that action's form**, right before the
submit, so its value is posted alongside `selected_ids` with no JavaScript in between —
"assign this driver to the 12 selected shipments" in one submit.

```erb
<% c.with_action(label: 'Assign driver', href: bulk_assign_shipments_path) do |action| %>
  <% action.with_control do %>
    <%= select_tag :driver_id, options_from_collection_for_select(@drivers, :id, :name),
                   class: 'select select-xs', id: nil %>
  <% end %>
<% end %>
```

- A control on a `method: :get` action raises `ArgumentError`: a GET action renders a link,
  and a link has no form to carry the value anywhere.
- **Ids are per document.** Two actions mounting the same widget repeat its id, and the
  `<label for>` of the first one wins. Give each an explicit `id:`, or `id: nil` when there
  is no label pointing at it.

`target:` picks the browsing context — `target: '_blank'` on a "Print" action opens the
result in a new tab and the page keeps its selection, because it never navigates. It reaches
the `<form target>` of a form action and the `<a target>` of a GET one.

##### Nested forms

Every form action is its own `<form>`. If the listing already lives inside a form of yours,
the HTML parser drops the inner `<form>` start tag, so the action submits yours, and its
`</form>` closes yours early. Leave those actions out of `with_action` (a `method: :get`
action is a link and can stay): render each one's form **outside** the listing, empty, and
point at it, with the HTML `form` attribute, a plain submit and the `selected_ids` field the
controller fills. That field goes inside the component's block, because the controller only
fills the `bulkAction` targets under its own element. The example is a bare `BulkActions`: a
`DataTable` with filters or saved views renders forms of its own and cannot sit inside
another form.

```erb
<%= form_with url: bulk_archive_movies_path, id: 'bulk-archive', class: 'hidden' do %><% end %>

<%= form_with model: @report do |f| %>
  <%= render Bali::BulkActions::Component.new do |c| %>
    <% @movies.each do |movie| %>
      <% c.with_item(record_id: movie.id, class: 'flex items-center gap-3 p-3') do %>
        <input type="checkbox" class="checkbox checkbox-sm">
        <p><%= movie.name %></p>
      <% end %>
    <% end %>
    <%= hidden_field_tag :selected_ids, '[]', id: nil, form: 'bulk-archive',
                         data: { bulk_actions_target: 'bulkAction' } %>
  <% end %>
  <%= render Bali::Button::Component.new(name: 'Archive', form: 'bulk-archive',
                                         type: :submit) %>
<% end %>
```

With no `with_action` left the bar is not rendered (no counter, no announcement);
`bulk-actions:change` carries the count. A single record's delete button inside a form needs
none of this: `Bali::DeleteLink` takes `in_form: true`.

##### Acting on the whole filtered result

Pass `total_count:` and, once the selection covers the whole page, the bar offers to extend
it to every record the current filters match. Inside a `DataTable` nothing is declared: N
comes from its `pagy` and the filters from its `filter_form`.

Unchecking any row leaves the mode and goes back to page selection (the Gmail behaviour);
the checkboxes are never disabled.

**What the POST carries.** While the mode is on, `selected_ids` goes out **empty** and this
travels instead:

```
select_all_filtered=true
q[g][0][m]=or
q[g][0][name_cont]=Iron
q[status_eq]=draft
```

`select_all_filtered` is `"false"` outside the mode, and the `q[...]` fields are present
either way — the flag is what tells the server whether to read them or to use the ids. They
are the filters **as applied**, not the query string of the request, which is what makes
them right when filter persistence restored the state from cache rather than from the URL.

**Only the `q[...]` travel.** What Bali re-emits is the Ransack state its `FilterForm`
owns: the builder's groups, `filter_attribute` values, simple filters, the quick search and
date ranges. Anything else narrowing your listing — a nav tab, `group_by`, a `?archived=1`
of your own, a scope you apply in the controller before handing the relation over — is
invisible to it and **will not travel**, which is the one way the bulk can still act on a
wider set than the listing showed. (This is narrower on purpose than `preserved_params`,
which preserves the whole query string so a GET filter submit does not lose the page you
were on.) If your listing is cut outside `q`, pass `filter_params:` yourself with those
params added — the option overrides the auto-population.

**On the server, run the same code the index runs.** There is no second query object to
write:

```ruby
def bulk_archive
  movies = if ActiveModel::Type::Boolean.new.cast(params[:select_all_filtered])
    MovieFilterForm.new(policy_scope(Movie), params).result
  else
    policy_scope(Movie).where(id: JSON.parse(params[:selected_ids]))
  end

  movies.update_all(archived_at: Time.current)
  redirect_back fallback_location: movies_path
end
```

Cast the flag; do not just test it for truthiness. It travels on **every** POST, and outside
the mode it travels as the string `"false"` — which is truthy in Ruby. A plain
`if params[:select_all_filtered]` acts on the entire filtered result every single time,
including the POST where the user picked three rows.

Two things to get right at scale:

- **Enqueue instead of blocking.** "All 12,480 results" is not a request-cycle amount of
  work. Pass the params to a job (`BulkArchiveJob.perform_later(current_user, params[:q])`),
  have it rebuild the same scope, and answer immediately with "we are working on it".
- **Confirm the destructive ones.** `data: { turbo_confirm: '...' }` on the action goes
  through Bali's confirm dialog. A mis-click that hits 12,480 records is not undoable by
  reloading.

A GET action has no hidden fields, so it carries the same params in its href; any `q[...]`
the href already had is dropped first, because the listing's current state is the one that
counts.

#### Carousel

Image/content carousel powered by Glide.js with optional arrows, bullets, autoplay, and multi-slide layouts.

```erb
<%= render Bali::Carousel::Component.new(slides_per_view: 3, gap: 16, autoplay: :slow) do |c| %>
  <% c.with_arrows %>
  <% c.with_bullets %>

  <% @images.each do |image| %>
    <% c.with_item do %>
      <%= image_tag image, class: 'w-full rounded-lg' %>
    <% end %>
  <% end %>
<% end %>
```

**Options:**
- `slides_per_view` - Number of slides visible at once (default: `1`)
- `start_at` - Index of the initial slide (default: `0`)
- `autoplay` - `:disabled`, `:slow` (5s), `:medium` (3s), `:fast` (1.5s), or milliseconds (default: `:disabled`)
- `gap` - Space between slides in pixels (default: `0`)
- `focus_at` - Which slide to focus: `:center` or an index (default: `:center`)
- `breakpoints` - Hash of responsive settings passed to Glide.js (default: `nil`)
- `peek` - Pixels of adjacent slides to show at the edges (default: `nil`)

The bullets are a `role="tablist"` and the controller keeps `aria-selected` on the bullet of
the slide that is showing — Glide moves a class of its own and nothing else, so without that
every bullet but the first would announce itself as unselected forever. Arrows and bullets
are named from the component's own translations.

#### Chat

Conversation surface: a scrollable container, a bubble, and a typing indicator. Three
components that compose, so a host that only wants bubbles never mounts the controller.

```erb
<%= turbo_stream_from @conversation %>

<%= render Bali::Chat::Component.new(id: 'messages', class: 'h-[60vh]') do |chat| %>
  <% chat.with_header do %>
    <%= render 'chat_header', conversation: @conversation %>
  <% end %>

  <% @messages.each do |message| %>
    <%= render Bali::Chat::Message::Component.new(
          id: dom_id(message),
          position: message.mine? ? :end : :start,
          color: message.mine? ? :primary : nil,
          author: message.author_name,
          timestamp: message.created_at
        ) do |bubble| %>
      <% bubble.with_avatar { render Bali::Avatar::Component.new(initials: message.initials, size: :xs) } %>
      <%= markdown(message.content) %>
    <% end %>
  <% end %>

  <%= render Bali::Chat::TypingIndicator::Component.new(class: 'order-last') %>

<% end %>
```

A `url:` is all a chat needs to be writable: it brings the form, the field, the mic and send,
so adding a chat to a screen is one component and not three.

```erb
<%= render Bali::Chat::Component.new(id: 'messages', url: messages_path, class: 'h-[60vh]') %>
```

and the append is an ordinary Turbo Stream against the container's `id`:

```ruby
turbo_stream.append 'messages', partial: 'messages/message', locals: { message: }
```

An appended message lands after the indicator in the DOM; `order-last` keeps the indicator
drawn below it, since the region is a flex column.

**`Bali::Chat::Component`** — the scroll region, the append target, and the composer.

- `id` - DOM id of the scrollable region; what a Turbo Stream appends into (default:
  `'chat-messages'`). One per chat on the page.
- `threshold` - Pixels short of the bottom that still count as "at the bottom"
  (default: `64`)
- `url` - Where a message is posted. **This is what brings the composer** — the form, the
  field, the mic and send. Leave it out for a read-only transcript
- `composer` - Options for the row: `name:` (default `'message[content]'`), `placeholder:`,
  `submit:`, `rows:`, `dictation:`, `field_options:`, `submit_options:`
- `form_options` - Onto the `form_with` the composer sits in
- `with_composer_action` - Anything else that belongs in the row, between the field and send
- `with_footer` - The escape hatch: a footer of the host's own **replaces** the composer, for
  a screen that stacks its own chrome around the row
- `messages_class` - Extra classes for the scrollable region — its padding and the gap
  between messages
- `**options` - HTML attributes for the wrapper. **The height goes here**: the wrapper is a
  flex column with no size of its own, so `class: 'h-[60vh]'` (or a max-height, or a flex
  parent) is what makes the region scroll.
- `with_header` slot - Free-form content above the scroll region — a title, an icon, the
  actions — in the footer's chrome turned over: a bottom border and the same padding. It
  stays put while the messages scroll.
- `with_footer` slot - The composer, rendered below the scroll region with a top border. A
  form in it that submits successfully (`turbo:submit-end` with `detail.success`) brings the
  sender to the bottom, wherever they were reading; a rejected one leaves them in place. The
  host wires nothing.

**The container follows a new message only when the reader was already at the bottom.**
Scrolled up in the history, their position is left alone; back at the bottom, it follows
again. That decision is taken from the position recorded by the last real `scroll` event,
because an append grows `scrollHeight` while `scrollTop` stays put — measuring after the
fact reads "at the bottom" as "scrolled up by exactly the new message".

**`Bali::Chat::Composer::Component`** — the row a conversation is written in: the field,
the mic and send. It renders the ROW and not the form: the url, the method and whatever
Stimulus hangs off the form stay the host's.

- `name` - `name` of the field (`'message[content]'`)
- `placeholder`, `submit` - the two bits of copy; translated by default
- `label` - the field's accessible name; translated by default. A placeholder is not a
  label: it disappears the moment someone types
- `dictation` - **on by default.** `false` drops the mic; `{ lang: 'en-US' }` says which
  language is being spoken — without it the page's own `<html lang>` decides
- `submit_on_enter` - `false` leaves Enter alone, for a composer where a message runs to
  several paragraphs
- `field_options`, `submit_options` - straight onto the `<textarea>` and the send button,
  for a `required`, an `id`, or a `data-action` of the host's own
- `with_action` - anything else that belongs in the row, between the field and send

It also clears itself once a message went through — and only then, so a send the server
turned down leaves the text to be sent again — and sends on Enter, with Shift+Enter for a
newline. Both come from the `chat-composer` controller.

**Dictation is on here and opt-in everywhere else.** A composer is where speaking instead of
typing earns its place, so this is the one control in the library that starts with it. The
recognition is the browser's, and the browsers that have it send the audio to **their** vendor
— Google in Chrome, Microsoft in Edge, Apple in Safari. A host whose conversations carry data
that may not leave passes `dictation: false`. The mic shows up only where the browser has
recognition, so there is nothing to feature-detect at the call site.

**`Bali::Chat::Message::Component`** — one bubble, over daisyUI's `chat` grid.

- `position` - `:start` (the other party, left) or `:end` (the reader, right). daisyUI's
  own names, so they flip under `dir="rtl"` without help.
- `color` - daisyUI bubble colour (`:primary`, `:neutral`, `:accent`, …). `nil` keeps the
  default `base-300` bubble.
- `author` / `timestamp` - Fill the header. The timestamp renders as a `<time>` with a
  machine-readable `datetime`; `timestamp_format:` is the `I18n.l` format (default: `:short`).
- `bubble_class` - Extra classes for the bubble: a width cap (`max-w-[82%]`), a border, or
  the `prose` wrapper a Markdown body wants
- `with_avatar` / `with_header` / `with_footer` slots - The `chat-image`, `chat-header` and
  `chat-footer` cells. `with_header` replaces the `author`/`timestamp` pair.

**The body is passed through untouched — no escaping, no sanitising.** Rendering Markdown
from a language model, and cleaning it, stays with the host, which is where the policy
belongs. Pass content you have already made safe.

**`Bali::Chat::TypingIndicator::Component`** — the "…is typing" bubble.

- `id` - DOM id and Turbo Stream target (default: `'chat-typing-indicator'`)
- `visible` - Whether it starts shown (default: `false`)
- `position` / `color` / `author` / `bubble_class` / `with_avatar` - As on the bubble, so
  the indicator matches the message it stands in for
- `label` - What it announces; read by screen readers whether or not it is drawn, since
  three dots say nothing (default: from the locale files)
- `show_label` - Also draw the label next to the dots (default: `false`)

**It stays in the DOM and hides behind a class.** Toggle it from the server by replacing it
with itself:

```erb
<%= turbo_stream.replace 'chat-typing-indicator' do %>
  <%= render Bali::Chat::TypingIndicator::Component.new(visible: true) %>
<% end %>
```

Removing it instead would destroy the very id the next stream targets, and every later
replace would silently do nothing. From the page, the container's controller toggles it —
the indicator registers itself as a `chat` target for `chat#showTyping` and
`chat#hideTyping`. Wired to `turbo:submit-end`, `showTyping` also spins for a send the server
rejected; the response to the send, which knows whether the message got in, is the safer
switch.

#### Clipboard

Copy-to-clipboard button with visual success feedback (shown for 2 seconds after copying).
It needs something to copy: `value:` or a `with_source` slot. With neither, rendering raises
`ArgumentError`, and so does a `value:` that is `nil` with no source.

```erb
<%= render Bali::Clipboard::Component.new do |c| %>
  <% c.with_trigger('Copy') %>
  <% c.with_success_content('Copied!') %>
  <% c.with_source('https://example.com/api/v1/token/abc123xyz') %>
<% end %>
```

**Options:**
- `value` - The text to copy, as written, line breaks and tabs included. Without it the trigger
  copies the source's `innerText`, which follows the source box's CSS: its `truncate` puts every
  line on one. With a source, `value` is what is copied and the source only what is shown
- `**options` - HTML attributes for the wrapper; customize feedback duration with `data: { clipboard_success_duration_value: 3000 }`

**A copy button for a value the page already shows.** With `value:` and no `with_source`, the
Clipboard is just its button, drawn with all four corners:

```erb
<p class="font-mono text-4xl">WEEKL2</p>
<%= render Bali::Clipboard::Component.new(value: 'WEEKL2') do |c| %>
  <% c.with_trigger('Copy the code', square: false) %>
<% end %>
```

**Accessible name.** A trigger that is only an icon is labelled «Copy to clipboard»
(`bali_view.clipboard.copy_label`). A trigger with text, visible or `sr-only`, is named by that
text and gets no `aria-label`, so a voice-control user can say what they read (WCAG 2.5.3).
`aria-label:` or `aria: { label: }` on `with_trigger` still names it.

#### DeleteLink

Delete button that submits a DELETE request and automatically triggers the styled ConfirmDialog (danger variant) before submitting.

```erb
<%= render Bali::DeleteLink::Component.new(model: @movie) %>
<%= render Bali::DeleteLink::Component.new(href: movie_path(@movie), name: 'Remove', size: :sm, icon: true) %>
<%= render Bali::DeleteLink::Component.new(href: movie_path(@movie), style: :outline, icon: 'circle-x') %>

<%# Removes a record without deleting what the user sees %>
<%= render Bali::DeleteLink::Component.new(href: movie_character_path(@movie, @character), name: 'Remove',
      confirm: 'Remove this character from the movie?',
      data: { bali_confirm_title: 'Remove character', bali_confirm_accept: 'Remove',
              bali_confirm_variant: 'warning' }) %>
```

**The dialog's title, accept label and colour.** The form carries the translated "Confirm
deletion" and "Delete", and `danger`. `data:` lands on the button, which the dialog reads before
the form, so `bali_confirm_title`, `bali_confirm_accept`, `bali_confirm_variant` and
`bali_confirm_cancel` there replace them.

**Options:**
- `model` - Record used to build the URL and the confirmation message (default: `nil`)
- `href` - Explicit URL; either `model` or `href` is required (default: `nil`)
- `name` - Button label (default: translated "Delete")
- `confirm` - Custom confirmation message (default: `nil`, generated from model)
- `variant` - Colour, from the shared taxonomy (default: `:ghost`)
- `style` - `:outline` or `:soft` (default: `nil`)
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: `nil`)
- `disabled` - Disable the button (default: `false`)
- `disabled_hover_url` - URL for a hover card explaining why deletion is disabled (default: `nil`)
- `skip_confirm` - Skip the confirmation dialog (default: `false`)
- `icon` - `true` for the trash icon, or the name of any other icon (default: `false`)
- `authorized` - When `false`, the component does not render (default: `true`)
- `plain` - Render as a plain text link instead of a button (default: `false`)
- `form_class` - Extra classes for the wrapping form; there is none with `in_form:` (default: `nil`)
- `in_form` - `true` when the button sits inside another form (default: `false`)

**Inside another form, pass `in_form: true`.** HTML has no nested forms: the parser drops the
inner `<form>` start tag, so the button submits the outer form, and the inner `</form>` closes
the outer one early, leaving every field and the submit button after it outside. With
`in_form:` the button renders on its own and names its form with the `form` attribute; the
form waits in a `<template>`, and the `detached-form` controller (registered by `registerAll`)
places it before the outer form when the button is pressed. The confirm dialog is the same. The
button carries `data-turbo="true"` unless you pass `turbo:` in its `data:`, so an outer
`data-turbo="false"`, usual on an upload form, does not send the DELETE without the confirm.

```erb
<%= form_with model: @movie do |f| %>
  <%= f.text_field :title %>
  <%= render Bali::DeleteLink::Component.new(href: movie_poster_path(@movie), in_form: true) %>
  <%= f.submit %>
<% end %>
```

The destructive red is `text-soft-error` on top of `variant: :ghost`, the default. It also
applies to `variant: :link`; those two are the variants with no colour of their own. Name
any other colour and it owns the button.

Disabled renders `<button aria-disabled="true">`, focusable and inert, not the `<a disabled>`
it used to be — HTML has no `disabled` attribute on an anchor. It stays in the tab order on
purpose, because the hover card is where the reason lives.

#### HoverCard

Popup card that displays content on hover (or click), positioned with Tippy.js. Content can be inline or lazy-loaded from a URL.

```erb
<%= render Bali::HoverCard::Component.new(placement: 'top', hover_url: user_summary_path(@user)) do |c| %>
  <% c.with_trigger do %>
    <button class="btn btn-primary">Hover me!</button>
  <% end %>
<% end %>
```

**Options:**
- `hover_url` - URL to fetch content from asynchronously (default: `nil`)
- `placement` - Tippy.js placement, e.g. `auto`, `top`, `bottom-start`, `right-end` (default: `"auto"`)
- `fallback_placements` - Placements to try, in order, when `placement` does not fit, from the
  same list (default: `nil`). Left out, a side placement tries what Popper tries — the other
  alignment, then the other side — and then `bottom` and `top`: `right-start` falls back to
  `right-end`, `left-start`, `left-end`, `bottom`, `top`. On a phone the card opens below instead
  of off the screen, and it leaves the sides only when it fits on neither. Any other placement
  keeps Popper's own default.
- `open_on_click` - Open on click instead of hover (default: `false`)
- `append_to` - Where to append the popup: `'body'`, `'parent'`, or CSS selector (default: `"body"`)
- `z_index` - Z-index for the popup (default: `nil`, which reads `--bali-z-tooltip` when the card connects)
- `content_padding` - Add padding around the content (default: `true`)
- `arrow` - Show an arrow pointing to the trigger (default: `true`)

**Keyboard, with `open_on_click: true`.** Enter or Space on the trigger opens the card and moves
the focus to the first link, button or field inside it, if there is one. The card hangs at the
end of `<body>`, but the keyboard walks it as if it sat right after its trigger: Tab past its last
control carries on after the trigger, Shift+Tab before its first goes back to the trigger, and
either one closes it. Escape closes it and hands the focus back to the trigger; inside a Modal
it closes only the card, and the next Escape the modal. Focus leaving
the trigger and the card for anything else closes it too, so opening the next card never leaves
the last one up. A pointer opening the card leaves the focus where it was. The trigger's button
or link carries `aria-expanded`.

**Keyboard, opened by hover.** Focusing the trigger opens the card. Escape closes it wherever the
focus is, without moving it; with the focus on the trigger inside a Modal, it closes only the
card.

**Touch screens.** The first tap on a trigger opens the card and holds back its default action —
following a link, submitting a form — until the second tap. A tap outside closes the card, and
links inside it work on the first tap.

#### Popover

One panel, rendered once, that any number of triggers open next to themselves — the menu every
row of a list shares, or a picker every chip of a sentence opens. A trigger is any element whose
`aria-controls` names the popover's `id:`; Bali::Button passes the attribute through. Positioned
with Tippy.js (an optional peer, as for Tooltip and HoverCard).

```erb
<% @lines.each do |line| %>
  <%= render Bali::Button::Component.new(name: "Choose person", size: :sm,
                                         aria: { controls: "line-people", expanded: false },
                                         data: { line_id: line.id }) %>
<% end %>

<%= render Bali::Popover::Component.new(id: "line-people", class: "w-96",
                                        data: { controller: "lines", action: "bali:popover:opened->lines#point" }) do %>
  <p data-lines-target="line"></p>
  <%# the panel's content, once for the whole list %>
<% end %>
```

```js
// lines_controller.js: the host's own, told which row the panel acts for
static targets = ['line']

point ({ detail: { anchor } }) {
  this.lineTarget.textContent = `Line ${anchor.dataset.lineId}`
}
```

**Options:**
- `id` - what the triggers name in `aria-controls` (required)
- `class:`, `role:`, `aria:` and any other attribute land on the panel. Its width defaults to
  `w-80` in the component's stylesheet, so a host's `class: "w-96"` or `"w-[32rem]"` wins
  without `!`; a `display` class (`flex flex-col`) is fine too, the closed panel is `hidden`.
- `data:` lands on the element that holds the controller. That element stays where it was
  rendered; the panel moves into the positioner while open and back while closed, so a host
  controller goes on this element or above it, and finds its targets in the panel either way.

**Where the panel lives.** Inside the popover's own element, in the host's tree, open or closed:
a `data-action` in the panel reaches the host's controllers above it. Open, it is positioned
`fixed` against its anchor, so an ancestor's `overflow` does not clip it, and it follows the
anchor when a box around it scrolls. Inside a `Modal` it is positioned against the modal's box
instead, whose scroll applies, as for Dropdown's popper. Outside a dialog, an ancestor with
`transform`, `translate`, `scale`, `filter`, `will-change` or `contain` becomes the box `fixed`
is placed in: the panel stays inside that ancestor's `overflow`, and under `translate`, `scale`,
`filter` or `contain: layout` it lands away from its anchor too (Chromium, measured).

A Turbo morph (`turbo_refreshes_with method: :morph`, `turbo_stream.refresh`) leaves an open
popover, and its trigger's `aria-expanded`, as they are; the next refresh after it closes brings
them in line with the server.

**Events**, on the popover's element:
- `bali:popover:opened` — `detail.anchor` is the trigger (or what was handed to `open()`).
  Pressing another trigger while it is open moves it there and says `opened` again, with no
  `closed` in between: point the panel's form at the row in this handler.
- `bali:popover:closed` — `detail.anchor`, and `detail.reason`: `escape`; `focusout`, the focus
  leaving the panel, by Tab or by a press on a control outside it, which takes the focus before
  the click; `outside`, a press outside the panel and its trigger on something that does not
  take the focus (text, the page); `trigger`, its trigger pressed again; or `close`
  (`popover#close`, `close()`, or Turbo caching the page). With the focus in the panel — an
  `autofocus` field — a press on an outside button or field says `focusout`, not `outside`.

**Keyboard.** As HoverCard's: Enter or Space on a trigger opens it and moves the focus to the
first control in the panel; a control with `autofocus` takes the focus whichever way it opens.
Tab past the last control carries on after the trigger, Shift+Tab before the first goes back to
it, Escape closes it and hands the focus back to the trigger — inside a Modal, only the panel.
A button in the panel with `data-action="popover#close"` closes it and puts the focus back on the
trigger.

**Anchored to a text selection.** From a host controller with a `popover` outlet, `open(range)`
takes a `Range` (anything with `getBoundingClientRect()`): the panel floats under the selected
words and follows them, and `close()` takes it away. Which selections get it is the host's to
decide, usually on `selectionchange@document`. A press on the panel keeps the selection, and Tab
from the selected words goes into the panel, wherever the popover is rendered. Over a selection a
press outside does not close it — the selection changes, and the host decides.

The browser hands out a new `Range` on every `selectionchange`, so dragging out a selection says
`opened` several times, one per `Range`: a host that fetches on `opened` debounces it, or
compares the selected text with the last one.

```erb
<div data-controller="transcript" data-transcript-popover-outlet="#spelling-action"
     data-action="selectionchange@document->transcript#check">
  <p>La licenciada Xóchitl Huerta presentará el avance de la obra.</p>

  <%= render Bali::Popover::Component.new(id: "spelling-action", class: "w-auto p-1") do %>
    <%= render Bali::Button::Component.new(name: "Spelled as…", size: :sm, variant: :primary) %>
  <% end %>
</div>
```

```js
// transcript_controller.js
static outlets = ['popover']

check () {
  const selection = document.getSelection()
  if (selection.isCollapsed || !this.element.contains(selection.anchorNode)) return this.popoverOutlet.close()
  this.popoverOutlet.open(selection.getRangeAt(0))
}
```

#### Reveal

Collapsible content section toggled by a trigger with a rotating chevron indicator.

```erb
<%= render Bali::Reveal::Component.new(opened: false) do |c| %>
  <% c.with_trigger do |trigger| %>
    <% trigger.with_title do %>
      <span class="text-lg font-semibold">Click to see contents</span>
    <% end %>
  <% end %>

  <p>This content is hidden until you click the trigger above.</p>
<% end %>
```

**Options:**
- `opened` - Render with the content revealed initially (default: `false`)
- `content_class` - Extra classes for the revealed content box (default: `nil`). Nothing that
  sets `display` — a utility (`grid`, `flex`) or a daisyUI component (`card`, `menu`,
  `fieldset`): it beats shut and open alike and shows the box shut too. Put it on a child
- `open_from` - Breakpoint (`:sm`, `:md`, `:lg`, `:xl`, `:"2xl"`) from which the trigger is
  hidden and the content always shown (default: `nil`)

**Trigger slot** — `with_trigger(show_border:, icon_class:, **html_options)`:
- `show_border` - Rule under the trigger (default: `true`)
- `icon_class` - Extra classes for the chevron, e.g. `'text-primary'` (default: `nil`)
- Anything else becomes an attribute of the `<button>`; `class:` is appended to Bali's own. A
  class that sets `display` there (`btn`, `inline-flex`) beats `open_from:`, which can no longer
  hide the trigger

**The spacing is yours to change, without `!`.** The trigger's `pb-6 mb-6`, the content's
`mb-8` and the chevron's `h-3.5` are declared in `reveal/index.css`, inside `@layer
components`, instead of as utilities on the markup — so a utility you pass beats them, at any
value:

```erb
<%= render Bali::Reveal::Component.new(content_class: 'mb-2') do |c| %>
  <% c.with_trigger(class: 'pb-2 mb-2', show_border: false) do |trigger| %>
    <% trigger.with_title do %>
      <span class="font-semibold">Frequently asked questions</span>
    <% end %>
  <% end %>

  <p>Compact accordion.</p>
<% end %>
```

There is no `compact:` preset and none is needed — see the `compact` preview. In v3.4.0 and
earlier those defaults were inline utilities and Bali won the tie (inside `@layer utilities`
only source order decides, and Tailwind emits `.pb-0` before `.pb-6`), so a host had to write
`pb-0! mb-0!`. That still works; it is no longer necessary. Note that `show_border: true`
leaves the rule flush against the title once you take the padding to 0.

**Rebuild your CSS when you take a new version.** The defaults are not in the HTML, so a
stale build leaves the accordion with no spacing, and — since whether the content shows moved
into the sheet too (#1672) — every Reveal open, its trigger unable to shut it. If you assemble
the package's sheets by hand instead of importing `bali.css`, add
`components/bali/reveal/index.css` to your list, layered in `components`.

**Open from a breakpoint.** Filters folded under a trigger on a phone and always in the form's
grid on a wide screen: `open_from: :lg` hides the trigger and shows the content from `lg`. Whether
the content shows is a rule in `reveal/index.css` too, so your own `lg:contents` on the reveal
and on its box beats it, open or shut, with no `!`:

```erb
<%= render Bali::Reveal::Component.new(id: 'more-filters', open_from: :lg,
      class: 'lg:contents', content_class: 'mb-0 lg:contents') do |c| %>
  <% c.with_trigger(show_border: false) { |t| t.with_title { 'Filters' } } %>

  <div class="grid gap-3 lg:contents">
    <%# the fields, each with its own lg:col-span-* %>
  </div>
<% end %>
```

**Folding from inside: `reveal#hide`.** The controller's three actions — `reveal#show`,
`reveal#hide`, `reveal#toggle` — work from any element inside the component, not only the
trigger. For an inline "+ Add …" form, Cancel is a reset button and the form's `reset` folds it;
the browser empties the fields, and focus goes back to the trigger:

```erb
<%= render Bali::Reveal::Component.new(id: 'add-decision') do |c| %>
  <% c.with_trigger(show_border: false) { |t| t.with_title { '+ Add a decision' } } %>

  <%= form_with(url: '/decisions', scope: :decision, builder: Bali::FormBuilder,
                data: { action: 'reset->reveal#hide' }) do |f| %>
    <%= f.text_group :title %>
    <%= render Bali::Button::Component.new(name: 'Save', type: :submit, variant: :primary) %>
    <%= render Bali::Button::Component.new(name: 'Cancel', type: :reset, variant: :ghost) %>
  <% end %>
<% end %>
```

**A refresh by morph leaves it as the reader left it.** Once the reader has opened or closed a
Reveal, a morph (`turbo_refreshes_with method: :morph`, a `refresh` stream, a `replace` with
`method: :morph`) keeps that choice; one nobody has touched follows what the server draws. So
once the reader has acted, a morph no longer applies the server's `opened:` — for the server to
decide, replace the Reveal without `method: :morph`. What is typed in its fields is not the
Reveal's to keep: a morph rewrites those like any other on the page.

#### Overflow

A box with a maximum height whose content scrolls inside it. While it hides content below, its
bottom fades and a «Show all» button under it shows the box whole; with content that fits there
is neither.

```erb
<%= render Bali::Overflow::Component.new(show_all: t('.show_whole_transcript')) do %>
  <ol>
    <% @lines.each do |line| %><li><%= line.text %></li><% end %>
  </ol>
<% end %>
```

**Options:**
- `show_all` - Text of the button (default: translated «Show all» / «Ver todo»)
- `content_class` - Extra classes for the box (default: `nil`). Its maximum height, 20rem, is
  `.overflow-content` in `overflow/index.css` (`@layer components`), so a `max-h-*` here sets
  it without `!` — a breakpoint one such as `lg:max-h-96` too — and «Show all» still takes it
  away (`overflow/utility-overrides.css`, unlayered). A height written with `!` holds even then
- `actions_class` - Extra classes for the row under the box that holds the button (default:
  `nil`). `lg:hidden` beats its display without `!`: from `lg` the box stays cut, scrolling on
  its own, with no button
- `aria_label` - Accessible name of the box (default: translated «Scrollable content» /
  «Contenido desplazable»)
- `**options` - HTML attributes for the root `<div>`; an `id:` also names the box `"#{id}-content"`

The box scrolls, so it is a named `region` with a tab stop (`tabindex="0"`) and a focus ring.
The button carries `aria-controls` towards the box and `aria-expanded`; once pressed it hides
with the cut, and the focus moves to the box. The `overflow` controller measures the box and
its content with a `ResizeObserver`, so a search that hides rows, a turned phone or new content
updates the fade and the button, and it follows the new nodes after a Turbo morph: no `id:` is
needed. The fade paints `base-100`, a card's ground; on another one name it in
`content_class:` — on AppLayout's page, `after:from-base-200` (the `custom_height` preview).

A column that scrolls beside other content from `lg`, and opens whole only on a phone:

```erb
<%= render Bali::Overflow::Component.new(class: "lg:sticky lg:top-12",
      content_class: "max-h-80 lg:max-h-[calc(100dvh-8rem)]",
      actions_class: "border-t border-base-300 lg:hidden",
      show_all: t('.show_whole_transcript')) do %>
  …
<% end %>
```

#### SortableList

Drag-and-drop sortable list using SortableJS; supports handles, nested lists, and cross-list moves — this component powers the Kanban board. Dropping an item moves it in the browser at once and sends a PATCH to that item's `update_url` with its new `position` (and `list_id` for cross-list moves). The server only confirms: a move it refuses goes back ([The server confirms the move](#the-server-confirms-the-move)).

The keyboard is a first-class alternative to the drag: every item is focusable, and the arrows move the focused item — persisting and dispatching exactly like a drop. Focus travels with the item, so repeated arrows keep moving it.

- **ArrowUp / ArrowDown** move it one slot within its list.
- **ArrowLeft / ArrowRight** take it to the **end** of the nearest list of the same `group_name` before or after this one, in document order (not screen order: `dir="rtl"` does not flip them). A `disabled` list in between is passed over, as a drag crosses it, and so is a list the page does not show (`display: none`, as in a tab that is not open). Give each board on a page its own `group_name`. This holds for **every** SortableList with a `group_name`, not only the Kanban. From the first or last list, without a `group_name`, or from a list items cannot leave (`disabled`, `data-sortable-list-pull-value="false"`, or `item_pull: false` on the item) nothing moves and nothing is sent.
- An arrow held with Alt, Ctrl, Meta or Shift is left to the browser: Alt+Left is Back.
- Arrows only act when the item element itself has the focus, so a select or an input inside it keeps its own.

```erb
<%= render Bali::SortableList::Component.new(group_name: 'tasks', list_id: list.id, resource_name: 'task') do |s| %>
  <% @tasks.each do |task| %>
    <% s.with_item(update_url: task_position_path(task), record_id: task.id) do %>
      <%= task.name %>
    <% end %>
  <% end %>
<% end %>
```

`update_url:` is a resource of its own for the move, `resource :position, only: :update,
module: :tasks` nested in your task routes, and it answers `head :no_content`, or a 422 with its
own toast. The model and the controller are the Kanban's
([Wiring the drop PATCH](#wiring-the-drop-patch)) with `list_id` where the board has `status`:
`positioned on: :list_id` in the model, and
`task.update!(list_id: move[:list_id], position: { after: move[:after_id] })` in the action.
Not the record's own `update`, which answers its form with a redirect: the list follows it, and
under `response_kind: :turbo_stream` a redirect puts every move back. Under `:html` a 303 fetches
a whole page only to throw it away, and after Rails' default 302 the move is saved but the item
goes back (below).

**Options:**
- `resource_name` - Resource name to namespace params, e.g. `'task'` sends `task[position]` (default: `nil`)
- `position_param_name` - Name of the position param sent to the server (default: `"position"`)
- `list_param_name` - Name of the list param sent to the server (default: `"list_id"`)
- `group_name` - Group name linking multiple lists so items can move between them (default: `nil`)
- `list_id` - Identifier for this list in cross-list moves (default: `nil`)
- `response_kind` - `:html` or `:turbo_stream` (default: `:html`; `Bali::Kanban`'s is `:turbo_stream`)
- `handle` - CSS selector for the drag handle; without one, whole items are draggable (default: `nil`)
- `disabled` - Disable dragging (default: `false`)
- `animation` - Drag animation duration in milliseconds (default: `150`)

##### The server confirms the move

The item is where the user dropped it before the request goes out; the server's answer decides
whether it stays. The `bali/sortable_list/confirmation` scenario in Lookbook runs all of it, and its
"The server refuses every move" toggle makes the endpoint answer 422.

**The request.** Every drop sends `position` (1-based), the target list's `list_id` (under
`list_param_name`) and, **when the moved item has a `record_id:`** (rendered as
`data-sortable-item-id`), `after_id` and `before_id`: the ids of the items now above and below
it — empty at an edge or beside an item with no id. They are read at the drop, and they are what
to place the item by when a filter hides part of the list, because `position` only counts what is
shown. An item with no id sends the params it always sent. `resource_name:` namespaces all of them
(`task[after_id]`).
`response_kind: :turbo_stream` makes the request ask for a turbo-stream
(`Accept: text/vnd.turbo-stream.html, text/html, application/xhtml+xml`; it asked for `*/*` until
#1730, and Rails answered the first format a `respond_to` declared), `:html` for HTML.

**What confirms it:** a 2xx. With `:turbo_stream` a 2xx that **reached the page through a
redirect** is not one: `fetch` follows redirects without telling the app, and a session that
expired mid-drag answers 200 with the sign-in page, which saved nothing. With `:html` it is
accepted, because redirecting back to the list's page is how an HTML list answers, but only
after a 303 (`redirect_to …, status: :see_other`), which `fetch` follows with a GET. After Rails'
default 302 `fetch` sends the same PATCH to the new address: the move is saved, but the item goes
back and the list says the save failed. A page that only answers GET returns 404; an `update`
that redirects to itself runs once per redirect until `fetch` gives up after 20.

**What puts it back:** any other status (a 4xx or a 5xx), a network error, or no answer in 20
seconds. The item returns next to the item it followed — else before the one that followed it,
else at the end of its list —, takes the focus back if it, or something inside it such as a
link in a card, had it and going back dropped it on `<body>`, and the list fires
**`bali:sortable-list:revert`**:

```js
document.addEventListener('bali:sortable-list:revert', ({ detail: { item, from, to, status } }) => {
  // item   the element, back in its place
  // from   the list it went back to
  // to     the list it was taken out of at that moment
  // status the HTTP status of the answer; 0 when there was none (network error, timeout)
})
```

It is dispatched on the list the item left and bubbles. `to` is not always the failed move's
destination: moves of the same item queued behind the failed one are discarded with it, and `to`
is where the item sat when it was taken back. `status` is the answer's own: a redirected 2xx
reports the final page's, 200, so test for `0` and for a refusal you know, not for `>= 400` alone.

**A refusal that lands while the user holds the item again** — pressed, or mid-drag — does not
pull it from under the pointer. It goes back when they let go, after the
`bali:sortable-list:end` of that drop, so a board counting by difference takes the drop and
then the way back; the drop itself is never sent.

**The toast.** A refusal shows Bali's `bali_view.sortable_list.save_failed` ("Couldn't save the
move") in `#toast-notifications`, unless the server said why itself. To say it, answer **422 with
a turbo-stream that appends your own toast**, and only that one shows:

```ruby
render turbo_stream: turbo_stream.append(
  "toast-notifications",
  Bali::Toast::Component.new(color: :error).with_content("Task 7 is locked")
), status: 422
```

Only a non-empty stream answered with a 2xx or a 422 counts: `@rails/request.js` renders no other
status's stream, so a 403 or a 409 with a toast in its body shows Bali's, and
`head :unprocessable_content` sends the stream's content type with no body, so it does too. The
page needs the `#toast-notifications` container: `Bali::AppLayout` renders it whenever it is given
`flash:`, even an empty one. Without it the item still goes back and the event still fires; nothing
shows.

**Moves are saved one at a time**, in drop order, per board — per `group_name`, or per list when
there is none: a second drop waits for the first answer. If the first fails, a later move of the
same item is never sent, and the item ends where it was before the first. While a move is pending
the item carries `aria-busy="true"` and shows `cursor: progress` at once, and it dims after 300 ms
(a step instead of a fade under `prefers-reduced-motion`). Those rules are in `@layer components`
(`sortable_list/index.css`), and so is the grab cursor — on the items of a list with no `handle:`
that is not `disabled`, and on any `.handle` — so a utility of yours on the item or the handle
wins, and so does a daisyUI class that sets its own cursor (`btn`, `link`).

**Limits you can hit:**
- **A timeout cannot tell whether the server saved.** The request is abandoned after 20 seconds and
  the item goes back, though the write may have landed: make the endpoint idempotent, and let
  the page's next render settle it. Safari 15.4 to 15.6 has no `AbortSignal.timeout`, so there a
  save has no time limit.
- **A list or an item the page replaced mid-flight cannot be put back.** When a stream or a
  broadcast replaces it while its save is pending, a refusal restores nothing and raises no error;
  the event still fires and the toast still shows: the replacement came with the server's own
  state. A removed list fires the event on itself, detached, so a listener on the `document`
  never hears it.
- **A later move of another item can carry the id of an item that went back**, as its `after_id` or
  `before_id`, if it was dropped beside the rejected spot before the refusal arrived.
- **A throw inside a save is not swallowed:** it is reported with `window.reportError`, so an error
  tracker sees it, and so does a system test that fails on browser errors.
- **Each list renders a `<template>` right before it**, holding the toast above. It takes no room
  (measured in a `space-y-*` parent), but it is a sibling: the list is no longer its parent's
  `:first-child`. A turbo-stream that replaces only the list by id leaves the old template behind,
  one more on every replacement; they do no harm.

#### WidgetGrid

The bento: an arrangeable grid of `Bali::Widget::Component` cards a user can drag,
arrow-key move, resize and remove, with the whole layout persisted on every gesture.
Composes two Stimulus controllers on one wrapper — `bali-widget-grid` (moves cards, writes
the sequence) and `edit-mode` (toggles edit mode, remembers it in the URL).

```erb
<%= render Bali::WidgetGrid::Component.new(
      url: widget_layout_path, add_path: edit_user_widgets_path) do |grid| %>
  <% @widgets.each do |widget| %>
    <% grid.with_widget(widget) %>
  <% end %>
<% end %>
```

**Options:**
- `url` - Endpoint every gesture PATCHes the whole arrangement to (required) — Bali ships
  no controller or routes; see [Dashboard widgets](engine-models.md#dashboard-widgets-bali_dashboard_widgets)
- `add_path` - Where the dashed "+" tile (and the empty state's own call to action) link to
  add a widget; omit to hide both (default: `nil`)

**Slots:**
- `with_widget` — one `Bali::Widget::Component` per card; yield to fill that card's `body`
  slot
- `with_heading` — replaces only the leading text next to the Edit/Done controls, which
  stay structural and always render — a heading override cannot delete the grid's only
  entry point into edit mode
- `with_empty_state` — replaces the default `Bali::EmptyState` shown when there are no
  widgets

Built on `Bali::SortableList`, but cards are plain children rather than
`Bali::SortableList::Item::Component`s — that variant requires an `update_url:` per item
and carries list-row styling that fights the bento. See [Dashboard
widgets](engine-models.md#dashboard-widgets-bali_dashboard_widgets) for the widget
contract and the write path this component's `url:` PATCHes to.

---

### Form Components

#### Filters

Advanced filter controls for data tables with Ransack integration. Every condition
compiles to a `q[...]` param — to filter by an attribute that is not a column (a value
derived in Ruby), see the [derived attributes guide](derived-filters.md): a `ransacker`
makes it a first-class popover attribute with no new API.

```erb
<%= render Bali::Filters::Component.new(
  url: products_path,
  filter_form: @filter_form,
  available_attributes: [
    { key: :name, label: 'Name', type: :text },
    { key: :status, label: 'Status', type: :select, options: Status.options }
  ]
) %>
```

`filter_form:` is the panel's applied state: its groups and the combinator between them.
`filter_groups:` and `combinator:`, when passed, win over it. Inside a `DataTable`,
`with_filters_panel` passes all of this on its own.

**Features:**
- Multiple filter groups with AND/OR combinators. Conditions inside a group narrow
  (AND) unless the user switches a row to OR — the seed used to be OR, so a second
  condition widened the listing instead of narrowing it (#1121); a group that arrives in
  the URL with `m=or` keeps it. Groups combine with AND unless the toggle between them says
  OR (`q[m]=or`). Whatever the groups' combinator, the panel is ANDed with the quick search
  and the rest of `q` (#1345). A "between" travels as its `_gteq` and `_lteq` side by side, so
  choosing one holds its group on AND, with a line that says why: under OR it read "≥ a or
  ≤ b". A pair that arrives under `m=or` is drawn as the two rows it applies.
- Type-specific operators (text, number, date, select, boolean)
- Quick search with clear button (x) for easy clearing
- Filter persistence with bookmark toggle. Inside a `DataTable` the bookmark is painted
  by the toolbar as its own control and the panel receives `persistence_toggle: false`:
  two `filter-persistence` controllers over one `storage_id` fight over localStorage and
  the cookie. The panel's "Auto-saved" hint does not depend on the toggle. Persistence
  reads and writes `Rails.cache`, so it needs a real cache store: under `:null_store` —
  which is what a generated `development.rb` uses unless `tmp/caching-dev.txt` exists —
  every write is silently dropped and nothing is ever restored.

  **Wire it with `Bali::Filterable` (#999).** Persistence needs three things only the
  request can answer — `storage_id`, `context:` and `persist_enabled:` — and forgetting any
  of them renders perfectly and never restores. The concern closes the circuit:

  ```ruby
  class ApplicationController < ActionController::Base
    include Bali::Filterable
  end

  # In the action — storage_id derives from controller_path, persist_enabled from the
  # toggle's cookie, context from Bali.filter_context (current_user&.id by default):
  @filter_form = filter_form(AccountsFilterForm, policy_scope(Account))
  ```

  Every explicit kwarg still wins (`storage_id: "bulk_provision_#{@app.id}"`, `context:`,
  `persist_enabled:`, and anything the form takes). Configure the identity once:
  `Bali.filter_context = ->(controller) { controller.current_account&.id }`. A DataTable
  whose toggle is about to render over a form nobody wired warns in dev/test.

  `filter_persistence_enabled?(storage_id = nil)` is the same opt-in read, public: anything
  a host decides from the toggle — the default filters below, a banner, a different empty
  state — asks for it here instead of spelling the `bali_persist_<storage_id>` cookie
  itself. With no argument it answers for the current listing.

- Date range "between" operator with Flatpickr

**Modes:**
- `popover: true` (default) - Compact dropdown with search input
- `popover: false` - Inline card layout

**Search Clear Button:**

The search input includes a clear button (x) that appears when text is entered. Clicking it:
- Clears the search input
- Submits `clear_search=1` to clear persisted search
- Preserves other filters

**Options:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `url` | String | Required | Form action URL |
| `filter_form` | FilterForm | Required | FilterForm instance |
| `available_attributes` | Array | Required | Filterable attributes (`filter_form.available_attributes` when driven by a FilterForm: a form that offers the panel attributes lets only those reach Ransack, #1346) |
| `popover` | Boolean | `true` | Use popover mode |
| `storage_id` | String | `nil` | Enable persistence |
| `persistence_toggle` | Boolean | `true` | Render the bookmark inside the panel (DataTable turns it off) |

#### A listing that opens filtered (`default:` + `redirect_to_default_filters`)

Some listings open on a question rather than on everything: a people catalogue shows the
active roster, not the group's whole history. **That default belongs in the URL**, and the
controller puts it there:

```ruby
class PeopleFilterForm < Bali::FilterForm
  filter_attribute :employment_status, type: :select, simple: true, default: 'active',
    options: -> { Person.employment_statuses.keys.map { |s| [s.humanize, s] } }
end

def index
  return if redirect_to_default_filters(PeopleFilterForm)

  @filter_form = filter_form(PeopleFilterForm, policy_scope(Person))
end
```

`/people` becomes `/people?q[employment_status_eq]=active`, and from there the default is a
filter like any other — visible in its own control, removable, shareable in a link.

**Why the URL and not the scope.** Everything the `DataTable` builds afterwards is built
from `params`: the sortable headers delegate to Ransack's `sort_link`, which composes its
href out of the URL, and so does the pagination. A default injected into the scope or into
`ransack_params` survives neither — the screen opens filtered, the user sorts a column, and
the population silently changes. A default living only in the widget has the same problem
from the other side: the select reads "Active" over a listing that shows everyone.

`FilterForm.default_filter_params` is what the redirect emits, and it shapes each default
the way the UI that owns its attribute reads it back: **flat** under `q` for a
`simple: true` attribute, so the value lands in its own control; as a condition of the
**advanced panel's first group** otherwise, so it renders as a removable pill.

**A flat condition under the panel.** A listing painted with the panel alone still filters by
a flat `q[status_eq]` — a default, a bookmark, a dashboard link — through the `simple: true`
attribute or the `attribute` that permits it. The panel draws the ones it can write as one more
AND group and counts them on its button, and Apply sends them in the group shape. The rest (a
bare scope key, an `advanced: false` filter, a date range) travel as hidden fields of the panel
and of the quick search, so Apply keeps them. Under an OR between the panel's groups nothing is
drawn, because the extra group would change the query: everything travels hidden. A flat key
the host already hands the panel through `preserved_params:` is left as it is. In a `DataTable`
that also paints `with_simple_filters`, that row draws its own conditions: the panel neither
draws nor counts them, and carries them hidden so Apply keeps them, whichever slot comes first.
Outside a `DataTable` (a `SimpleFilters::Component` and a `Bali::Filters` drawn side by side by
hand), pass the panel `preserved_params:` with the row's keys, or `drawn_elsewhere:` with their
names (`@filter_form.simple_filter_param_names`).
A boolean `false` (`q[archived_eq]=false` on an `attribute`) is a value like any other: drawn
in the panel, it is counted and travels too.

**Four things turn the redirect off**, each of them the user having already answered:

| Gate | Why |
|---|---|
| `q` in the URL | They filtered, sorted, or emptied the panel — a sorted URL carries `q[s]` |
| `clear_filters` | They cleared on purpose; the redirect would undo the click |
| `saved_view` | A view is a complete state, not something to merge a default into |
| Filter persistence on | The toggle promises "remember what I chose"; a default written on every bare entry would be stored as the last state and nothing else would ever restore |

A listing built with instance-level `simple_filters:` has no class to ask — pass the `q`
hash straight in: `redirect_to_default_filters({ estado_eq: 'activo' })` (braces required,
a bare hash reads as keyword arguments). `storage_id:` takes the listing's persistence
identity when it is not the one `filter_form` derives.

A `default:` on an attribute offered in neither UI (`simple: false, advanced: false`) raises
at class-definition time: it would have no control to sit in and no pill to remove, so it
would filter invisibly.

**Grouping answers this same question the other way.** `group_by_attribute :status,
default: true` resolves inside the form and never redirects — see *A listing that opens
grouped* above. The reasons for the URL do not carry over: grouping does not change the
population (so a sort cannot silently move it), and the redirect this section describes turns
itself off exactly where the grouping default is needed most, on a listing with filter
persistence on.

#### Which operators the panel offers (`operators:` + `default_operator:`)

An identifier matches whole: whoever types `EMP00` into "contains" gets `EMP001`, `EMP002`…

```ruby
class EmployeesFilterForm < Bali::FilterForm
  filter_attribute :employee_id, type: :text, operators: %i[eq]
  filter_attribute :folio, type: :text, default_operator: :eq
end
```

In the advanced panel, "Employee" offers only "is exactly", in a fixed select; "Folio"
opens on "is exactly" and still offers the rest of the text operators. `operators:` picks
from the type's (`Bali::Filters::Operators.for_type`), in the order the select shows them,
and a new condition opens on `default_operator:` or, without it, on the first of them. An
operator the type does not offer, an empty list or a `default_operator:` outside it raises
`ArgumentError`: with the DSL, when the class loads; in a hash built in a view or an
`available_attributes` override, when the panel draws it. An override with an operator its type
does not offer, or an empty list, also raises when the form applies panel conditions — from the
URL, a saved view or the filter cache — panel or not. Under ransack 6 a text one may be written `:cont` or `:i_cont`
alike (see [Accepting ransack 6](ransack-6.md)).

**They are also what reaches Ransack from the panel** (#1346): a saved view, the filter
cache or a URL carrying `q[g][0][employee_id_cont]` is no filter, and the panel does not
paint it. That makes `operators:` the way to keep the panel off an operator a `ransacker`
cannot take. "Between" travels as a `gteq` and an `lteq`, and each of them also filters
alone — in an OR group, in a view saved with one end, or from a "between" row with one end
filled, which sends only that end. The panel paints that condition with
its own operator ("on or after"), which the row's select then offers beside the declared ones.
A number's "between" is the same pair, drawn as two number fields (v3.29.0).

**What each type offers, in the order the select shows them** (`Bali::Filters::Operators.for_type`):
text — contains, is exactly, starts with, ends with, does not contain, is not, does not start
with, does not end with; number — `=`, `≠`, `>`, `<`, `≥`, `≤`, between; date and datetime — is,
between, after, before, on or after, on or before, is not; select — is, is not, is any of, is not any
of; boolean — is. "Is not" over a datetime column leaves out the whole day, not only its midnight:
`created_at_not_eq=2026-08-27` becomes `created_at_lt` the start of the day OR `created_at_gt` its
end.

**Count the saved views first** when the attribute was already in the panel: from the deploy
that narrows it, a view that used another operator on it stops filtering, with nothing on screen
to say so. The filter cache does the same, for one visit.

```ruby
# bin/rails runner — views of the "employees" listing that use employee_id with another operator
offered = %w[employee_id_eq] # Bali::Filters::Operators.predicates_for: "between" is a gteq and an lteq
Bali::SavedView.where(storage_id: "employees").count do |view|
  view.payload.fetch("groupings", {}).values.any? { |group| (group.keys.grep(/\Aemployee_id_/) - offered).any? }
end
```

`predicate:` belongs to the simple row and does not move the panel's select. An advanced
`default:` is applied with the panel's opening operator when the attribute declares one,
and with `predicate:` otherwise. An `available_attributes` override takes the same two keys,
for the select and for what reaches Ransack alike. A hash passed to
`with_filters_panel(available_attributes:)` narrows only the select: what reaches Ransack is
still what the form offers, and a condition that arrives with an operator the hash leaves out
is painted with it, which its select then offers too.

#### A condition the host applies (`ransack: false`)

Some conditions are not a column: "pending for Ana" walks an approval chain, "mentions"
searches a document. Declare them with `ransack: false` and apply them yourself:

```ruby
class RequestsFilterForm < Bali::FilterForm
  filter_attribute :pending_for, type: :select, ransack: false, operators: %i[eq],
                                 options: -> { Approver.pluck(:name, :id) }

  def result(...)
    host_conditions.reduce(super) do |requests, condition|
      condition[:attribute] == "pending_for" ? requests.pending_for(condition[:value]) : requests
    end
  end
end
```

`operators: %i[eq]` is part of the rule: a select also offers "is not", "is any of" and "is not
any of", and a `result` that does not read `condition[:operator]` would apply "is not Ana" as
"is Ana". Offer only what the rule reads, or branch on the operator.

The panel offers it, draws its pill, counts it, and keeps it in saved views and the filter
memory like any other; Ransack never sees it. `host_conditions` hands the host the applied
ones as `{ attribute:, operator:, value: }`, and a select's value is always one of its
`options:`. The host's rule runs over Ransack's result, so it can only narrow it: while one is
chosen the panel combines with "and" only — its "or" buttons hide, a line above the groups says
why, and an "or" a URL or a saved view carries is read as "and". Panel only: `simple: true`
with `ransack: false` raises. A flat `q[pending_for_eq]`, on an `attribute` the form declares,
reaches `host_conditions` too and is kept from Ransack. A page that hands
`with_filters_panel(available_attributes:)` its own hashes marks the attribute with
`host: true` there; without it the panel offers "or" beside it. An export link built from
`ransack_params` does not carry these conditions: build it from the request's `q`.

#### A negation counts the empty rows

"Genre is not Drama" lists the movies with no genre too. Every negation the panel offers — "is
not", "is not any of", "does not contain", "does not start with", "does not end with", and a
number's "≠" — goes to Ransack in an OR with the attribute's `_null`, because SQL's `!=`,
`NOT IN` and `NOT LIKE` leave NULL out on SQLite and Postgres alike. The URL, the pill, a saved
view and the filter memory keep the condition as it was written; only the query changes. To ask
for the rows that do have a value and are not Drama, add "is not empty" (`nullable: true`) as a
second condition. A simple filter declared with `predicate: :not_eq` keeps SQL's reading, and so
does an `_or_` attribute (`leader_id_or_co_leader_id`): Ransack would split its `_null` into
one `IS NULL` per field, and "Leader is not Ana" would list what Ana leads with no co-leader. A
negation with no value is no condition at all.

#### Asking whether a field is empty (`nullable:`)

"Tasks with no owner", "projects with a closing date": the question is about the value being
missing, and no operator that takes a value can ask it. `nullable: true` adds **is empty** and
**is not empty** to the attribute, after the operators of its type (#1613):

```ruby
class TasksFilterForm < Bali::FilterForm
  filter_attribute :assignee_id, type: :select, nullable: true,
                   options: -> { User.order(:name).pluck(:name, :id) }
  filter_attribute :notes, type: :text, nullable: true
end
```

They take no value. Choosing one drops the value field, and the condition travels alone:
`q[g][0][assignee_id_null]=1` (`_not_null` for "is not empty"). On `type: :text` they travel as
`_blank` and `_present`, so that the empty string counts as empty too; on every other type, as
`_null` and `_not_null`. The pill reads "Assignee is empty", with no value, and the condition
counts as an active filter, is kept by saved views and the filter cache, and is painted again
from a link, like any other. Over a `ransacker`, `_null` is `<expression> IS NULL`.

**`_null` finds NULL and nothing else.** A select over a string column that stores `''` when the
form leaves it blank (`f.select :genre, include_blank: true` writes `""`) does not find those
rows as empty. Store NULL (`normalizes :genre, with: ->(genre) { genre.presence }`, and a backfill
for the rows that already hold `''`: `normalizes` does not touch them), or name the text pair for
that attribute: `operators: %i[eq not_eq in not_in blank present]`. It is not the default for a
select because a `ransacker` has no column to cast the `''` against, and `blank` over it is
`<expression> = ''`, which a number does not take.

**They are off by default**, because on a required field they only add noise. Besides
`nullable: true`, `operators:` may name them (`%i[eq null not_null]`, `%i[eq present]` on text);
with both, `nullable: true` adds the pair of its type after `operators:`, unless `operators:`
already names one. `default_operator:` may be one of them, so a new condition opens on "is empty"; an advanced `default:` cannot go through one, and
raises, because it has no value to hold.

Declare it on the form. When the form declares its attributes, a condition reaches Ransack only
where the form offers it: a saved view, the filter cache or a link carrying
`q[g][0][name_null]=1` on an attribute that does not is no filter, and a `nullable:` in a hash
passed to `with_filters_panel(available_attributes:)` only changes the select. A form that
declares none lets any key through, and there the view's `nullable:` filters end to end. Either
way a flag Ransack does not read as true (`=0`, `=false`, `=yes`) is not drawn as "is empty", and
where the form declares its attributes it is no filter: Ransack reads `assignee_id_null=0` as
`IS NOT NULL`, and `=yes` as nothing. On a form that declares none, Ransack still applies the
`=0` as "is not empty" and the panel neither draws nor counts it, nor does a bulk action's
"select all" carry it.

What evaluates the panel's operators by name (an in-memory filter that switches on `"cont"`,
`"not_eq"`…) has to learn the four before an attribute declares `nullable:`. On a form that
declares no attributes, a link with `q[g][0][name_null]=1` now reaches `filter_groups` as
`null`.

#### Renaming a filter's key (`formerly:`)

A saved view, the filter memory and a bookmark keep the key they were written with. Rename the
attribute and every condition under the old key is no filter: the listing comes out whole,
under the view's name, with no error. `formerly:` names the keys it had before (#1608):

```ruby
class TasksFilterForm < Bali::FilterForm
  filter_attribute :owner_id, type: :select, formerly: :assignee_id,
                   options: -> { User.order(:name).pluck(:name, :id) }
end
```

`q[g][0][assignee_id_eq]=3` then applies, is painted and counts as `owner_id_eq`, from a URL,
a saved view or the filter memory, and a saved view written under the old key still reads as
unmodified. On `simple: true` it covers the row's keys too (`q[assignee_id_eq]`, the
`_gteq`/`_lteq` of a range, the bare key of a date range). It takes an array for an attribute
renamed more than once. Where a request carries both keys, the current one wins.

**Declare it where the panel reads the attribute.** A form that overrides
`available_attributes` builds its panel from those hashes, not from the `filter_attribute`
lines: there `formerly:` goes in the attribute's hash. On a `filter_attribute` with
`advanced: false` it renames only the simple row's keys. An instance-level `simple_filters:`
hash takes it too.

`groupings` keeps the key as it arrived; read `filter_groups`, which speaks the current one.

It covers the keys of `filter_attribute`, not a flat `attribute :old_eq`: a flat attribute the
form no longer declares is no filter, and the filter memory that still holds one restores the
rest (#1701).

#### A filter with no caption (`label: false` + `aria_label:`)

A SimpleFilters row is tight, and some filters read fine without a caption over them — a
year select whose blank option already says "All years". `label: false` drops the caption
for exactly that. It does **not** drop the control's accessible name: a `<select>` with no
name is announced as a bare "combo box", which is WCAG 4.1.2 (#1155).

Bali resolves the name for you, in this order:

| Step | Source | When it applies |
|---|---|---|
| 1 | `label:` | The caption wins wherever there is one. A visible label has to be part of the accessible name (WCAG 2.5.3), so `aria_label:` never competes with a caption — it is ignored there, in every branch |
| 2 | `aria_label:` | The name for an uncaptioned control, and the only one available to the widgets with no blank option — `boolean`, `toggle_group`, `radio_group`, `number_range`, `date`, `date_range` |
| 3 | `blank:` | The blank option's text ("All years"), when it is a String. `blank: true` is a Rails blank option with no text and never becomes a name |

**Step 3 is a safety net, not the recommendation.** It exists so that no control ships
nameless and no host has to edit a line to get out of WCAG 4.1.2 — but the blank option is
the select's selected VALUE, so the control ends up named with the text it already reads
out: "All years, All years". Where the name matters, write `aria_label:`. A host coming from
a workaround that set the `aria-label` from outside should move those strings into
`aria_label:` rather than drop them: "Registration year" is a better name than "All years".

```ruby
filter_attribute :year, type: :select, simple: true, advanced: false,
  options: -> { Report.distinct.pluck(:year).map { |y| [y, y] } },
  blank: 'All years', label: false      # the net: named "All years", its own value

filter_attribute :area_id, type: :select, simple: true, advanced: false,
  options: -> { Area.pluck(:name, :id) },
  blank: 'All areas', label: false, aria_label: 'Responsible area'   # the name to aim for
```

`aria_label:` takes a zero-arity proc, like `label:` and `blank:`, for an I18n lookup that
must not be frozen at class-load time. Instance-level `simple_filters:` hashes take the same
key.

**The `aria-label` is only emitted where no visible `<label for>` names the control**, so a
captioned row's markup is unchanged. Two widgets are the exception, because there the caption
may not reach the control the user operates and Bali has to point at it explicitly:

- **`slim_select`** clips the real `<select>` to 1x1 and draws its own
  `div[role="combobox"]`, which copies the select's `aria-label`/`aria-labelledby` and,
  before SlimSelect 3.5, nothing else — a `<label for>` does not travel. Bali's controller
  carries `aria-describedby` and `aria-invalid` across. Captioned, Bali emits
  `aria-labelledby` at the caption; uncaptioned, the resolved name. Before #1155 a captioned
  slim_select announced itself as "Combobox", the widget's own default.
- **`date` / `date_range`** are drawn by flatpickr, which hides the real input and creates
  a second one. `datepicker#forwardAccessibleName` copies the caption across; with no
  caption there was nothing to copy.

A `date_range` with `presets:` is two controls over one param, and they are named
separately: the period select falls back to its blank option ("Any date"), while the
"Custom…" picker never borrows that text — a field the user opened precisely to stop saying
"any date" cannot be called that. With no caption and no `aria_label:` the picker is named
`bali_view.simple_filters.presets.custom_range` ("Custom date range").

A filter with no caption, no `aria_label:` and no `blank:` to fall back on logs a `[Bali]`
warning in development and test and renders anyway — a missing accessible name is not a
reason to take a host's page down in production.

#### A date's placeholder (`placeholder:`)

A `date` or `date_range` filter repeats its caption as its placeholder unless it declares
its own:

```ruby
filter_attribute :created_at, type: :date, input: :date_range, simple: true, advanced: false,
  label: 'Requested on', placeholder: 'Select dates'
```

It takes a zero-arity proc like `label:`, for an I18n lookup that must not be frozen at
class-load time, and instance-level `simple_filters:` hashes take the same key. It also fills
the "Custom…" picker of a `presets:` range. No other widget reads it: `number_range` has
`placeholder_min:`/`placeholder_max:`, which take a proc too, and a select shows its `blank:`.

#### Several values in one filter (`multiple:`)

For a list too long for `toggle_group`'s pills — a hundred branches, a dozen companies —
`multiple: true` turns a select filter into a `slim_select` that holds several values as chips:

```ruby
filter_attribute :branch, type: :select, simple: true, advanced: false,
  options: -> { Branch.order(:name).pluck(:name, :code) }, blank: 'All branches',
  multiple: true, predicate: :in
```

It submits `q[branch_in][]`, which reaches Ransack as the list it is, and the row comes back
with every chosen value as a chip. Like `toggle_group` it sends a list, so it needs a list
predicate — `:in`, or `:not_in` to leave those values out — and raises when the class is
defined without one. With no `input:` it picks the `slim_select` itself; on any other widget,
or without `simple: true`, it raises (the advanced panel's "is any of" already takes a list).
It does not take `auto_submit:`: the list stays open while values are picked.

An instance-level `simple_filters:` hash names the widget instead:
`{ attribute: :branch, type: :slim_select, multiple: true, predicate: :in, collection: [...] }`.

The list travels wherever a single value does: the filter cache, a saved view, the hidden
fields of "select all N" in bulk actions, and a `default:`, which takes an Array.

Moving an existing filter to `multiple:` changes its key from `branch_eq` to `branch_in`: a
saved view, the filter cache or a bookmark that still says `branch_eq` stops applying it,
silently.

#### Quick search (`search:`)

Both filter surfaces — the `Filters` panel and `DataTable`'s `SimpleFilters` — take the same
`search:` hash. You declare the **columns**; Bali derives the Ransack parameter from them
(`[:name, :email]` becomes `q[name_or_email_cont]`, `q[name_or_email_i_cont]` under ransack 6 —
see [Accepting ransack 6](ransack-6.md)), so a listing that moves from one surface to the other
keeps searching the same thing. Read the value back under `Bali::RansackParamName.predicate`,
not a spelled-out `_cont`:

| Key | Type | Description |
|--------|------|-------------|
| `fields` | Array&lt;Symbol&gt; | Columns to search. Absent or empty, no search box renders |
| `value` | String | Current search value, rendered back into the box |
| `placeholder` | String | Placeholder text |
| `label` | String | Accessible name for the input. Without it, the placeholder |
| `icon` | String | Icon name — the submit button in `Filters`, a leading addon in `SimpleFilters` |
| `width` | String | Tailwind width classes for the box |
| `ransack` | Boolean | `false` for a search the host applies: the box submits `q[name_or_email]`, with no predicate. On a `FilterForm`, declare it in `search_fields` — the form reads it from there, not from this hash |
| `html` | Hash | Attributes for the `<input>`. `data:` and `class:` join Bali's own (an action after Bali's); `type`, `name`, `value` and `id` stay Bali's |

```erb
<%# Not `params.dig(:q, ...)`: `?q=x` or `?q[]=x` make `q` a String or an Array, and `dig` raises on both. %>
<% q = params[:q].is_a?(ActionController::Parameters) ? params[:q] : {} %>
<%= render Bali::Filters::Component.new(
  url: movies_path,
  available_attributes: [...],
  search: { fields: %i[name genre], value: q[Bali::RansackParamName.predicate(%i[name genre])] }
) %>
```

A `FilterForm` that declares `search_fields` fills this in on its own — including
`aria_label:` (the box's `aria-label`) and `width:` since v3.1 (#982):
`search_fields :name, :email, icon: 'search', aria_label: t('.search_label')`. Inside
a `DataTable` the hash is only for overrides:

```erb
<% dt.with_simple_filters(search: { placeholder: 'Search movies...' }) %>
```

Any key outside that table raises `ArgumentError`. For a standalone search box not attached to
a filter panel, use the FormBuilder's `search_group`.

**A search with the host's rule.** Ransack's `_cont` matches the whole term as one substring, with
accents. A rule of the host's — word by word, accent-insensitive, ranked — goes through
`ransack: false`: Bali draws the box, counts it, saves it in views and in the filter memory, and
never hands it to Ransack; the host reads `search_value` and applies it.

```ruby
class PeopleFilterForm < Bali::FilterForm
  search_fields :name, :email, ransack: false

  def result(...)
    search_value.present? ? super.matching(search_value) : super
  end
end
```

The box submits `q[name_or_email]`; a bookmark or a remembered search under the old
`q[name_or_email_i_cont]` still reads as the term. Suggestions while typing come in through
`html:` — `search_html:` on the form, `search: { html: }` on the component — with the host's
own Stimulus controller, its `data-action` and its targets, or a native `<datalist>`
(`html: { list: 'people-names' }`, the SimpleFilters «Host Search» preview). The box's name may
not be a key the form already reads: `search_fields :created_at, ransack: false` beside a
`created_at` date range, an `attribute :created_at` or a simple filter keyed `created_at` would
share `q[created_at]`, and the form raises `ArgumentError` when it is built. So does a simple
filter keyed with the old predicate, and `q[s]`, `q[g]` and `q[m]`, Ransack's own. An
`attribute` left over with the old predicate (`attribute :name_or_email_i_cont`) reads as the
term and does not reach Ransack.

#### Calendar

Month, week, day, or year calendar that displays events grouped by date, with optional navigation header and custom day templates.

```erb
<%= render Bali::Calendar::Component.new(
  start_date: Date.current,
  period: :month,
  events: @events,
  template: 'events/calendar_event'
) do |c| %>
  <% c.with_header(route_path: events_path) %>
  <% c.with_footer { 'Custom footer content' } %>
<% end %>
```

**Options:**
- `template` - Path to an HTML partial rendered for each day's events (default: nil)
- `template_locals` - Hash of extra locals for every render of `template`, beside `events:`, `period:` and `day:`; naming one of those three raises `ArgumentError` (default: `{}`)
- `start_date` - Date or string to center the calendar on (default: `Date.current`)
- `period` - Calendar view, one of `:month`, `:week`, `:day`, or `:year` (default: `:month`)
- `events` - Array of events; each must respond to `start_attribute` (default: `[]`)
- `start_attribute` - Method called on each event for its start date (default: `:start_time`)
- `end_attribute` - Method called on each event for its end date, enables multi-day events (default: `:end_time`)
- `weekdays_only` - Show only Monday-Friday (default: false)
- `show_date` - Display the day number in each cell (default: true)
- `weekly_title_class` - Extra classes for the day number, aimed at week view (default: nil)
- `day_url` - Year view only. `->(day, events) { url }`; `nil`, or a `nil` return, leaves that day unlinked (default: nil)
- `day_variant` - Year view only. `->(day, events) { :success }`, a name from `Bali::Color::NAMES` (default: nil)
- `month_summary` - Year view only. `->(month, events) { "11" }`, drawn beside the month name (default: nil)
- `hours` - Week view only. A range of whole hours, `8..18`: draws an hour column and every timed event at its time (default: nil, the week of day cells). Not a range within 0..24 raises `ArgumentError`
- `slot_url` - With `hours` only. `->(time) { url }`; each empty half hour links there to create an event. `nil`, or a `nil` return, leaves it plain (default: nil)
- `month_size` - Year view only. How big one miniature month gets: `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: `:md`). Unknown levels raise `ArgumentError`

**Slots:** `header` (navigation with period switch, accepts `route_path:`, `period_switch:`,
`min_date:` / `max_date:`, `drop_params:`, `today:` and `week_range:`, or a block that replaces
it), `footer`.

**«Today» and the week's days.** Both are off by default. `today: true` draws a «Today» link (the
`today` key, «Hoy» in Spanish) beside the title, to the period that holds `Date.current`; like the
arrows it needs `route_path:` and goes disabled when `min_date:` / `max_date:` leave that period
out. `week_range: true` titles a week with the days its grid shows instead of the month of
`start_date` — «16 – 20 de noviembre de 2026», «30 de noviembre – 4 de diciembre de 2026»,
«28 de diciembre de 2026 – 3 de enero de 2027» — counting the weekend only when the grid draws
it. The month names are the locale's `date.month_names` as they come, lowercase in Spanish; the
three shapes are the `bali_view.calendar.header.week_range` keys.

```erb
<% c.with_header(route_path: events_path, today: true, week_range: true) %>
```

**Your own bar.** A block given to `with_header` replaces Bali's bar — arrows, title and switch —
and is drawn in its place, inside the calendar's card and above the grid, so it comes first in the
tab order. That is the way to a switch with a view that is not a calendar («Agenda»), or to links
that follow your own routes:

```erb
<% c.with_header do %>
  <%= render 'events/calendar_toolbar', period: @period %>
<% end %>
```

Outside the year view, the phone template (`request.variant = :mobile`) draws neither: it has
its own day title and arrows, which keep reading `route_path:`, `min_date:` and `max_date:` from
`with_header`. Its year view draws the header like any other, block and «Today» included.

**Template locals.** The day partial is rendered with `events:`, `period:` (the calendar's own
— `:week`, `:month`, `:year`, or `:day` on a phone — not your page's) and `day:`. Whatever the
page worked out once for every day goes in `template_locals:`, and reaches the month and week
grid, the phone's day view and the year view's hover cards alike, so a partial with strict locals
can declare it:

```erb
<%# events/_calendar_day.html.erb %>
<%# locals: (events:, period:, day:, holidays:) %>

<%= render Bali::Calendar::Component.new(
  events: @events, template: 'events/calendar_day',
  template_locals: { holidays: @holidays }
) %>
```

**Week with hours.** `hours: 8..18` on `period: :week` turns the week into an agenda: an hour
column on the left, a line every hour, and each event placed by `start_attribute` /
`end_attribute` at its time and of its length. The range is the least the grid shows: an event at
7:30 or until 19:00 widens it for the whole week, so the days stay aligned with the hour column.

```erb
<%= render Bali::Calendar::Component.new(
  period: :week, start_date: params[:start_time], weekdays_only: true,
  events: @meetings, start_attribute: :starts_at, end_attribute: :ends_at,
  template: 'meetings/calendar_event',
  hours: 8..18,
  slot_url: ->(time) { new_meeting_path(starts_at: time.iso8601) }
) do |c| %>
  <% c.with_header(route_path: meetings_path, today: true, week_range: true) %>
<% end %>
```

- **The template is rendered once per event**, with `events: [event]`, `period: :week`, `day:`
  and your `template_locals:`, inside a block that already shows the event's time
  («10:00 – 11:30», a `<time datetime>`). A day partial written for the month view works as it is.
  Without `template:` a block shows only its time.
- **Overlapping events** split the column into lanes, side by side; a lane is reused as soon as it
  is free. There is no «+N»: five events at the same hour are five narrow lanes. A block narrower
  than 5rem keeps its name in sight and its time for a screen reader only.
- **The block's frame is Bali's** (`.calendar-event`: background, border, padding); the template
  fills it and cannot colour it.
- **Short events** are drawn half an hour long, so their time fits; under an hour the time and
  the content share one line. An event with no end is a half-hour block at its start.
- **Dates and events that run past their day** — a holiday stored as a `Date`, an off-site from
  Tuesday to Thursday, a session from 22:00 to 01:00, an event from midnight to midnight as Outlook
  stores an all-day one — go in an «All day» row above the hours, on every day they touch, the
  template once per event as in the hours. A timed one says its span: «22:00 → 01:00» for a
  night, «Mon 09:00 → Tue 17:00» for anything longer. An event ending at midnight belongs to the
  day before. Without `template:` the row shows only those spans: a date has nothing to show.
- **`slot_url:`** makes each half hour no event touches a link, named for a screen reader
  «Create at 09:30, Monday 16» («Crear a las 09:30, lunes 16»). The callable receives the slot's
  start in `Time.zone`, on the wall clock like the labels: the day the clock goes back, the 10:00
  slot is 10:00, not 09:00.
- **Slots are out of the tab order** (`tabindex="-1"`): the preview's week, 07:00–19:00 on five
  days, has 102, and in the tab order a Friday event sat behind the 78 of Monday to Thursday.
  The pointer and a screen reader's browse mode still reach them; the keyboard does not, so the
  page must offer another way to create — a «New» button beside the calendar.
- Today's column carries a line at the current time while it falls within the grid.
- One hour is `--calendar-hour`, 3rem unless you set it; set it on any ancestor of the calendar
  to make the grid taller or shorter.
- `hours:` changes nothing on a month, a year, or the phone template, which keeps its day list.
- Seven columns do not fit a phone: at 390px a block is 29px wide with one lane and 10–12px
  with several, too narrow to read. A page that phones reach serves the `:mobile` variant there.

**Header bounds.** `min_date:` / `max_date:` (default: nil, no limit) disable the arrow whose
destination period no longer contains the bound — inclusive on the period, so `min_date:
"2020-06-15"` still lets a year view reach 2020 and a month view reach June 2020. The arrow is
drawn disabled (`btn-disabled`, no `href`, `aria-disabled="true"`) rather than removed: measured
at 1440px, removing one arrow shifts the title 25px, half the arrow's 50px.

**Query string round trip.** Every link the header builds carries `route_path`'s query string
with `start_attribute` and `period` merged on top. A host key that depends on the date ends up
stale next to the new one — `?year=2026&date=2027-01-01` — so name it in `drop_params:
%i[year]` and read `date`/`period` back instead. Nothing is dropped by default.

**Year view.** `period: :year` draws twelve miniature months as a density map. A day with no
events is dimmed; a day with events takes the colour `day_variant` returns, and a day holding
more than one gets a `has-multiple` dot in the corner — one colour per day, because only the
host knows which of its own states outranks the others. The `template:` partial is rendered
inside a hover card on the days that have events, with the same locals as the month view
(`events:`, `period:`, `day:` and your `template_locals:`), so one partial serves both. All three lambdas are optional.

```erb
<%= render Bali::Calendar::Component.new(
  period: :year,
  start_date: params[:start_time],
  events: @events,
  template: 'events/calendar_event',
  day_url: ->(day, _events) { events_path(start_time: day, period: :month) },
  day_variant: ->(_day, events) { events.first.status_color },
  month_summary: ->(_month, events) { events.size.to_s }
) do |c| %>
  <% c.with_header(route_path: events_path, period_switch: %i[month year]) %>
<% end %>
```

`weekdays_only` is ignored by the year view: a map that hides Saturdays hides events. The
header's `period_switch:` takes an array as well as a boolean — `true` still means exactly
`%i[week month]`, so the year button has to be asked for.

**The three lambdas run inside the component.** They are called while the grid renders, and for
that whole time ViewComponent points the host view's `@virtual_path` at the component — so a lazy
`t('.count')` written in your partial resolves to `bali_view.calendar.year_grid.count`, not to
your scope, and reports a missing translation. Write the full key:
`t('events.calendar.month_summary', count: events.size)`.

**How a day is painted.** At rest a day with events wears a 20% tint of its `day_variant` colour
with the number in `base-content`; under the pointer it turns the solid colour. `:ghost` has no
colour of its own: it tints with the text at 8%, and at 30% under the pointer, past the 20% a
neutral day wears at rest. There is no hover on a touch screen, so there the tint is the only
look.

**Touch screens.** The first tap on a day that has a hover card opens the card and the second
follows `day_url`, as with any HoverCard whose trigger is a link.

**`month_size` names the size of the MONTH, not of the view**, so `:xs` means small months and
many per row, `:xl` large months and few. How many actually fit is the browser's answer: the level
sets a track minimum and CSS `auto-fit` fills the row against the **container's** width, not the
viewport's. That is why a calendar inside a 400px drawer stacks to one readable column even on a
wide screen, where a viewport breakpoint would have drawn four columns 76px wide. Measured at
1440px, `:xs` fits 7 months per row, `:sm` 5, `:md` 4, `:lg` 3 and `:xl` 2.

Those counts are for the full width. A page with a sidebar leaves the calendar about 1060px at
1440, and there `:md` fits 3 months per row (343px each, 47px day cells) while `:sm` fits 4
(253px, 34px cells) — pick the level for the container the calendar actually sits in. The track
has no maximum on purpose: `auto-fit` counts columns with the track's definite maximum when it
has one, so capping `:md` at `minmax(20rem, 22rem)` drops the full-width count from 4 to 3.

`start_date` and `period` normally arrive from the query string — the header's prev/next
and period links write them back to `route_path` — so both degrade rather than raise:
anything `Date.parse` cannot read becomes `Date.current`, and any period outside
`:month`/`:week`/`:day`/`:year` becomes `:month`. Handing `params[:start_time]` straight to the
component is safe.

The component renders its own `Bali::Card`, so do not wrap it in another one.

#### ImageField

Image preview with an optional file input overlay for uploading/replacing an image, plus a clear button. Hover and keyboard focus reveal the same things: the overlay, its icon and the clear button. The clear button shows only while there is an image to clear, never over the bare placeholder. Clearing hides it, and when the clear button had focus, focus moves to the input.

```erb
<%= form_with(model: @user) do |f| %>
  <%= render Bali::ImageField::Component.new(src: @user.avatar_url, size: :lg) do |c| %>
    <% c.with_input(form: f, method: :avatar) %>
  <% end %>
<% end %>
```

**Options:**
- `src` - URL of the current image; falls back to the placeholder when nil (default: nil)
- `placeholder_url` - Image shown when there is no `src` or after clearing (default: an inline SVG `data:` URI, so rendering requests nothing)
- `size` - One of `:xs`, `:sm`, `:md`, `:lg`, `:xl` (default: `:md`)
- `**options` - Additional HTML attributes for the container (e.g. `class`)

**Slots:** `input` (file input, takes `form:` and `method:`), `clear_button` (override the default clear button).

A custom `clear_button` hides with `opacity-0 pointer-events-none` and reveals with
`group-hover/image-field:` and `group-has-focus-visible/image-field:`, never with `hidden`.
Revealed from `display: none` by `group-has-focus-visible/image-field:`, the button is gone again
by the time Tab reaches it: the input has already blurred. The group is named so a host card
that is a `.group` itself does not reveal it. Whether there is anything to clear is the
component's to decide, for a custom button too. The `with_custom_clear_button` preview has the
classes.

#### RichTextEditor

**Deprecated in v3, removed in v4 — use [BlockEditor](#blockeditor) for new work.** It ships
behind `Bali.rich_text_editor_enabled`, which defaults to `false`: with the flag off the
component renders nothing at all.

TipTap-based rich text editor for editing or displaying HTML content, with a hidden input for form submission.

```erb
<%= render Bali::RichTextEditor::Component.new(
  html_content: @post.body,
  output_input_name: 'post[body]',
  editable: true,
  placeholder: 'Start typing...'
) %>
```

**Options:**
- `html_content` - Initial HTML content to load into the editor (default: nil)
- `output_input_name` - Name of the hidden input that receives the edited HTML (default: nil)
- `editable` - Enable editing; false renders read-only content (default: false)
- `placeholder` - Placeholder text shown when empty (default: "Start typing...")
- `images_url` - Endpoint for image uploads (default: nil)
- `page_hyperlink_options` - Options for internal page hyperlinks (default: `[]`)

Only renders when `Bali.rich_text_editor_enabled` is true.

#### DirectUpload

Uploads files from the browser directly to cloud storage (S3, GCS, Azure) via Active Storage's DirectUpload API, with drag & drop, progress, and client-side validation.

```erb
<%= form_with(model: @document) do |f| %>
  <%= render Bali::DirectUpload::Component.new(
    form: f,
    method: :attachments,
    multiple: true,
    max_files: 5,
    accept: 'application/pdf,image/*'
  ) %>
<% end %>
```

**Options:**
- `form` - Rails form builder object (required)
- `method` - Attachment attribute name, e.g. `:file`, `:images` (required)
- `multiple` - Allow selecting multiple files (default: false)
- `max_files` - Maximum number of files when `multiple: true` (default: 10)
- `max_file_size` - Maximum file size in megabytes (default: 10)
- `accept` - Accepted file types, MIME types or extensions (default: `"*"`)
- `drop_zone` - Show the drag & drop area (default: true)

Files upload as soon as they are chosen. `auto_upload:` is deprecated and removed in 4.0.

Requires Active Storage and CORS configuration on the bucket — see the [DirectUpload setup guide](direct-upload-setup.md). Client-side validation is UX only; always validate on the server.

#### RecurrentEventRuleForm

Form control for building RFC 5545 RRULE strings (e.g. `FREQ=WEEKLY;BYDAY=MO,WE,FR`) with controls for frequency, interval, weekdays, and end conditions.

```erb
<%= form_with(model: @event, builder: Bali::FormBuilder) do |form| %>
  <%= render Bali::RecurrentEventRuleForm::Component.new(
    form: form,
    method: :schedule,
    value: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR;COUNT=10'
  ) %>
<% end %>
```

Also available through the form builder as `form.recurrent_event_rule_field :schedule` or `form.recurrent_event_rule_group :schedule`.

**Options:**
- `form` - The form builder instance (required)
- `method` - The attribute name, e.g. `:schedule` (required)
- `value` - Pre-populate with an existing RRULE string (default: nil)
- `disabled` - Disable all form controls (default: false)
- `skip_end_method` - Hide the "End" section for rules that never end (default: false)
- `frequency_options` - Array of allowed frequencies from `yearly`, `monthly`, `weekly`, `daily`, `hourly` (default: all)

The frequencies left out of `frequency_options` are rendered `disabled` rather than removed, so
the values keep their meaning, and the form opens on the first one that IS allowed — in the
order the select lists them, which is the order above. With no `value:`, the rule an untouched
form would submit is that frequency's (`FREQ=WEEKLY;INTERVAL=1` for a form that opens on
weekly, `FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1` when everything is allowed).

---

### Feedback Components

#### Toast

An `Alert` that closes itself. Put it inside a `ToastContainer` to float it over the
page — positioning is the container's job.

```erb
<%= render Bali::Toast::Component.new(color: :success) do %>
  Changes saved successfully!
<% end %>

<%= render Bali::Toast::Component.new(color: :error, duration: nil) do %>
  <strong>Error:</strong> Please fix the following issues.
<% end %>
```

**Options:**
- `color` - `:neutral`, `:info`, `:success`, `:warning`, `:error` (default: `:info`)
- `duration` - Milliseconds before it closes itself; `nil` never does (default: `3000`)
- `closable` - Render the close button (default: `true`)
- `icon` - `true` for the icon that goes with the colour, a name for a specific one,
  `nil` for none (default: `true`)
- `title`, `style`, `role` - forwarded to `Bali::Alert`

#### Loader

Loading indicator.

```erb
<%= render Bali::Loader::Component.new(size: :lg, color: :primary) %>
```

#### ToastContainer

The fixed stack a `Toast` lives in. Give it the whole flash hash and every key it
recognises comes out as a toast; `Bali::AppLayout` renders one for you.

```erb
<%= render Bali::ToastContainer::Component.new(flash: flash) %>

<%= render Bali::ToastContainer::Component.new(position: :top_end) do |c| %>
  <% c.with_toast(color: :info) { 'One toast.' } %>
<% end %>

<%# Toasts rendered as content land after the flash's and the slot's %>
<%= render Bali::ToastContainer::Component.new(flash: flash) do %>
  <%= render Bali::Toast::Component.new(color: :info) do %>Heads up.<% end %>
<% end %>
```

**Options:**
- `flash` - The flash hash. `notice`/`success` render as success, `alert`/`error`/`danger`
  as error, and `warning`/`info` as themselves; any other key is ignored (default: `nil`)
- `position` - One of `top`/`middle`/`bottom` crossed with `start`/`center`/`end`,
  e.g. `:top_end` (default: `:bottom_end`). In an open Drawer with a title, a top
  position starts under the drawer's header
- `duration` - Passed down to every toast it builds from the flash (default: `3000`)

#### Alert

Inline alert box (DaisyUI `alert`) with an optional title or custom header slot.

```erb
<%= render Bali::Alert::Component.new(title: 'Heads up', color: :warning, style: :soft) do %>
  Your subscription expires in 3 days.
<% end %>
```

**Options:**
- `title` - Header text shortcut; use the `with_header` slot for custom markup (default: `nil`)
- `size` - Text size: `:small`, `:regular`, `:medium`, `:large` (default: `:regular`)
- `color` - Alert color: `:neutral`, `:info`, `:success`, `:warning`, `:error` (default: `:info`).
  daisyUI has no other alert colours; an unknown name raises
- `style` - Alert style: `:soft`, `:outline`, `:dash` (default: `nil`, solid)
- `icon` - `true` for the icon that goes with the colour, a name for a specific one,
  `nil` for none (default: `nil`)
- `closable` - Render a close button wired to the `alert` Stimulus controller (default: `false`)
- `dismiss_id` - Remember the dismissal in localStorage under this key (default: `nil`)
- `duration` - Milliseconds before it closes itself; this is what makes a `Toast` (default: `nil`)
- `role` - `:alert`, `:status` or `:note`. Without it, `:alert` for `color: :error` and
  `:status` for everything else

#### EmptyState

Standard empty state: a centered block with an optional icon in a soft circle, a title, an optional description and an optional CTA. Use it anywhere a section has nothing to show yet (grids, panels, tabs, kanban columns) so every blank state looks the same. `Bali::Table` renders its built-in empty state through this component, so tables and standalone sections match.

```erb
<%= render Bali::EmptyState::Component.new(
      icon: 'inbox',
      title: t('.empty_title'),
      description: t('.empty_description')) do |empty_state| %>
  <% empty_state.with_cta do %>
    <%= render Bali::Link::Component.new(
          name: t('.new'), href: new_thing_path,
          icon: 'plus', variant: :primary, size: :sm) %>
  <% end %>
<% end %>
```

**Options:**
- `title` - Main message (required)
- `description` - Muted secondary line below the title (default: `nil`)
- `icon` - Icon name rendered inside a soft `bg-base-200` circle (default: `nil`)
- `size` - Vertical padding and icon scale: `:sm` (compact, for cells/panels), `:md`, `:lg` (full page) (default: `:md`)
- `**options` - Additional HTML attributes for the wrapper `div` (e.g. `id:`, extra `class:`)

**Slots:**
- `with_cta` - Optional call-to-action (a `Bali::Link`, button, drawer trigger, etc.) rendered below the text

#### FeedbackWidget

Feedback button that opens a `Bali::Drawer` with an embedded Opina iframe, and polls a
badge endpoint for the unread count. The button floats in the bottom-right corner by
default; `trigger: :icon` or `trigger: :labeled` renders it in place, sized for the Topbar.

The embed's JWT is **not** passed in the frame's URL — a bearer credential in a URL is
written to the server's access log, offered in the `Referer` of anything the embed loads,
and kept in browser history. The widget sends it to the frame with `postMessage` once it
has loaded, as `{ type: 'bali:feedback:token', token }`, addressed to the Opina origin and
never to `*`. The Opina instance has to listen for that message; see the migration guide.

Escape pressed inside the embed never reaches the page, so it cannot close the panel by
itself. The embed asks for it with `{ type: 'bali:feedback:close-request' }` posted to its
parent, and the widget closes the drawer the way Escape on the page does. Like every message
from the embed, it is only accepted from the widget's own frame and the Opina origin.

What the URL does carry is `color_scheme`, so the embed can follow the host's theme:
`dark` when `<html>` declares `color-scheme: dark` (or `only dark`) at the moment the panel
opens, as Bali's dark themes do, and `light` for anything else, `light dark` included. Only
the embed's first page receives it, so the embed has to carry it through its own
navigations; an Opina that does not read it ignores it, and the panel stays light.

```erb
<%= render Bali::FeedbackWidget::Component.new(
  project_slug: 'my-project',
  opina_url: 'https://opina.example.com',
  secret: Rails.application.credentials.opina_secret,
  user_id: current_user.idp_id,
  email: current_user.email
) %>
```

`user_id` is the person's account in the identity provider (`idp_id` in the bali-auth apps):
the embed looks the person up by the token's `sub`.

In the Topbar, as one of its actions:

```erb
<% topbar.with_action do %>
  <%= render Bali::FeedbackWidget::Component.new(
    project_slug: 'my-project',
    opina_url: 'https://opina.example.com',
    secret: Rails.application.credentials.opina_secret,
    user_id: current_user.idp_id,
    email: current_user.email,
    trigger: :labeled
  ) %>
<% end %>
```

To open the panel on one report instead of the list (the link in a notice, an email or an
inbox row), give the widget `report_param:`. A page whose address carries
`?<report_param>=<id>` opens the panel on `{opina_url}/embed/feedback_posts/<id>` and takes the
parameter out of the address, so neither a reload nor a back opens it again. An id is letters,
digits, `_` and `-`; any other value is dropped without opening anything.

The address is read on every `turbo:load`, which is when a Turbo visit that follows a redirect,
like the inbox's `open_item`, shows its final address. On a full page load that is the page's
`load`, not its first frame, and it requires the bundle to load as `type: "module"` (or
`defer`), as every fleet app does: with a blocking script Turbo fires it before Stimulus has
connected the widget. A drawer or modal whose response is a whole page at such an address opens
it too: Bali swaps the body in and fires `turbo:load` once the new widget has connected.

From script, the same is
`document.dispatchEvent(new CustomEvent('bali:feedback:open', { detail: { report: 42 } }))`;
without `report` it opens the list, as the button does.

While the host impersonates someone, pass whoever is really acting as `acting_user_id:`, the
same kind of id as `user_id`. The generated token then carries `act: { sub: <acting_user_id> }`
(RFC 8693) beside the impersonated person's `sub`, so the embed can refuse to write in that
person's name. It is not signed when it names `user_id` itself, so bali-auth's `acting_user`
view helper, which is `current_user` while nobody is impersonated, can be passed as it is. It
only reaches a token the widget generates from `secret:`; without it, the token is unchanged.

```erb
<%= render Bali::FeedbackWidget::Component.new(
  project_slug: 'my-project',
  opina_url: 'https://opina.example.com',
  secret: Rails.application.credentials.opina_secret,
  user_id: current_user.idp_id,
  email: current_user.email,
  acting_user_id: acting_user&.idp_id
) %>
```

The badge asks `GET {opina_url}/api/v1/projects/{slug}/badge` with the token as
`Authorization: Bearer`, and opening the panel sends `POST .../badge/read` with the same
header. Read state only persists across page loads with an Opina that keeps it per user
(Grupo-AFAL/opina#106). Until that is deployed nothing changes: Opina ignores the header,
answers the `since` parameter the widget still sends, and 404s the `POST`, which the widget
ignores, so the count clears for the current page only. A `401` (the token outlived
`token_expires_in`) hides the count and stops the polling until the next page load. Above
99 the badge reads "99+", the cap of `Bali::Topbar::IconAction`; the count announced to
screen readers is the real one.

**Options:**
- `project_slug` - The project slug in Opina (required)
- `opina_url` - Base URL of the Opina instance (required)
- `token` - Pre-built JWT token for embed authentication (default: `nil`)
- `secret` - Opina shared secret to generate the token automatically (default: `nil`; either `token` or `secret` is required)
- `user_id` - User ID for token generation, required when using `secret` (default: `nil`)
- `email` - User email for token generation, required when using `secret` (default: `nil`)
- `user_name` - User display name for token generation (default: `nil`)
- `acting_user_id` - Who is really acting while the host impersonates `user_id`, signed into the generated token as `act: { sub: }`; ignored with `token:` (default: `nil`)
- `title` - Drawer header title (default: `nil`, falls back to `bali_view.feedback_widget.title`)
- `token_expires_in` - Token expiry in seconds (default: `3600`)
- `badge_interval` - Polling interval in ms for the badge count (default: `300000`)
- `trigger` - The button that opens the panel: `:floating` (fixed to the bottom-right corner), `:icon` (a round button the height of `Bali::Topbar::IconAction`) or `:labeled` (the icon and `bali_view.feedback_widget.trigger_label`, icon alone below `sm`); any other value raises (default: `:floating`)
- `report_param` - The query parameter of the page's address that opens the panel on a report, `?<report_param>=<id>` (default: `nil`, off)
- `**options` - HTML attributes for the wrapper `div` (e.g. `id:`); `class:` and `data:` are added to the component's own, and a `data: { controller: }` joins `feedback-widget`

---

### Documents & Editors

#### BlockEditor

Notion-style block editor (BlockNote) with rich text, slash commands, mentions, entity references, comments, and PDF/DOCX export. See the [BlockEditor API](../api/block-editor.md) for the full reference.

```erb
<%= render Bali::BlockEditor::Component.new(
  editable: true,
  placeholder: 'Start writing...',
  input_name: 'document[content]',
  initial_content: @document.content,
  mentions_url: '/users',
  export: true
) %>
```

**Options:**
- `initial_content` - Initial document as BlockNote JSON (Hash/Array or JSON string) (default: nil)
- `input_name` - Hidden input name for form submission (default: nil)
- `format` - Serialization format for the hidden input, `:json` or `:html` (default: :json)
- `editable` - Whether the editor accepts input (default: true)
- `placeholder` - Placeholder text for the empty editor (default: nil)
- `upload_url` - Image upload endpoint; `:auto` resolves the engine's upload route (default: :auto)
- `export` - Enable export; `true` for PDF+DOCX or an array like `[:pdf]` (default: false)
- `comments` - Inline comments config hash (`url:`, `user:`, `users:`) (default: false)

See the component class for the full list (`ai_url`, `mentions`, `references_url`, `multi_column`, `table_of_contents`, ...).

#### DocumentEditor

Full-screen document editing overlay wrapping BlockEditor with app bar, table of contents, comments sidebar, version history (preview and restore past versions), auto-save, and Cmd+S manual save.

Comments and export are BlockEditor concerns and travel inside `config:` — passed as
top-level keywords they fall into `**options` and are painted as HTML attributes, with
neither feature enabled and no warning.

```erb
<%= render Bali::DocumentEditor::Component.new(
  title: @document.title,
  initial_content: @document.content,
  document_url: document_path(@document),
  close_url: document_path(@document),
  versions_url: document_versions_path(@document),
  config: {
    comments: { url: '/block_editor_comments', user: current_user_json, users: users_json },
    export: true
  }
) do |editor| %>
  <% editor.with_toolbar do %>
    <span class="badge badge-ghost">Draft</span>
  <% end %>
<% end %>
```

**Options:**
- `title` - Document title shown in the app bar (required)
- `initial_content` - Document content as BlockNote JSON (required)
- `document_url` - URL where saves are PATCHed (required)
- `close_url` - URL for the close button (default: document_url)
- `versions_url` - Version history endpoint; enables the versions panel with preview/restore (default: nil). Pass `:auto` to use the mounted engine's own endpoint (see the content versions section of `engines.md`), which also requires `record:`
- `restore_version_url` - Where a restore is POSTed; also accepts `:auto` (default: `"#{document_url}/restore_version"`)
- `record` - The versioned record, used only to resolve the `:auto` URLs. Without it the history panel does not render
- `editable` - Read-only when false (default: true)
- `auto_save` - Save automatically while editing (default: true)
- `auto_save_delay` - Auto-save debounce in ms (default: 30000)
- `id` - The overlay's `id`, and the prefix of its panel containers' ids (default: none, and the containers are named after `document_url`). Pass one when the same document is open in two editors on one page

See the component class for the full list (`comments`, `export`, `input_name`, `ai_url`, `mentions_url`, `references_url`, ...).

#### DocumentPage

Document-centric page with a three-panel layout: table of contents, read-only BlockEditor content, and a collapsible metadata panel.

```erb
<%= render Bali::DocumentPage::Component.new(
  title: 'Q2 2026 Product Roadmap',
  subtitle: 'Last edited 2 hours ago',
  breadcrumbs: [{ name: 'Documents', href: documents_path }, { name: 'Roadmap' }],
  initial_content: @document.content
) do |page| %>
  <% page.with_title_tag do %>
    <%= render Bali::Tag::Component.new(text: 'Published', color: :success, size: :sm) %>
  <% end %>
  <% page.with_action do %>
    <%= render Bali::Link::Component.new(name: 'Edit', href: edit_document_path(@document), variant: :ghost, icon: 'pencil') %>
  <% end %>
  <% page.with_metadata do %>
    <p>Owner: Ana</p>
  <% end %>
<% end %>
```

**On top of [the shared surface](#the-shared-surface)** (`DocumentPage` is a page template;
its options live there too):
- `initial_content` - BlockNote JSON; renders the editor and TOC when present (default: nil)
- `toc_open` / `metadata_open` - Initial panel visibility (default: true)
- `with_metadata` / `with_subheader` slots, plus any leftover keyword becoming an HTML
  attribute on the container

The content slot is `with_body`, like the other four. It was called `with_preview` in v2 —
that name still works and warns through `Bali.deprecator` until 4.0. With `initial_content`
the three-panel layout takes over and `body` is not rendered; the `sidebar` slot is the
simple layout's only, since the panels are the wide layout's own columns.

---

### Page Templates

#### The shared surface

The five page templates (`DashboardPage`, `DocumentPage`, `FormPage`, `IndexPage`,
`ShowPage`) include `Bali::PageComponents::Shared`, which is where every option and slot
below is defined. Learn it once; the per-component sections that follow only list what each
one adds.

**Options:**
- `title` - Page title (required)
- `subtitle` - Text under the title (default: nil)
- `breadcrumbs` - Array of `{ name:, href:, icon: }` hashes (default: [])
- `back` - Back link, e.g. `{ href: path }` (default: nil)
- `max_width` - Content width: `:sm` (`max-w-xl`), `:md` (`max-w-3xl`), `:lg`
  (`max-w-5xl`), `:xl` (`max-w-7xl`), `:"2xl"` (`max-w-screen-2xl`) or `:full`. The default
  is `:full` — a no-op, so the page is as wide as the container the app already put it in —
  except `FormPage` (`:md`), because a single column of fields stretched across a wide
  screen is the wrong shape. An unknown value raises `ArgumentError`.
- `sidebar_width` - Share of the grid the sidebar takes when the `sidebar` slot is filled:
  `:default` (a third), `:narrow` (a quarter) or `:wide` (a half). Below `lg` the sidebar
  always stacks under the body.
- `context` - Where the page is rendering: `:auto` (default), `:page` or `:drawer`. See
  [One view for the page and the drawer](#one-view-for-the-page-and-the-drawer).
- `heading` - Element of the title: `:h1`..`:h6`, semantic only — the size does not follow
  the level. The default `nil` lets `context` decide: `h1` on a page, `h2` inside a drawer,
  because the page underneath keeps the document's `h1`. An explicit value always wins; an
  unknown one raises `ArgumentError`.
- `secondary_actions_width` - Width of the `⋯` menu, on `Bali::Dropdown`'s scale: `:sm`
  (w-40), `:md` (w-52, default), `:lg` (w-64), `:xl` (w-80). An unknown value raises
  `ArgumentError`.
- `secondary_actions_aria_label` - Accessible name of the `⋯` trigger, which shows only an icon
  (default: `bali_view.page_components.secondary_actions.button_label`, "More actions")

**Slots:**
- `with_action` (many) - Primary actions, top right
- `with_secondary_action` (many) - Actions that live in the `⋯` menu next to them; see
  [Secondary page actions and export](#secondary-page-actions-and-export)
- `with_export(url:, formats:, params:)` - Export section inside that same `⋯`
- `with_title_tag` (many) - Badges rendered beside the title
- `with_title_mark` - An icon or avatar before the title; see `PageHeader`'s slot of the same name
- `with_nav` - Second-level navigation between the header and the body; see
  [Two-level navigation](#two-level-navigation-nav-slot)
- `with_body` - The page content, `mt-6` under whatever precedes it
- `with_sidebar` - Right-hand column; turns the body into the two-column grid

#### DashboardPage

Dashboard layout with page header, stat cards grid, and a body area for charts and cards.

```erb
<%= render Bali::DashboardPage::Component.new(title: 'Dashboard', subtitle: 'Welcome back, Ana') do |page| %>
  <% page.with_action do %>
    <%= render Bali::Button::Component.new(name: 'Export', variant: :ghost, icon: 'download') %>
  <% end %>
  <% page.with_stat(label: 'Total Movies', value: '1,234', icon: 'film', color: :primary) %>
  <% page.with_stat(label: 'Revenue', value: '$45.2K', icon: 'dollar-sign', color: :success, change: '+12.5%') %>
  <% page.with_body do %>
    <%= render Bali::Card::Component.new(style: :bordered) { 'Recent activity...' } %>
  <% end %>
<% end %>
```

**On top of [the shared surface](#the-shared-surface):**
- `stats_columns` - Stat cards per row: 2, 3, or 4 (default: 4)
- `with_stat(label:, value:, icon:, change:, color:, href:)` - One `Bali::StatCard` per
  call. `change` becomes the card's footer; `href` makes that whole card a link (the
  StatCard renders as an `<a>`).

The `nav` slot lands between the header and the stats.

#### IndexPage

Standard listing page with breadcrumbs, title, action buttons, and a body area for tables.

```erb
<%= render Bali::IndexPage::Component.new(
  title: 'Movies',
  subtitle: '24 movies total',
  breadcrumbs: [{ name: 'Dashboard', href: root_path, icon: 'home' }, { name: 'Movies' }]
) do |page| %>
  <% page.with_action do %>
    <%= render Bali::Link::Component.new(name: 'New Movie', href: new_movie_path, variant: :primary, icon: 'plus') %>
  <% end %>
  <% page.with_body do %>
    <%# DataTable goes here %>
  <% end %>
<% end %>
```

Nothing beyond [the shared surface](#the-shared-surface).

The body takes the DataTable **bare**: the surface travels with the DataTable's content
slot, so wrapping it in a `Bali::Card` produces a card inside a card in grid mode. The
canonical composition — page chrome plus a DataTable with the seven toolbar control
families, row selection and pagination — is the `Complete` scenario of the IndexPage
preview (`bali/index_page/complete` in Lookbook). Copy that.

#### ShowPage

Record detail page with breadcrumbs, title with tags, actions, and an optional two-column layout with sidebar.

```erb
<%= render Bali::ShowPage::Component.new(
  title: 'The Matrix',
  subtitle: 'Added 2 days ago',
  breadcrumbs: [{ name: 'Movies', href: movies_path }, { name: 'The Matrix' }],
  back: { href: movies_path }
) do |page| %>
  <% page.with_title_tag do %>
    <%= render Bali::Tag::Component.new(text: 'Released', color: :success, size: :sm) %>
  <% end %>
  <% page.with_action do %>
    <%= render Bali::Link::Component.new(name: 'Edit', href: edit_movie_path(@movie), variant: :ghost, icon: 'pencil') %>
  <% end %>
  <% page.with_body do %>
    <%= render Bali::Card::Component.new(style: :bordered) { 'Details...' } %>
  <% end %>
  <% page.with_sidebar do %>
    <%= render Bali::Card::Component.new(style: :bordered) { 'Stats...' } %>
  <% end %>
<% end %>
```

**On top of [the shared surface](#the-shared-surface):**
- `height` - `:content` (default) lets the body grow with its content and the page scroll.
  `:full` makes the body fill what the header leaves of the screen, for a body that is one
  panel reaching the bottom of it, such as a chat. It is the recipe of
  [SplitView's `height: :full`](master-detail.md#filling-the-screen-height-full):
  `height: 100%` and a flex chain, no measured offset. So it needs
  `Bali::AppLayout::Component.new(viewport_locked: true)`, with the page rendered straight into
  `layout.with_body` and no wrapper in between; with no bounded ancestor it fills nothing. The
  body becomes a flex column of definite height, so the panel takes it with `h-full`. The
  `sidebar` grid is not part of the chain: with a sidebar the body fills and its two columns
  keep their content height. Inert below `lg`; an unknown value raises `ArgumentError`. The
  `bali/show_page/full_height/default` scenario in Lookbook is the whole pairing.

#### FormPage

New/edit page that wraps form content in a centered Card, with an optional sidebar column for help text.

```erb
<%= render Bali::FormPage::Component.new(
  title: 'New Movie',
  breadcrumbs: [{ name: 'Movies', href: movies_path }, { name: 'New' }],
  back: { href: movies_path }
) do |page| %>
  <% page.with_body do %>
    <%= form_with model: @movie do |f| %>
      <%# form fields %>
    <% end %>
  <% end %>
  <% page.with_sidebar do %>
    <p class="text-base-content/70">Tips for filling out this form.</p>
  <% end %>
<% end %>
```

**On top of [the shared surface](#the-shared-surface):**
- `card` - Wrap the body in a Card. Defaults to `nil`, which lets `context` decide: a page
  gets the Card, a drawer does not. An explicit `true`/`false` always wins. `max_width`
  defaults to `:md` here.

#### One view for the page and the drawer

`context:` lets one template serve a full page and a Modal/Drawer, so a `new`/`edit`/`show`
view does not need an `if drawer_request?` around two nearly identical renders.

```erb
<%= render Bali::FormPage::Component.new(
  title: t('.title'),
  back: { href: movies_path }
) do |page| %>
  <% page.with_body do %>
    <%= render 'form', movie: @movie, drawer: page.drawer? %>
  <% end %>
<% end %>
```

| value | meaning |
|---|---|
| `:auto` | the default: ask the request |
| `:page` | full page chrome, whatever the request says |
| `:drawer` | overlay chrome, whatever the request says |

In a drawer the component drops the **breadcrumbs**, the **back button** and — on `FormPage`
— the **Card**, and lowers the **title** from `h1` to `h2`. The first two are ways out of a
page, and a drawer is closed rather than left; the Card is the panel the drawer already
draws; and the page underneath keeps the document's `h1`, so the panel's title steps down
one level instead of duplicating it. They are dropped even when passed, which is the point:
the one surviving call site passes `back:`.

**How `:auto` decides.** It asks the view context for `drawer_request?`, which
`Bali::LayoutConcern` defines as `params[:layout] == "false"` and exposes as a helper — so
the component never reads `params` itself. An app that already declares its own
`drawer_request?` helper is detected with no change to its controllers; a view context with
no such helper (a Lookbook preview, a unit test) renders a page.

```ruby
class ApplicationController < ActionController::Base
  include Bali::LayoutConcern
end

module Admin
  class BaseController < ApplicationController
    # NOT `layout 'admin'` — a `layout` call in a subclass overrides the concern's and
    # takes the layout skipping with it.
    self.conditional_layout = 'admin'
  end
end
```

**The concern overrides in BOTH directions, and only one of them is obvious.** Downward is
the line in the snippet: a `layout "admin"` in a subclass wins over the concern's and takes
the layout skipping with it, so declare it as `self.conditional_layout`. A **conditional**
`layout "x", only: :full` does not escape that either, and its shape is worse: `only:`/
`except:` generates an *instance* method `_conditional_layout?`, and the `_layout` the
concern installs on `ApplicationController` calls that same method by dynamic dispatch — so
the condition switches off the concern for the controller's *other* actions too, which fall
to `layouts/application` without ever calling `conditionally_skip_layout`. A per-action
layout is written as an override instead, because `conditional_layout` is a `class_attribute`
and cannot vary by action:

```ruby
def conditionally_skip_layout
  action_name == 'full' ? 'app_layout_preview' : super
end
```

Upward is the one that surprised an app in production: `layout :a_symbol` compiles to *"call
the method; if it returns `nil`, look up `layouts/<implied name>` and only if THAT misses,
call `super`"*, and
since the concern is included in `ApplicationController` the implied name is `application` —
a template every app has. The lookup always hits, so **`super` never runs and any `layout`
declared by an ancestor is unreachable**, gem-supplied ones included.

The one every Hotwire app has is turbo-rails', which declares
`layout -> { "turbo_rails/frame" if turbo_frame_request? }` on `ActionController::Base`. The
concern answers the frame itself (#1097), so a `Turbo-Frame` request gets
`turbo_rails/frame` rather than the full application shell — an app that supplies its own
`app/views/layouts/turbo_rails/frame.html.erb` still wins. Precedence is **drawer, then
frame, then `conditional_layout`**: `false` is smaller than the frame layout and a response
headed for a `#main-drawer` does not want even its `<html>`, while an admin shell inside a
frame is exactly the duplicated chrome a frame exists to avoid. Any *other* layout an
ancestor declares still needs the host to name it in `conditional_layout`.

**Escape hatches.** `card:` and `heading:` always win, `card: true` or `heading: :h1`
inside a drawer included. For the breadcrumbs and the back button the hatch is
`context: :page`, which restores the whole page chrome inside a drawer request;
`context: :page, card: false` combines them.

**When you still have to branch.** `page.drawer?` is public and yielded with the component,
for differences that are behavioural rather than chrome — a Cancel that closes an overlay and
a Cancel that navigates are two different elements. Pass it into partials rather than reading
`params` there.

#### Secondary page actions and export

All five page components (`IndexPage`, `ShowPage`, `FormPage`, `DashboardPage`,
`DocumentPage`) share one hole for **secondary** actions: a `⋯` menu rendered next to the
primary action, inside the same group. Use it for what acts ON the page but does not
deserve a button of its own — export, import, print.

```erb
<%= render Bali::IndexPage::Component.new(title: 'Movies') do |page| %>
  <% page.with_action do %>
    <%= render Bali::Link::Component.new(name: 'New Movie', href: new_movie_path, variant: :primary) %>
  <% end %>

  <% page.with_export(url: movies_path) %>
  <% page.with_secondary_action(name: 'Import', icon: 'upload', href: import_movies_path) %>

  <% page.with_body do %>
    <%# DataTable goes here %>
  <% end %>
<% end %>
```

`with_secondary_action(**options, &block)` takes the same options as
`Bali::Dropdown#with_item` (`href:`, `icon:`, `method:`, `tag: :link | :button |
:title`, `authorized:`), because it *is* an item of that dropdown. The `⋯` is not rendered
when nothing is declared — a button that opens an empty menu is a bug.

The menu is `w-52` and its trigger is called "More actions" unless the page says otherwise.
Widen it when the items are sentences, and name what they act on when "more actions" alone
does not say (#1230):

```erb
<%= render Bali::IndexPage::Component.new(
  title: 'Session calendars',
  secondary_actions_width: :xl,
  secondary_actions_aria_label: 'More calendar actions'
) do |page| %>
  <% page.with_secondary_action(name: 'View approval flow', icon: 'eye',
                                href: '/calendars/2026/approval_flow') %>
  <% page.with_secondary_action(name: 'Publish 4 pending or failed notices', icon: 'send',
                                href: '/calendars/2026/notices', method: :post) %>
<% end %>
```

**`with_export(url:, formats: %i[csv excel pdf], params: nil)`** renders a section titled
*Export filtered* with one item per format. The name is a promise the links keep: each href
carries the same slice of data the user is looking at — filters, search, sort, grouping and the applied
saved view — merged from the current query string. Three parameters are deliberately dropped
(`Bali::DataTable::ToolbarHref::TRANSIENT_PARAMS`): `page`, because exporting page 3 of a
listing is never what "export" means, and the one-shot orders `clear_filters` and
`clear_search` — the first *deletes* the user's stored filters on the server as a side effect of
the click. Pass `params: {}` to opt out and export everything on purpose, or an explicit hash to
override. `formats:` takes one or more of `:csv`, `:excel`, `:pdf` and `:json`, as symbols or
strings, in the order the items should appear; an empty list or an unknown format raises
`ArgumentError`.

Export is **not** a DataTable toolbar control. It acts on the page, not on how the listing
looks, which is also what gives import and print somewhere to land later. Because the `⋯`
lives in the PageHeader — outside the node a filter submit's turbo-stream replaces — the
links carry an `export-links` Stimulus controller that re-syncs their hrefs from
`window.location`, on connect and on `turbo:load` / `turbo:before-stream-render` /
`turbo:submit-end`. A stream render is not a visit, so `turbo:load` alone never fires for
the case that matters and the first filter would freeze the links on the slice of the
initial page load — the exact bug they exist to fix. The re-sync **merges** over the link's
own query string rather than replacing it, so params baked into `url:` survive, and it is
switched off entirely when you passed `params:` yourself: that href is your decision, not a
photo of the URL.

The host still has to answer the format: a controller whose `respond_to` only declares
`html` returns **406** for `?format=csv`.

#### Two-level navigation (`nav` slot)

All five page templates accept a `nav` slot rendered **between the PageHeader and the body**
(in `DashboardPage`, before the stat cards) with standardized spacing (`mt-4`), so section
navigation no longer needs to be embedded in the body by hand. `FormPage` and `DocumentPage`
gained it in v3, when the slot moved into `PageComponents::Shared`.

The recommended recipe for hubs with two navigation levels:

- **Level 1** - `Bali::Tabs style: :border` (icon + label, default size), one tab per section.
- **Level 2** - `Bali::Tabs style: :box, size: :sm` (no icons), one tab per sub-section.
- Both levels use `href:` tabs (full-page navigation, active tab auto-detected from the
  current path) and keep the active section **in the PATH**, never in the query string —
  GET filter forms would drop it otherwise.

```erb
<%= render Bali::ShowPage::Component.new(title: @project.name, back: { href: projects_path }) do |page| %>
  <% page.with_nav do %>
    <%= render Bali::Tabs::Component.new(style: :border) do |tabs| %>
      <% tabs.with_tab(title: t('.summary'), icon: 'layout-dashboard', href: project_path(@project)) %>
      <% tabs.with_tab(title: t('.quality'), icon: 'shield-check', href: project_quality_path(@project, section: 'tests')) %>
    <% end %>

    <%# Second level, shown within the active section %>
    <div class="mt-2">
      <%= render Bali::Tabs::Component.new(style: :box, size: :sm) do |tabs| %>
        <% tabs.with_tab(title: t('.tests'), href: project_quality_path(@project, section: 'tests')) %>
        <% tabs.with_tab(title: t('.defects'), href: project_quality_path(@project, section: 'defects')) %>
      <% end %>
    </div>
  <% end %>
  <% page.with_body do %>
    <%# Section content %>
  <% end %>
<% end %>
```

See the `IndexPage` "With nav" preview in Lookbook for a rendered example.

---

### Utilities

#### ThemeSampler

Lookbook-only preview gallery that renders Bali components (buttons, tags, cards, alerts, form inputs) under a DaisyUI theme to compare color palettes at a glance.

```erb
<%# Not a renderable component — browse it in Lookbook instead: %>
<%# http://localhost:3001/lookbook/preview/bali/theme_sampler/costa_norte %>
```

**Options:**
- None — there is no `Bali::ThemeSampler::Component` class; it exists only as a Lookbook preview (`app/components/bali/theme_sampler/preview.rb`) using a theme-specific layout (e.g. Costa Norte).

---

## Custom CSS Classes

Add custom classes with the `class` option:

```erb
<%= render Bali::Card::Component.new(class: 'my-custom-class hover:shadow-lg') %>
```

Classes are merged with component's default classes.

---

## Data Attributes for Stimulus

Pass data attributes for Stimulus controllers:

```erb
<%= render Bali::Button::Component.new(
  name: 'Toggle',
  data: {
    controller: 'toggle',
    action: 'click->toggle#switch',
    toggle_target: 'button'
  }
) %>
```

---

## Component Composition

Build complex UIs by composing multiple components:

```erb
<%= render Bali::Card::Component.new(style: :bordered) do |card| %>
  <% card.with_header { "User Profile" } %>

  <div class="flex items-center gap-4">
    <%= render Bali::Avatar::Component.new(src: @user.avatar, size: :lg) %>
    <div>
      <h3 class="font-bold"><%= @user.name %></h3>
      <%= render Bali::Tag::Component.new(text: @user.role, color: :info) %>
    </div>
  </div>

  <% card.with_actions do %>
    <%= render Bali::Button::Component.new(name: 'Edit', variant: :ghost) %>
    <%= render Bali::Button::Component.new(name: 'Message', variant: :primary) %>
  <% end %>
<% end %>
```

---

## Lookbook Previews

Browse all components and their variations in Lookbook:

```bash
cd test/dummy && bin/dev
```

Open [http://localhost:3001/lookbook](http://localhost:3001/lookbook)

Each component has interactive previews showing:
- All variants and sizes
- Slot usage examples
- State variations (loading, disabled, etc.)
- Real-world use cases

---

## Best Practices

### DO

- Use semantic variants (`:success` for confirmations, `:error` for destructive actions)
- Compose components rather than duplicating HTML
- Use slots for complex content
- Pass data attributes for Stimulus integration

### DON'T

- Mix raw HTML with DaisyUI classes when a component exists
- Override component styles with inline styles
- Use `Button` for navigation (use `Link` instead)
- Skip accessibility attributes (components handle most, but add `aria-label` when needed)

---

## Next Steps

- [FormBuilder Guide](form-builder.md) - Enhanced form helpers
- [Component Patterns](../reference/component-patterns.md) - Internal patterns for contributors
- [Accessibility Guide](accessibility.md) - WCAG compliance details
