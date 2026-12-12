# Master-Detail Screens

The inbox shape: a list of items on the left, the detail of the selected one on
the right. Clicking a row swaps only the right column, so the list keeps its
scroll position and its highlight — which is the whole reason to build the
screen this way instead of navigating to a detail page.

`Bali::SplitView::Component` owns the grid, the Turbo Frame around the detail,
the Stimulus controller that moves the highlight — **and the listing**. The
detail pane stays completely yours.

- Live examples: `/lookbook/preview/bali/split_view/default` (the structured
  listing, with live filter pills), `.../multi_filters`, `.../full_height/default`
  (inside a locked AppLayout), `.../frame_options` (scrolling to the detail when
  stacked), `.../collapsible` (the detail sliding in) and `.../custom_master`
  (the escape hatch)
- Working reference in the dummy app: `test/dummy/app/controllers/split_views_controller.rb`
  and `test/dummy/app/views/split_views/` — the whole Rails side in one action.

---

## The shape

```erb
<%= render Bali::SplitView::Component.new(frame_id: "inbox-detail") do |split| %>
  <% split.with_list(header: t("inbox.title"), count: @pagy.count,
                     selected: params[:selected], pagy: @pagy) do |list| %>
    <% @items.each do |item| %>
      <% list.with_item(id: item.id,
                        href: inbox_path(selected: item.id, **@filters),
                        title: item.title,
                        subtitle: item.subtitle,
                        icon: item.icon,
                        meta: l(item.due_on, format: :short),
                        meta_color: (:error if item.overdue?)) do |row| %>
        <% row.with_tag(text: item.kind_label, color: :info) %>
      <% end %>
    <% end %>
  <% end %>

  <% if @selected %>
    <% split.with_detail do %>
      <%= render "detail_pane", item: @selected %>
    <% end %>
  <% else %>
    <% split.with_empty_detail do %>
      <%= render Bali::EmptyState::Component.new(
        title: t("inbox.detail.none.title"),
        description: t("inbox.detail.none.description"),
        icon: "inbox"
      ) %>
    <% end %>
  <% end %>
<% end %>
```

**Nothing above says how a row is wired.** `data-turbo-frame`,
`data-split-view-target`, `data-action` and `aria-current` are written by the
component — they were the same four attributes in every host template, and one
of them missing meant a row that silently reloaded the whole page.

**Options on the SplitView**

- `frame_id` (required) — id of the detail Turbo Frame. Rows point at it with
  `data-turbo-frame`, so it has to be unique in the page.
- `master_width` — width of the left column from `lg` up. A CSS length or
  percentage (`"420px"` default, `"24rem"`, `"30%"`). Anything more expressive
  goes in your own stylesheet, overriding `--bali-split-master-width`.
- `advance` — emit `data-turbo-action="advance"` on the frame so a row click
  pushes its URL into the history and the selection is deep-linkable
  (default: `true`).
- `frame_options` — HTML attributes for the detail `<turbo-frame>` itself;
  the rest of the options go to the container. `class:` is added to the
  component's and `data:` merged into it key by key, so the `turbo_action` of
  `advance` stays unless you name one, which wins; `id:` raises, because the
  frame's id is `frame_id`. See
  [Bringing the detail into view on a phone](#bringing-the-detail-into-view-on-a-phone).

**Slots on the SplitView**

- `list` — the structured listing. **The way to build a master.**
- `master` — the free-form left column. The escape hatch, unchanged and still
  supported; see [When `list` does not fit](#when-list-does-not-fit).
- `detail` — what the server renders for the current selection.
- `empty_detail` — shown inside the frame when there is no selection. Ignored
  when `detail` is present.

Below `lg` the two panes stack, master on top. That needs no JavaScript and no
option; see [Bringing the detail into view on a phone](#bringing-the-detail-into-view-on-a-phone)
to scroll to the detail after a click, and
[Full-page detail on a phone](#full-page-detail-on-a-phone) for the other mobile
behaviour.

---

## Filling the screen: `height: :full`

By default (`height: :content`) the split grows with its content and the page
scrolls — fine for a listing embedded in a longer page. `height: :full` gives you
the other shape, the one an inbox wants: the split fills the screen and **each
pane scrolls on its own**, so the list and the detail move independently and
neither takes the page with it.

```erb
<%= render Bali::AppLayout::Component.new(viewport_locked: true) do |layout| %>
  <% layout.with_body do %>
    <%= render Bali::SplitView::Component.new(frame_id: "inbox-detail", height: :full) do |split| %>
      <%# … %>
    <% end %>
  <% end %>
<% end %>
```

**That pairing is the recipe, not a suggestion.** `:full` is `height: 100%` and a
flex chain — there is no measured offset, no `calc(100dvh - 17rem)` and no
JavaScript anywhere in it. A percentage height needs an ancestor with a definite
one, and `AppLayout viewport_locked: true` is what provides it: the body stops
scrolling and `<main>` becomes the bounded box. **Without a bounded ancestor
there is nothing to fill and `:full` does nothing** — visibly, not subtly. That
is the honest failure, and it is deliberate: a component that guessed at the
height of your chrome would be wrong on every screen that does not look like the
one it was written for.

The split must be a **direct child** of the layout's body container. A wrapper in
between is another link with `height: auto`, and the fill dies there — give that
wrapper `h-full min-h-0` if you need one.

**Below `lg` it does nothing**, on purpose. The panes are stacked one above the
other there, and two stacked panes cannot both fill one screen: a master and a
detail would fight over the same viewport. Stacked keeps the ordinary page
scroll, which is what a phone wants anyway.

**`max_height:` is for `:content`.** In `:full` the flex chain decides the list's
height, so `--bali-split-master-max-h` is dropped — a cap of
`calc(100dvh - 20rem)` inside a pane that is already exactly as tall as it should
be would only make it shorter.

**Infinite scroll gets bigger, not different.** A full-height pane is taller than
a capped one, so one page of rows often does not fill it; the sentinel stays in
view and keeps asking until it does. The scroll container changed size, not
identity, and the observer is rooted on it either way — but it does mean a small
`limit:` turns the first paint into a chain of serial fetches, so size it to the
pane rather than to the capped list it used to be.

### Without a bounded ancestor: `height: :screen` or a length

When the page around the split does not lock the viewport, two more heights
give each pane the whole height the same way `:full` does:

- **`height: :screen`** fills from the split's top edge to the bottom of the
  window: `calc(100dvh - <top>)`, where `<top>` is the split's offset in the page,
  kept right by a small controller (`split-view-screen`) as a resize or a banner
  above it moves it. `dvh` follows a phone browser's bars. It never goes below
  `--bali-split-min-h` (28rem by default), so a short window scrolls the page
  instead of squeezing the panes. A page that keeps room below the split — its
  own bottom padding — says how much with `--bali-split-bottom` (0 by default),
  set once in the layout's CSS: `calc(100dvh - <top> - var(--bali-split-bottom))`,
  so the split ends where the padding starts and the page does not scroll.
  Another container that should run to the bottom of the window — not a split —
  gets the same measurement from the `screen-top` utility controller
  ([Controllers](controllers.md#screen-top)), in `--bali-screen-top`; `split-view-screen`
  is the split's own and not meant for other markup.
- **A CSS length** — `height: "640px"`, `"40rem"`, `"70vh"` — is a fixed height.
  Validated like `master_width:`: one number and one unit.

Both apply from `lg` up. Below it the panes stack and the page scrolls, as with
`:content`; a `collapsible:` detail is a full-screen sheet there anyway.

### Two columns of the same width: `master_width: :equal`

`master_width: "50%"` gives the master half the width and the detail the half
minus the gap. `:equal` splits what the gap leaves, so the two columns match to
the pixel, with or without `collapsible:` (its slide still animates). The gap is
`--bali-split-gap` (1rem): change it there, not with a `gap-*` utility, or the
halves stop matching.

```erb
<%= render Bali::SplitView::Component.new(frame_id: "flow-detail", master_width: :equal,
                                          height: :screen, collapsible: true) do |split| %>
```

---

## The list

**Options on `with_list`**

- `header` / `count` — the listing's own title and counter.
- `selected` — the id of the selected record. Compared against each item's `id:`,
  so the "is this the current row?" expression is written once instead of per row.
- `pagy` — a Pagy object. Drives both the no-JS pagination controls and the page
  infinite scroll fetches next.
- `next_url` — an explicit next page, for a listing that pages without Pagy. Wins
  over the one derived from `pagy`.
- `infinite_scroll` — `false` keeps the pagination controls and mounts no
  observer, for a listing short enough that paging is a click.
- `item_name` / `max_height` — passed to the pagination summary, and to
  `--bali-split-master-max-h` on the scroll area.

`with_empty_state` replaces the rows when there are none — see
[Two empty states, not one](#two-empty-states-not-one) for why the words are
yours and not the component's.

`with_group` puts runs of rows under headings — see
[Grouping](#grouping) below.

**Options on `with_item`**

| | |
|---|---|
| `title` | **Required.** The row's line of text. |
| `href` | **Required.** The URL that selects this row, and the one the selection deep-links to. |
| `id` | Compared with the list's `selected:`; also the row's DOM id. Without it a row can never be current. |
| `subtitle` | Second line, truncated. |
| `icon` | Leading icon. |
| `meta` | Trailing column — a date, a count. |
| `meta_color` | `:error`, `:warning` (`:success` and `:primary` are deprecated, removed in 4.0). The overdue case both source listings paint red. |
| `with_tag(text:, color:)` | Any number of badges above the title. |
| a block | Free content under the subtitle, for whatever the fields do not name. |

### Where these fields come from

The set is the union of the two production listings this was generalised from —
gobierno-corporativo's inbox and afal-apps' inbox widget — rather than a copy of
either:

| Element | gc inbox | afal-apps widget | In the API |
|---|---|---|---|
| Title | yes | yes | `title:`, required |
| Subtitle | yes | yes | `subtitle:` |
| Leading icon | no — tags carry the kind | yes | `icon:`, optional |
| Tags | two (kind + urgency) | none | `with_tag`, any number |
| Trailing date | yes, neutral | yes, **red when overdue** | `meta:` + `meta_color:` |
| Header + count | yes | yes | `header:` + `count:` |
| Bordered card around it | yes | yes | rendered by the component |
| Urgency dot | yes | no | the block |
| Requester avatar | yes | no | the block |
| Grouping with a per-group count | yes (by urgency) | yes (by kind) | `with_group`, see [Grouping](#grouping) |

The two rows disagree about almost everything except the title and the subtitle,
which is why the rest is optional and why the block exists at all.

---

## Grouping

Both source listings group — gc by urgency, afal-apps by kind — and both put the
group's own total next to the heading. `with_group` is that shape:

```erb
<% @items.group_by(&:kind).each do |kind, rows| %>
  <% list.with_group(key: kind, label: t("inbox.kinds.#{kind}"),
                     count: @totals[kind]) do |group| %>
    <% rows.each do |item| %>
      <% group.with_item(id: item.id, href: inbox_path(selected: item.id),
                         title: item.title, subtitle: item.subtitle) %>
    <% end %>
  <% end %>
<% end %>
```

**The row call does not change.** It moves from `list.with_item` to
`group.with_item` and takes the same keywords; the frame, the target, the action
and the selection are injected through the group exactly as they were through the
list. It is also either/or: rows and groups in the same list would render the
loose ones above the first heading, belonging to no group, so the component
raises instead.

**`count:` is the group's total, not the rows on screen.** The server knows it —
one `GROUP BY` — and the client cannot, because it only ever holds the pages
loaded so far. That is what keeps the number honest while rows keep arriving
under it, and it is why a merged page needs no recount.

### What grouping asks of the query

**Order by the group key first.** `order(:kind, :created_at)`, not
`order(:created_at)`.

This is the one requirement, and it is the whole reason grouping waited for a
design. Infinite scroll appends *pages*, and a page is whatever the server put in
it. Ordered by the group, a page boundary can only ever fall inside **one**
group: the last one on a page is continued by the first one on the next, and
everything else on the new page is a group that has not been seen. That single
seam is what the controller merges — the arriving heading is dropped and its rows
join the group already on screen, so the reader sees one heading with its rows
arriving under it.

Ordered by anything else the same group comes back on page 1, page 3 and page 4,
and there is no single seam to merge. The component does **not** try to fix that
by hunting for an earlier heading to file the rows under: that would move rows out
of the order the server sent them in, silently, which is a worse bug and a much
quieter one than a repeated heading. So the repeat stays visible and the console
says what caused it:

> [split-view-list] the appended page repeats done, which means the listing is not
> ordered by its group key.

### The markup contract

Each group carries `data-split-view-group-key`, which is what the arriving page is
matched on, and its rows sit in a `.split-view-group-rows` container so the merge
can move them without disturbing the heading. The heading is `position: sticky`
inside the scroll area with an opaque background — twenty rows into a run the
reader still has to be able to tell which run they are in — and names the group
through `role="group"` + `aria-labelledby` pointing at itself, so a screen reader
announces the same words a sighted reader sees, once.

The heading's id is derived from the key and carries a short digest of it, because
a slug alone is not an identity: `"Warner Bros"` and `"Warner Bros."` both
parameterize to `warner-bros`, and a key with no ASCII word characters
parameterizes to nothing at all. Two groups sharing an id is not just invalid HTML
— `aria-labelledby` then resolves to the other group's heading and the second
group is announced under the first one's name.

The two pieces of text in the heading are written with a translucent
`text-base-content/*` token, so what a reader gets is the token composited over
the band. `/70` for both: `/50` composites to 3.33:1 on the light theme and
2.96:1 on `afal`, under AA's 4.5 for 12px text.

Because the heading is sticky, the rows carry a `scroll-margin-top` the height of
the band. Without it the browser aligns a row it scrolls into view — for a
keyboard tab, or a deep link — flush with the top of the scroll area, which is
exactly where the band is, and the top of that row disappears behind it.

---

## The Rails side

One action renders both the full page and the frame response. There is no
second controller and no `respond_to` block: Turbo asks for the same URL and
extracts the matching frame from the reply.

```ruby
class InboxController < ApplicationController
  def show
    @items    = current_user.inbox_items.then { |scope| filter(scope) }
    @selected = @items.find_by(id: params[:selected])
  end
end
```

`params[:selected]` is the entire deep-linking mechanism:

- Loaded cold, `/inbox?selected=42` renders the whole page with row 42 already
  highlighted and its detail in the frame.
- Reached by a row click, Turbo fetches the same URL, takes only
  `<turbo-frame id="inbox-detail">` out of the response, and puts it in the
  page. The master is never touched.

**Order the list deterministically.** The master is not re-rendered on a row
click, so a list whose order depends on `updated_at` will disagree with itself
after the detail pane writes to a record.

### Paging: infinite by default

Give `with_list` a `pagy:` and the listing pages itself. There is no control to
click and no endpoint to add:

- The list renders **ordinary pagination controls** and a sentinel below the rows.
- The `split-view-list` controller hides the controls on connect and watches the
  sentinel with an `IntersectionObserver` rooted on the scroll area.
- As the sentinel comes into view it fetches **the same index URL, one page
  further on**, lifts the rows out of the reply and appends them.

That order is the point: the controls are in the markup and enhancement removes
them, so a reader without JavaScript gets working pagination rather than a
spinner that never resolves.

**Why fetch-and-extract and not a Turbo Stream.** The next page is rendered by
the action that already renders the list, so there is nothing to add on the
server: no `respond_to`, no `page.turbo_stream.append`, no partial extracted for
the purpose. The rows arrive with their wiring because the component rendered
them, and any index that can render this list can already answer the request.
The cost is transferring a whole page and discarding the parts we do not need,
which for a listing of this size is not worth a second code path.

The next URL is read back out of each fetched page rather than incremented in
the browser, so the server stays in charge of what "next" means — including
running out, which is how the end of the list is detected.

**Corners worth knowing:**

- **Deep link to a record on a later page.** The detail renders immediately (your
  action looks the record up against the whole table, not the current page), but
  its row is simply not on screen. The highlight appears when infinite scroll
  reaches its page. For that to work the next URL has to carry the selection —
  a Pagy-derived one does, since Pagy keeps the request's params.
- **Back after scrolling.** Turbo caches the page as it was when you left it, so
  going back keeps the pages you had already appended instead of resetting to
  page one. Measured, and pinned in `cypress/e2e/split-view-list.cy.js`.
- **A page that fails to load** leaves the rows untouched and offers a retry that
  asks for the same page again, rather than skipping it.

---

## Filtering the list

Tabs, buckets and filter chips belong to the listing, so `with_list` has a place
for them: `with_filter` adds a pill to a band between the header and the rows —
**outside** the scroll area, so the pills stay put while the rows move under
them, and **inside** the card, so they read as part of the listing.

**Every pill is a link, and the component builds the URL.** There is no form
around the band, no submit button and no clear button, because a filter is a URL:

```erb
<% split.with_list(header: t("inbox.title"), count: @pagy.count,
                   selected: params[:selected], pagy: @pagy) do |list| %>
  <% Inbox::BUCKETS.each do |bucket| %>
    <% list.with_filter(label: t("inbox.buckets.#{bucket}"),
                        param: :bucket, value: bucket,
                        count: @bucket_counts[bucket]) %>
  <% end %>
  <%# … items … %>
<% end %>
```

```ruby
def show
  @bucket = params[:bucket].presence_in(Inbox::BUCKETS)
  @pagy, @items = pagy(filter(current_user.inbox_items, @bucket), limit: 20)
end
```

**Size `limit:` to the height of the pane.** Infinite scroll keeps fetching while
the sentinel is in view, so a page that does not fill the pane is followed
immediately by another — with `limit: 3` the first paint is a chain of serial
fetches before the reader has scrolled anything. A page worth roughly a screenful
costs one request; this matters most with `height: :full`, where the pane is as
tall as the window.

That controller is the whole server side. No FilterForm, no Ransack, no form
object — the filter is a query param you read.

**Options on `with_filter`**

| | |
|---|---|
| `label` | **Required.** The pill's text. |
| `param` | The query param this pill filters by. `:bucket`, or a nested `"q[status_in]"`. |
| `value` | The value it stands for. |
| `count` | Optional number after the label. `0` renders — "Revisiones 0" is information. |
| `href` | Escape hatch: a URL this cannot express. Wins over the built one. |
| `active` | Escape hatch: a "current" this cannot infer. Wins over the derived one. |

Either `param:` or `href:` is required; a pill with neither raises rather than
linking nowhere.

### Two modes

`with_list(filter_mode:)` decides what clicking a pill means. Both are one
active-value semantics away from each other, and neither needs a line of JavaScript.

**`:single` (default)** — a bucket strip. One value at a time; clicking another
pill replaces it, and clicking the active one drops the param. That last part is
what replaces a Clear button.

**`:multi`** — independent toggles over a multi-valued param. Each pill adds or
removes **its** value and leaves the others alone:

```erb
<% split.with_list(filter_mode: :multi, ...) do |list| %>
  <% Movie::GENRES.each do |genre| %>
    <% list.with_filter(label: genre, param: "q[genre_in]", value: genre) %>
  <% end %>
<% end %>
```

```ruby
genres = params[:q][:genre_in] if params[:q].is_a?(ActionController::Parameters)
@genres = Array(genres) & Movie::GENRES
```

Not `params.dig(:q, :genre_in)`: `q` comes straight from the URL, and `?q=x` or
`?q[]=x` makes it a String or an Array, which `dig` raises on — a 500 anyone can
type into the address bar. The pills already treat such a `q` as no filter at all.

### What the URLs keep, and what they drop

Every other param in the request survives a pill click — a selection, a scope, a
sort. **`page` does not**, on purpose: filtering starts the listing over, and
carrying page 4 into a filter with two pages of results is a blank screen.

Removing the last value of a nested param prunes the empty parent, so turning the
last genre off gives you `/movies`, not `/movies?q=`.

### What filtering does to everything else

Nothing, and that is the design. A pill click is an **ordinary full-page GET**:

- **The infinite scroll resets for free.** The server renders page one; there is
  no reset to perform and no state in the browser to clear.
- **The filter travels into the pages the sentinel fetches**, because the next
  URL is derived from the request the server answered. Nothing in the controller
  knows what a filter is. Measured in `cypress/e2e/split-view-list.cy.js`.
- **Back still works**, because the highlight is re-derived from the URL and
  matches on the params a row's href actually carries, ignoring the filter ones.

**Selection and filters are independent.** A row's href carries the filters, so
the selection deep-links back into the filtered listing. Filtering does not clear
the selection; if the selected record is filtered out, its detail stays and no row
is highlighted — the same state as a deep link to a record on a later page.

### How the active state reaches a screen reader

A toggle that is a link cannot say so in ARIA. Browsers **drop `aria-pressed` on
`role=link`** — the reason `Bali::ViewSwitch` stopped emitting it — so an
attribute there announces nothing at all. What the pills do instead:

- **`:single`** marks the active pill `aria-current="true"`: a global attribute,
  valid on any role, meaning "the current item of this set". There is exactly one,
  which is what `aria-current` is for.
- **`:multi`** does not use it. Several pills are active at once, and
  `aria-current` on all of them says "these are all the current one", which is not
  a sentence.
- **Both modes** put an `sr-only` note inside the active pill saying it is on and
  that clicking removes it. That is the part a sighted reader gets from the colour
  and everyone else got nothing from — and it doubles as the link's purpose, which
  is what a screen reader most needs from a link whose visible text is one word.

The styling hangs off `data-active`, not off either ARIA attribute, so the two
modes look identical while their semantics differ.

### One group, and why it wraps

The band is one set of pills. It is not a filter panel: several groups, ranges and
free-text search are a different screen, and a master column ~420px wide is the
wrong place for them. A listing that needs that much filtering wants it above the
split view, or wants the `master` slot.

The band is `flex-wrap`, so pills spill onto a second line instead of running off
the edge — which is the bug that produced this design. The band it replaced held a
filter form whose controls laid out in a row, and in a 420px column they
overflowed. Eight pills in a 418px band wrap onto four lines with nothing
overflowing; measured, and pinned in the Cypress spec.

---

## When `list` does not fit

The `master` slot takes any markup at all, and is what a listing the structured
API cannot express should use — a tree, a calendar, rows with a shape of their
own. It is the same component either way: the free slot sits inside the same
controller element, so hand-written rows are its targets too.

The four attributes `with_item` writes for you become yours to write:

```erb
<% split.with_master do %>
  <%= render Bali::Card::Component.new(style: :bordered, body_class: "p-0") do %>
    <%= render "bucket_tabs" %>

    <div class="split-view-scroll">
      <% @items.each do |item| %>
        <%= link_to inbox_path(selected: item.id, **@filters),
              class: "split-view-row px-4 py-3 border-b border-b-base-200/70",
              aria: { current: (item == @selected ? "true" : nil) },
              data: {
                turbo_frame: "inbox-detail",
                split_view_target: "row",
                action: "click->split-view#select"
              } do %>
          <div class="font-medium text-sm truncate"><%= item.title %></div>
        <% end %>
      <% end %>
    </div>

    <%= render Bali::PaginationFooter::Component.new(pagy: @pagy) %>
  <% end %>
<% end %>
```

- **`class: "split-view-row"`** — the look of a row, including its selected
  state, comes from this class.
- **`aria-current` from the server** — what paints the selection on the first
  render and after any full-page navigation. The controller only covers the
  clicks in between.
- **`data-turbo-frame`** — what makes the click swap the frame instead of the
  page.
- **`data-split-view-target` + `data-action`** — what lets the controller move
  the highlight without a round trip.

**Carry the current filters in the row's href.** The href is the URL the
selection deep-links to; drop the filters and reloading that URL gives an
unfiltered list with a mysteriously selected row. `with_item` does not save you
from this one — the href is yours in both APIs.

**Do not put `data-turbo-action="advance"` on the row.** The frame already
carries it, and a link-level one wins over the frame — so it silently defeats
`advance: false`.

Infinite scroll is not available here: it is the list component that renders the
sentinel and knows where the rows go.

---

## Making the list scroll

`with_list` scrolls its own rows and takes `max_height:`. The rest of this
section is for the `master` slot, where `.split-view-scroll` is opt-in and goes
around **the part of the master that should scroll** — usually the list alone,
so tabs above it and pagination below it stay put:

```erb
<%= render Bali::Card::Component.new(style: :bordered, body_class: "p-0") do %>
  <%= render "bucket_tabs" %>

  <div class="split-view-scroll">
    <%= render partial: "row", collection: @items %>
  </div>

  <%= render Bali::PaginationFooter::Component.new(pagy: @pagy) %>
<% end %>
```

Its height is `var(--bali-split-master-max-h, calc(100dvh - 20rem))`. The default
is a guess about your chrome; when it is wrong, say so on the element rather
than writing a new `max-height`:

```erb
<div class="split-view-scroll" style="--bali-split-master-max-h: 26rem">
```

---

## Two empty states, not one

A list with nothing in it means one of two things, and they need different
words and different offers. "No results" next to filters the user set is a dead
end; the useful thing is a way out of them.

`Bali::EmptyState::Component` already has the `cta` slot for exactly this, so
this is composition, not a component option. In a structured list it goes in
`list.with_empty_state`; in a `master` slot, wherever the rows would have been:

```erb
<% if @items.none? %>
  <% if @filters.none? %>
    <%= render Bali::EmptyState::Component.new(
      title: t("inbox.empty.zero.title"),
      description: t("inbox.empty.zero.description"),
      icon: "inbox",
      size: :sm
    ) %>
  <% else %>
    <%= render Bali::EmptyState::Component.new(
      title: t("inbox.empty.filtered.title"),
      description: t("inbox.empty.filtered.description"),
      icon: "filter-x",
      size: :sm
    ) do |state| %>
      <% state.with_cta do %>
        <%= render Bali::Link::Component.new(
          name: t("inbox.filters.clear"),
          href: inbox_path,
          variant: :ghost,
          size: :sm
        ) %>
      <% end %>
    <% end %>
  <% end %>
<% end %>
```

`@filters.none?` stands for whatever "the user narrowed this" means on your
screen — an active tab, a search term, a set of chips. Compute it once in the
controller; the condition is easy to get subtly wrong in two places.

The detail pane's empty state is a third, different one, and it belongs in
`empty_detail`: nothing is wrong, the user simply has not picked anything yet.

---

## Bringing the detail into view on a phone

Stacked, the detail sits under the whole master, so a row click can change a
pane below the first screen while nothing visible happens. Turbo can scroll the
frame into view after each swap; it has to be asked on the frame:

```erb
<%= render Bali::SplitView::Component.new(
  frame_id: "inbox-detail",
  frame_options: { autoscroll: true, data: { autoscroll_block: "start" } }
) do |split| %>
  <%# … the list, as above %>
  <% if @selected %>
    <% split.with_detail do %>
      <div class="scroll-mt-4 lg:hidden"></div>
      <%= render "detail_pane", item: @selected %>
    <% end %>
  <% end %>
<% end %>
```

- **The attributes go on the frame, through `frame_options:`.** Turbo reads
  `data-autoscroll-block` and `data-autoscroll-behavior` off the frame already
  in the page, never off the one in the response, so nothing the detail renders
  can set them. Without `autoscroll_block: "start"` Turbo aligns the bottom of
  the detail's first child with the bottom of the screen, which leaves the
  detail just below it.
- **Turbo scrolls to the frame's first child, so the detail opens with a
  marker.** `lg:hidden` keeps a wide screen still: an element with no box is
  never scrolled to. Leave it visible and a click on a long page scrolls the
  page back to the top of the detail. `scroll-mt-4` is the gap left above it.
- **Pin the frame when the master is taller than the screen.** A still page
  from `lg` up only helps while the detail stays beside the list. A master
  taller than the screen — `max_height: "none"`, or a `master` slot with no
  `.split-view-scroll` — carries the detail off the top as the page scrolls,
  and a click far down the list then changes a pane nobody can see.
  `frame_options: { class: "lg:sticky lg:top-4", … }` keeps the frame in view
  from `lg` up, as the preview does. That suits a detail shorter than the
  screen: a taller one, pinned, shows its end only once the list runs out.
  With `height: :full` each pane scrolls on its own instead.
- **Known limit: focus stays on the row.** Turbo moves the page, not the
  focus. Stacked, Enter on a row brings the detail into view while the focused
  row is left above the screen, and the next Tab scrolls the page back up to
  the row after it.

Live at `/lookbook/preview/bali/split_view/frame_options`, with a window
narrower than 1024px to see the scroll and a wider one to see the pin.

---

## A detail that slides in: `collapsible: true`

For a master the reader scans at full width — a map, a wide table — and opens
one item at a time, the detail need not take its column until there is one:

```erb
<%= render Bali::SplitView::Component.new(frame_id: "flow-detail", collapsible: true, advance: false) do |split| %>
  <% split.with_master do %>…<% end %>
  <% split.with_empty_detail do %>…<% end %>
<% end %>
```

- **Closed**, the master takes the whole width and the detail pane is `inert`.
- **What opens it is the frame fetching or getting content**: a row's Turbo
  Frame load opens it the moment the request starts, or anything the app puts
  into the frame itself (the frame's children are watched). The rows need
  nothing new. A server-rendered detail (a deep link) starts open.
- **Loading**: while the frame fetches, the pane shows a spinner and
  «Loading…» (`bali_view.split_view.loading`) in a `role="status"` region, with
  `aria-busy` on the pane; over a detail already shown it sits on top of it,
  letting the pointer through. Reduced motion stops the spinner. The `loading`
  slot replaces it (a skeleton of the detail, say). «Close» and Esc work while
  it loads, and cancel the request (Turbo aborts it when the frame loses its
  `src`), so a late response cannot open it again.
- **A failed load** (a network error, or a response without the frame) shows
  «The detail could not be loaded.» with «Retry», which fetches the same URL
  again.
- **Open**, the master shrinks to `master_width` while the detail slides in
  from the right and fades in (300 ms); focus moves to the detail's first
  heading, else its first focusable element.
- **«Close» or Esc** slide it out, empty the frame (its `src` too, so a Turbo
  restore does not reload it), clear the row's highlight and return focus to
  the row that opened it. Esc is left alone inside an open dialog or menu, a
  text field, a `<select>`, an editable region or a listbox/combobox (an open
  SlimSelect), and when a widget already took it (`event.preventDefault()`, on
  the element or on `document`; the BPMN editor does when Esc cancels Connect
  or clears its selection).
- **Below `lg`** the detail is a full-screen sheet over the master, with
  «← Back» instead of «Close».
- **Reduced motion**: the same states, no animation.
- **Events**, on the container: `split-view:open` and `split-view:close`. An app
  that keeps its own selection (a diagram's, say) clears it on `close`.

**A close of the detail's own.** The pane puts «Close» (and «← Back» below `lg`)
in a bar above the frame. A detail with a header of its own can carry the close
there instead — any element with `data-action="split-view-collapse#close"` —
and the pane drops its bar. That is how two panes line up: with the bar, the
detail starts a row lower than the master beside it. Give the two headers the
same height and the content below them shares its top edge (and, with a filled
`height:`, its bottom one too):

```erb
<%# master %>
<div class="flex flex-col justify-center lg:h-14"><h3>Process map</h3>…</div>
<%# detail %>
<div class="flex items-center gap-2 lg:h-14">
  <h3 class="grow">…</h3>
  <%= render Bali::Button::Component.new(name: t("bali_view.split_view.close"), variant: :ghost, size: :sm,
        class: "hidden lg:inline-flex", data: { action: "split-view-collapse#close" }) %>
  <%= render Bali::Button::Component.new(name: "← #{t('bali_view.split_view.back')}", variant: :ghost, size: :sm,
        class: "lg:hidden", data: { action: "split-view-collapse#close" }) %>
</div>
```

The empty detail is rendered inside a `data-split-view-empty` wrapper, which is
how the controller tells it apart from a detail; an app that empties the frame
itself and wants it closed leaves only that wrapper, or nothing.

With `advance: true` the URL still names the record after «Close»; back and
forward keep working, since a URL that selects no row resets the frame to its
empty state, which closes the pane. A drill-down that is not a location of its
own wants `advance: false`.

**A lazy detail.** The detail need not be a link either: anything that sets
the frame's `src` fetches it, and the pane opens with its loading state until
the response lands. The BPMN editor's «Split view» preview does that from a
click on a diagram, whose boxes are no links:

```js
// on the master's own event (a box picked, a marker clicked…)
frame.src = `/flows/${id}?version=${version}` // opens the pane, loading
container.addEventListener('split-view:close', () => map.dispatchEvent(
  new CustomEvent('bali-bpmn:select', { detail: { node_id: null } })))
```

The response renders the detail inside a `<turbo-frame id="flow-detail">`, and
whatever in it acts on the app's controller («Next», a version picker) sets
`src` again. A loading state of the app's own:

```erb
<%= render Bali::SplitView::Component.new(frame_id: "flow-detail", collapsible: true, advance: false) do |split| %>
  <% split.with_master do %>…<% end %>
  <% split.with_loading do %>
    <%= render Bali::Skeleton::Component.new(size: :md) %>
    <span class="sr-only"><%= t("bali_view.split_view.loading") %></span>
  <% end %>
<% end %>
```

Filling the frame directly (`frame.replaceChildren(…)`, a `<template>` clone)
still opens it, without a loading state: there is nothing to wait for.

---

## Full-page detail on a phone

The default below `lg` is stacked: master on top, detail underneath. That is one
scroll for both, which is right when the rows are short.

When the detail is long, the alternative is master-only, with a row click
navigating to a detail page of its own. There is no option for this because it
is not a layout change — it is a different route, and the component cannot
invent one.

The mechanism is Turbo's own fallback, measured both ways:

| The frame `data-turbo-frame` names is… | What a row click does |
|---|---|
| in the DOM | swaps the frame — **even with `display: none` on it** |
| not in the DOM at all | an ordinary full-page visit to the row's href |

So the row markup never changes. What changes is whether the page renders the
split view, and **that has to be a server-side decision** — hiding it with
`lg:hidden` leaves the frame in the DOM, and Turbo swaps a frame nobody can see.

Rails variants are the tool for that:

```ruby
class InboxController < ApplicationController
  before_action { request.variant = :phone if browser.device.mobile? }

  def show
    @items    = filter(current_user.inbox_items)
    @selected = @items.find_by(id: params[:selected])
  end
end
```

`show.html+phone.erb` renders the master alone — no `SplitView`, no frame — and
`show.html.erb` renders the split view as above. On a phone the same row click
becomes a real visit to `/inbox?selected=42`, which the same action already
answers with a whole page. One route, one response, and a real back button.

If you would rather not sniff the User-Agent, the same split works off anything
the server can see: a `?view=` param, a user preference, a cookie your layout
sets from a media query on first load.

---

## Back and forward

With `advance: true` the URL is the selection, and the browser buttons work.
One thing is worth knowing because it explains a line in the controller:

Turbo promotes the frame swap to a visit, and the snapshot it caches for the
page being left is taken **between** the click and the frame's response. That
snapshot therefore holds the highlight the controller has just moved, next to
the detail pane from before the swap. Restoring it would show a master pointing
at one row with an unrelated detail beside it.

So on a history traversal the controller re-derives the highlight from the URL
rather than trusting the snapshot. It can, because each row's href *is* the URL
that selects it. **This is also why the href matters**: rows whose href is not
the URL that selects them lose their highlight on back. If your rows link
somewhere else entirely, use `advance: false` — the frame still swaps, nothing
is pushed into the history, and none of this applies.

On a first render the server's markup always wins, since a master can perfectly
well live on a page whose URL is not in its rows' URL space.

The href and the location are matched on path plus query params **as a set**.
The location routinely carries params a row's href never had — a page number, a
sort — and lists the shared ones in another order, and comparing the two as
strings would call that a different place and drop the highlight.

---

## When the detail request fails

Two different things happen, and the error response decides which. Both are
measured against the dummy app:

- **A response that says to reload** — Rails' own exception page, or any page
  carrying `<meta name="turbo-visit-control" content="reload">` — makes Turbo
  abandon the frame and visit the URL as a whole page. The user lands on the
  error page. Loud, and usually what you want for a bug.
- **Anything else with no matching frame** — a bare 500 body, a JSON error, a
  custom error page that does not contain `<turbo-frame id="inbox-detail">` — is
  **ignored**. Turbo rejects with *"The response (500) did not contain the
  expected `<turbo-frame id="inbox-detail">` and will be ignored"*, and the pane
  keeps the detail it already had.

The second one is the case to decide about, because the screen does not look
broken: the highlight has already moved optimistically to the row that failed,
so the master says "you are on row 7" beside row 3's detail, and they disagree
until the next click. Three ways out, cheapest first:

1. **Render the error inside the frame.** If the response contains
   `<turbo-frame id="inbox-detail">` with the message in it, Turbo swaps it like
   any other reply and the pane says what went wrong. This is the only option
   that keeps the user on the screen they were on, and it is usually right when
   a failed detail is an expected outcome (gone, forbidden).
2. **Add `<meta name="turbo-visit-control" content="reload">`** to the error
   page's `<head>` — Turbo names this in the message itself — to get the
   full-page behaviour of the first case for a genuine bug.
3. **Handle `turbo:frame-missing` yourself**: `event.preventDefault()` in a
   listener and then decide (a toast, a retry, a redirect).

Bali does not choose for you, because the right answer depends on whether a
failing detail is an expected outcome on that screen or a defect.

`collapsible: true` is the exception: its pane takes the third way itself,
showing «The detail could not be loaded.» and «Retry» instead of keeping a
detail that disagrees with the row. The first two still apply before it — a
frame in the response is rendered, and `turbo-visit-control` still reloads.

---

## Styling the rows

The selected row is `.split-view-row[aria-current]`, drawn as a tinted
background plus an inset `box-shadow` bar down the left edge.

**It is a shadow and not a left border on purpose.** Rows are usually separated
with `border-b border-base-200/70`, and Tailwind's `border-<color>` utility sets
the colour of all four sides, not just the one `border-b` drew. Utilities beat
`@layer components`, so a `border-l-primary` in Bali's stylesheet renders
base-200 under it and the highlight disappears. The shadow also paints inside
the padding box, so the selection moves between rows without shifting any text.

To add to the selected look rather than replace it, target the same attribute
selector in your own stylesheet:

```css
.split-view-row[aria-current] {
  @apply ring-2 ring-primary;
}
```

**Do not add a second `data-controller="split-view"` by hand.** Since #1012 the
component itself renders that controller on `.split-view-master` (see
`component.html.erb`) — a host element carrying its own `data-controller`
would create a second, unwired instance instead of configuring the real one.

---

## What this is not

- **Not a row designer.** `with_item` names the fields the two listings it was
  drawn from agree on. A row that wants a different anatomy uses the block, and
  one that wants a different *shape* uses the `master` slot — neither is a reason
  to grow another keyword.
- **Not a filter host.** Tabs and filter chips are not part of `with_list`; they
  go above the split view, or in `master` alongside a hand-rolled listing. The
  screens that need them do not agree on where they sit.
- **Not a re-render.** Never answer a row click by re-rendering the master — it
  loses the scroll position, which is the one thing this pattern exists to keep.
  That is also why infinite scroll appends rows instead of replacing the list.

---

## See also

- [Components guide](components.md#splitview) — the API reference.
- `Bali::EmptyState` — the empty states above.
- `Bali::PaginationFooter` — what the list renders for a reader without
  JavaScript, and what a hand-rolled master should render itself.
