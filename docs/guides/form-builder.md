# FormBuilder Guide

Bali extends Rails' `ActionView::Helpers::FormBuilder` with DaisyUI-styled form inputs, automatic label/error handling, and Stimulus controller integration.

## Quick Start

```erb
<%= form_with model: @user, builder: Bali::FormBuilder do |f| %>
  <%= f.text_group :name %>
  <%= f.email_group :email %>
  <%= f.password_group :password %>
  <%= f.submit_field "Create Account", variant: :primary %>
<% end %>
```

## Configuration

### Set as Default FormBuilder

```ruby
# config/initializers/bali.rb
Rails.application.config.action_view.default_form_builder = "Bali::FormBuilder"
```

Use the config key rather than assigning `ActionView::Base.default_form_builder` directly:
referencing `ActionView::Base` from an initializer fires every `on_load(:action_view)` hook
before the autoloader is set up, which breaks engines that include autoloaded helpers there
(bali-analytics does). Rails applies the config key in its own hook, and the String is
constantized on first use.

Or use per-form:

```erb
<%= form_with model: @user, builder: Bali::FormBuilder do |f| %>
  <%# ... %>
<% end %>
```

---

## Field Patterns

Every field type is a pair, and the two names are the type plus a suffix:

| Pattern | Method | Description |
|---------|--------|-------------|
| **Group** | `<type>_group` | The control inside a fieldset, with its caption, help text and error message |
| **Field** | `<type>_field` | The bare control, plus its help and error messages |

```erb
<%# With wrapper (label, errors, help text) %>
<%= f.text_group :name %>

<%# Just the input %>
<%= f.text_field :name %>
```

There is no third pattern and no exception to guess at: `select_group` /
`select_field`, `text_group` / `text_field`, `boolean_group` / `boolean_field`,
`text_area_group` / `text_area_field`. Before v3 the wrapper was spelled
`*_field_group` for twenty-three helpers and `*_group` for nine, and the bare
half was `*_field` for some types and the bare type name for others — see
[Migrating from v2 to v3](migration-v2-to-v3.md#the-formbuilder-gets-one-family-of-names)
for the full mapping and the deprecation window.

Rails' own names still work where Bali overrides a Rails helper: `f.text_area`,
`f.rich_text_area` and `f.time_zone_select` render exactly what
`f.text_area_field`, `f.rich_text_area_field` and `f.time_zone_select_field`
render. They are **not** deprecated — Rails and the gems built on it call those
names, and the override is what keeps them producing Bali's markup rather than
falling through to an unstyled control.

### Call shape

**Everything after the field name is a keyword.** The only positional arguments
are the attribute and, where a field type needs one, its data — the choices for
a select, the priority zones for a time zone select:

```erb
<%= f.text_group :name, label: "Full name", help: "As it appears on your ID" %>
<%= f.select_group :status, statuses, include_blank: "Any", label: "Status" %>
<%= f.boolean_group :indie, checked_value: "yes", unchecked_value: "no" %>
```

Attributes that belong on the element itself, rather than options that configure
the field, go in `html:`:

```erb
<%= f.select_group :tags, tags, label: "Tags", html: { multiple: true, class: "w-64" } %>
```

The families that take an `html:` hash are the three select families
(`select_*`, `slim_select_*`, `time_zone_select_*`) and `radio_*`. Every other
field type has a single hash, so there is nothing to choose between.

---

## Text Input Fields

### text_group / text_field

Standard text input with DaisyUI styling.

```erb
<%= f.text_group :name %>
<%= f.text_group :name, placeholder: "Enter your name" %>
<%= f.text_group :name, help: "Your display name" %>
```

**Options:**
- `placeholder` - Placeholder text
- `help` - Help text displayed below input
- `addon_left` - Content to prepend (e.g., "$" for currency)
- `addon_right` - Content to append (e.g., ".com")
- `char_counter` - A live character count under the field — see below

### email_group / email_field

```erb
<%= f.email_group :email %>
<%= f.email_group :email, placeholder: "user@example.com" %>
```

### password_group / password_field

```erb
<%= f.password_group :password %>
<%= f.password_group :password_confirmation, label: "Confirm Password" %>
```

### url_group / url_field

```erb
<%= f.url_group :website %>
<%= f.url_group :website, addon_left: "https://" %>
```

### search_group

```erb
<%= f.search_group :query, placeholder: "Search..." %>
```

> **No `search_field`.** Rails already defines one, and unlike `text_area` or
> `time_zone_select` — where Bali's override renders the same control the
> canonical name does — taking this name over would add a submit-button addon
> and a default placeholder to call sites that never asked for either. The bare
> control for a search box is `text_field`; `search_group` is that plus the
> addon and the fieldset.

---

## Number Fields

### number_group / number_field

```erb
<%= f.number_group :quantity %>
<%= f.number_group :quantity, min: 0, max: 100, step: 1 %>
<%= f.number_group :budget, delimited: true %>
```

**Options:**
- `min`, `max`, `step` — the native constraints, enforced by the browser
- `delimited` — group the thousands as the amount is typed (default: `false`)

#### `delimited: true`

Groups the integer digits on every keystroke, so `1500200` reads `1,500,200`
while it is being typed. Reach for it on the figures long enough to be misread
on sight — a budget, a mileage, a peso amount.

It is opt-in here, and it is not free:

| | `number_group` | `number_group, delimited: true` |
|---|---|---|
| input type | `number` | `text` |
| `min` / `max` / `step` | enforced by the browser | **dropped** — inert on a text input |
| format check | native | `pattern`, built from the active locale |
| phone keyboard | numeric | numeric, via `inputmode="decimal"` |

The type change is not a choice: a `type="number"` input refuses to store a
value with a delimiter in it — the browser hands back the empty string. `min`,
`max` and `step` go with it rather than being rendered onto the text input,
where they would read at the call site like a bound the browser is checking and
nothing would be checking it.

`currency_group` and `percentage_group` take the same `delimited: true` and pay
less for it — they already render that `text` input, so only the submitted value
changes. **No family groups by default.** The live grouping is the
[`number-format`](controllers.md#number-format) controller — register it (or
`registerAll`) or the field is a plain text input.

`step_number_group` **refuses** it with an `ArgumentError`: its +/− buttons read
the value with `parseFloat`, which stops at the first delimiter, and a text input
drops the `min`/`max` they step between.

Either way the value arrives as a String, so the model side below is not
optional.

### step_number_group / step_number_field

Number input with increment/decrement buttons.

```erb
<%= f.step_number_group :quantity %>
<%= f.step_number_group :quantity, min: 0, max: 10, step: 1 %>
```

**Options:**
- `min` - Minimum value
- `max` - Maximum value
- `step` - Step increment (default: 1)
- `button_class` - Custom class for +/- buttons
- `disabled` - Disable the entire control

### currency_group

Currency input with symbol prefix.

```erb
<%= f.currency_group :price %>
<%= f.currency_group :price, symbol: "€" %>
<%= f.currency_group :price, symbol: "MXN $" %>
```

**Options:**
- `symbol` - Currency symbol (default: "$")

### percentage_group

```erb
<%= f.percentage_group :discount %>
<%= f.percentage_group :tax_rate, symbol: "‰" %>
```

**Options:**
- `symbol` - Symbol appended after the input (default: "%")

### Both are localized, and both need the model side

`currency_group` and `percentage_group` share one implementation
(`numeric_group`) and render a `type="text"` input, because a `type="number"`
input rejects the thousands delimiter as it is typed.

The `pattern` validating that text is **built from the active locale** — Rails'
`number.format.delimiter` and `number.format.separator`. In English it accepts
`1,234.56`; in a locale shipping Spanish number formats it accepts `1.234,56`
and rejects the English shape. There is nothing to configure: if the app has
`rails-i18n` (or defines `number.format` itself) this follows it, and if it does
not, every locale falls back to Rails' English defaults and behaves as before.

`inputmode="decimal"` is set so a phone opens the numeric keypad. `step` is
deliberately **not** set: it is inert on a `type="text"` input, and passing one
only misleads the next person to read the markup.

Both accept **`delimited: true`**, which puts the delimiter there for you instead
of waiting for the typist: the thousands group as the amount is typed, and a
stored amount arrives already grouped, in the locale of the request. Before, the
field merely *accepted* a delimiter someone entered by hand — which is why so few
amounts ever carried one.

**It is opt-in, and that is not timidity.** The delimiter changes what the field
submits, and a grouped amount only survives the trip if the model carries
`currency_attribute`/`percentage_attribute` (below). Measured across the group's
apps before this defaulted to off: twelve live call sites over `investment`,
`expenses`, `unit_price`, `lunch_price`, `declared_value`, `cost` and three
percentages — and **not one model including the concern**. Defaulting to on would
have made every one of them start storing 1 on the next upgrade, with no
exception and nothing in the log. So the switch lives at the call site, next to
the model that can take the value back.

The controller also has to be registered for any of it to happen; an app that
registers only a subset of Bali's controllers gets a plain text input.

The browser validates a string. Turning it back into a number is the model's
job, and `Bali::Concerns::NumericAttributesWithCommas` does it against the same
locale:

```ruby
class Product < ApplicationRecord
  include Bali::Concerns::NumericAttributesWithCommas

  currency_attribute :price
  percentage_attribute :discount
end
```

Without the concern the parameter arrives as the string the user typed, and
Rails' own cast reads `"1.234,56"` as `1.234`. The same applies to
`number_group` once it is `delimited: true`: `"1,500,200"` cast by Rails is 1.

### range_group / range_field

Slider input with optional tick marks.

```erb
<%= f.range_group :volume, min: 0, max: 100, color: :primary %>
<%= f.range_group :price, min: 0, max: 1000, step: 100, show_ticks: true, prefix: "$" %>
<%= f.range_group :rating, min: 1, max: 5, tick_labels: %w[Bad Poor OK Good Great] %>
```

**Options:**
- `min` - Minimum value (default: 0)
- `max` - Maximum value (default: 100)
- `step` - Step increment (default: 1)
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl`
- `color` - `:primary`, `:secondary`, `:accent`, `:success`, `:warning`, `:info`, `:error`
- `show_ticks` - Show tick marks below slider
- `ticks` - Number of tick marks
- `tick_labels` - Custom labels array
- `prefix` - Prefix for auto-generated labels (e.g., "$")
- `suffix` - Suffix for auto-generated labels (e.g., "%")

---

## Text Areas

### text_area_group / text_area

```erb
<%= f.text_area_group :description %>
<%= f.text_area_group :description, rows: 5 %>
<%= f.text_area_group :description, auto_grow: true %>
```

**Options:**
- `char_counter` - A live character count — see below
- `dictation` - A mic that writes what the person says into the field, through the
  browser's own speech recognition. **Textarea only**: every other family gives its
  control no `speech-input` target, so the option is rejected there with a warning
  rather than painting a mic wired to nothing. `dictation: { lang: "en-US" }` names the
  language being spoken; without it the page's `<html lang>` decides. Off unless asked
  for, and worth reading the privacy note in the controllers guide before turning it on:
  the audio goes to the browser's vendor
- `auto_grow` - Grow the box to fit its content, between the height of the field
  empty and whatever `max-height` CSS applies to it (`input_class: "max-h-48"`,
  a percentage, a `calc()`), past which it scrolls. Textarea only: an `<input>`
  has no height to grow into

### char_counter

`char_counter:` renders a live count under the control and works the same on a
text field and a textarea — the Stimulus controller behind it only reads
`value.length`, so the element it counts makes no difference:

```erb
<%= f.text_group :headline, char_counter: { max: 80 } %>   <%# "12 / 80" %>
<%= f.text_area_group :bio, char_counter: { max: 500 } %>
<%= f.text_group :slug, char_counter: true %>              <%# "12" — no maximum %>
```

Past the maximum the counter turns red (`text-soft-error`, like the error message) and **the typing is not
stopped**: the count is an advisory, not a constraint. Pair it with `maxlength:`
if the input really has to be cut off, and with a model validation either way —
nothing here reaches the server.

The controller lives on the field's `.control` div and the counter is the last
element inside it, which is why the two travel together: it counts the control
it wraps.

### rich_text_area_group / rich_text_area

Trix editor with file upload support.

```erb
<%= f.rich_text_area_group :content %>
<%= f.rich_text_area_group :content, attachments: { max_size: 5 } %>
<%= f.rich_text_area_group :content, attachments: { max_size: 10, error_message: "Files must be under 10MB" } %>
```

**Options:**
- `attachments[:max_size]` - Max attachment size in MB (default: 1)
- `attachments[:error_message]` - Custom error message

---

## Select Fields

### select_group / select_field

Native HTML select with DaisyUI styling.

```erb
<%= f.select_group :status, User.statuses.keys.map { |s| [s.humanize, s] } %>
<%= f.select_group :country, Country.all.map { |c| [c.name, c.id] }, include_blank: "Select country" %>
```

**Caption keys work from either hash.** `label:`, `help:` and the other keys the
*group* owns are read from the field's own options and from `html:` alike, the
former winning on a conflict — so there is nothing to get wrong:

```erb
<%= f.select_group :status, statuses, label: "Status", help: "Visible to admins only" %>
```

Before v3 the three select families read those keys from the **second positional
hash** only, so a `help:` written next to `label:` — where every single-hash
field type reads it — reached the wrapper and never reached the paragraph. It
disappeared with no error and no warning.

`name:` and `id:` reach the `<select>` from either hash. `html:` is the more
specific one and wins; a top-level one is promoted, which is what the other ten
families have always done. **The caption follows the same order**, so the
`<label for>` names the id the `<select>` really carries whichever hash it was
written in:

```erb
<%= f.select_group :status, statuses, label: "Status", html: { id: "status-select" } %>
<%# => <label for="status-select">Status</label> and <select id="status-select"> %>
```

Before v3.1 a top-level `name:` was silently dropped, and a top-level `id:` was
dropped while the caption's `for` went on pointing at it — a `<label for>` naming
an element that was not in the document, so the control had no accessible name at
all (#1111). The `html:` half of the same hole outlived that fix by one release:
the id reached the element and the caption kept pointing at Rails' derived one
(#1113).

`control_id:` still outranks both, for a caption that has to name something else —
and `control_id: false` keeps the `<legend>`, for a group that holds no single
control a `for` could reach.

**Non-model forms** (`form_with url:` without a model): pass `input_name:` /
`input_id:` to namespace the rendered control under a param key. See
[Non-model forms](#non-model-forms) — it works on every field type, not just the
selects. An explicit `name:`/`id:` in `html:` still wins.

```erb
<%= f.select_group :approver_id, approvers, input_name: "thing[approver_id]" %>
<%# => <select name="thing[approver_id]" ...> — works with params.require(:thing) %>
```

### slim_select_group / slim_select_field

Enhanced select with search, multi-select, and AJAX support.

```erb
<%# Basic usage %>
<%= f.slim_select_group :category, Category.all.map { |c| [c.name, c.id] } %>

<%# Multi-select %>
<%= f.slim_select_group :tags, Tag.all.map { |t| [t.name, t.id] }, multiple: true %>

<%# With search %>
<%= f.slim_select_group :user, [], show_search: true, ajax_url: search_users_path, ajax_param_name: 'q' %>

<%# Scoped by another field: "Resource type" narrows what "Resource" can find %>
<%= f.slim_select_group :resource_id, [],
      ajax_url: search_resources_path, ajax_param_name: 'q',
      ajax_value_name: 'id', ajax_text_name: 'name',
      ajax_extra_params: { only_active: true },
      ajax_param_selectors: { type: '#assignment_resource_type' } %>

<%# Allow creating new items %>
<%= f.slim_select_group :category, categories, add_items: true %>
```

**Accessible name:** SlimSelect draws its own `div[role="combobox"]` and names it from the
`<select>`'s `aria-label` or `aria-labelledby` — a `<label for>` reaches it only from
SlimSelect 3.5.
`slim_select_group` points `aria-labelledby` at its caption unless `html:` already carries one
of the two, and the listbox it opens takes the same name. With `label: false` there is no
caption to point at, so pass `html: { "aria-label": "…" }`. Beside a `<label>` of your own,
`slim_select_field` needs it by hand:

```erb
<label id="role_label" for="q_role_in">Role</label>
<%= f.slim_select_field "q[role_in]", roles,
      html: { id: "q_role_in", multiple: true, "aria-labelledby": "role_label" } %>
```

**Options:**
- `show_search` - Enable search input (default: true)
- `add_items` - Allow adding new items (default: false)
- `close_on_select` - Close dropdown on selection (default: true)
- `allow_deselect_option` - Show the ✕ that empties the field (default: true with
  `include_blank:` on a single, local select with a flat list that is not `required:`, false
  otherwise)
- `select_all` - Show select all/deselect all buttons (default: false)
- `hide_selected` - Hide selected items from dropdown (default: false)
- `search_highlight` - Highlight search matches (default: false)

**Local search:** without `ajax_url`, the search box keeps the options that hold every word
typed, anywhere in their text and in any order, ignoring case and accents: «juan perez»
finds «Juan Carlos Pérez López», and «almacen» finds «Jefe de Almacén». It reads the option's
text, never its `data-inner-html`. `search_highlight` is SlimSelect's and marks only the term
as typed, in one piece and with its accents, so an option found by its words or without its
accents shows unmarked. A remote select leaves the search to the endpoint.

**Ready event:** the controller builds the widget after an `import()`, so `.ss-main` is not
there yet in the turn a select goes into the page. When it is, the controller element emits
`bali:slim-select:ready`, which bubbles, and again on every later connect. `:once` holds only
while the controller that owns the action stays connected: moving the select, or the element
that carries the action, does not take the focus a second time; moving that controller's own
element, or a Turbo restore, connects it anew and the action fires again.

```erb
<div data-controller="group-picker">
  <template data-group-picker-target="field">
    <div data-action="bali:slim-select:ready->group-picker#focus:once">
      <%= f.slim_select_field :group_id, groups %>
    </div>
  </template>
  <div data-group-picker-target="list"></div>
  <%= render Bali::Button::Component.new(name: "Add a group", data: { action: "group-picker#add" }) %>
</div>
```

```javascript
// app/javascript/controllers/group_picker_controller.js
import { Controller } from '@hotwired/stimulus'

export default class extends Controller {
  static targets = ['field', 'list']

  add () {
    this.listTarget.append(this.fieldTarget.content.cloneNode(true))
  }

  focus (event) {
    event.target.querySelector('.ss-main').focus()
  }
}
```

**The blank:** on a flat list, `include_blank:` and `prompt:` both become SlimSelect's
placeholder, which its list leaves out. `include_blank:` offers the blank as a value, so the
✕ goes back to it; `prompt:` is a hint shown until there is a value, and leaves the ✕ off.
`allow_deselect_option: false` keeps it off; on a field that must hold a value,
`required: true` does too, and marks the caption as required. On a grouped list the blank
stays a row of the list. A remote select (`ajax_url:`) leaves the ✕ off unless
`allow_deselect_option: true` turns it on.

```erb
<%= f.slim_select_group :parent_id, categories, include_blank: "None (top level)" %>
```

**Text options:** every string the widget paints defaults to Bali's translation under
`bali_view.form_builder.slim_select`, shipped in `en` and `es`, and the option replaces it
for one field.

| Option | Key | `en` |
|---|---|---|
| `placeholder` | `placeholder` | Select value |
| `search_placeholder` | `search_placeholder` | Search |
| `no_results_text` | `no_results` | No results |
| `searching_text` | `searching` | Searching... |
| `results_text` | `results` | Results |
| `ajax_placeholder` | `ajax_placeholder` | Type 2 chars to search... |
| `ajax_error_text` | `ajax_error` | Search failed. Please try again. |
| `select_all_text` | `select_all` | Select all |
| `deselect_all_text` | `deselect_all` | Deselect all |
| `max_values_message` | `max_values_message` | {number} selected |
| `addable_text` | `addable` | Press "Enter" to add {value} |
| `deselect_text` | `deselect` | Clear |
| `remove_text` | `remove` | Remove |
| `results_count_text` | `results_count` | Results available: {count} |

Past 20 selected values a multi-select shows `max_values_message` instead of one chip per
value, with the count in `{number}`. `addable_text` shows under `add_items: true` while the
search matches nothing, with the typed text in `{value}`. The last three are only read out:
the clear button's label, each tag's remove button (followed by the option's text) and the
number of results SlimSelect announces after a search, in `{count}`. SlimSelect reads the
first two from 3.5 and the count from 3.6, so on an older SlimSelect the three options do
nothing. The markers are SlimSelect's and are written without Rails' `%`:

```erb
<%= f.slim_select_group :room_ids, rooms, multiple: true, max_values_message: "{number} rooms" %>
```

A SlimSelect written by hand — a `div[data-controller="slim-select"]` in the view, outside
the builder — gets none of these written on it, and the controller falls back to the same
`en` and `es` strings, picked by the page's `lang` (`<html lang="es">`). A page without
`lang`, or in another language, reads English; a host override of these keys reaches only
the builder. A `data-slim-select-*-value` written on the element still wins, named after the
option — `no_results_text` is `data-slim-select-no-results-text-value` — for every option
in the table but `select_all_text` and `deselect_all_text`: those two label buttons the
builder renders itself, and the controller has no value for them.

**AJAX Options:**
- `ajax_url` - URL to fetch options
- `ajax_param_name` - Query parameter name (default: "q")
- `ajax_value_name` - Value field in response
- `ajax_text_name` - Text field in response
- `ajax_extra_params` - Hash merged into every search: the scope you already know when the
  page renders
- `ajax_param_selectors` - Hash of `param => CSS selector`, read **on every search**: the
  scope that lives in another field

The endpoint answers with a JSON array. Any other answer — an error status, a body that is
not a JSON array, or no answer at all — shows `ajax_error_text` in the list instead of results.

The search fires at two characters and sends the term under `ajax_param_name`. Anything
else it should carry goes through the last two options, and the difference between them is
*when the value is known*. `ajax_extra_params` is fixed at render time. `ajax_param_selectors`
is resolved at the moment of each search, which is what makes a **dependent select** work:
the user picks a resource type, and the next keystroke in the resource field searches
inside that type. The selector is a plain CSS selector against the document — the field it
points at does not have to belong to the form, or to Bali.

A field left empty sends **no parameter at all** rather than an empty one: on the server,
`type=` and no `type` are different questions, and "no narrowing" is the right answer when
nothing is chosen. A selector that matches nothing warns in the console — that is the
failure this exists to remove, because a filter that silently stops narrowing looks exactly
like a working widget that returns the whole universe.

What stays yours: **clearing the selection** when the field it depends on changes. A
resource picked under one type is not valid under the next, and the component does not
touch a value the user chose.

### time_zone_select_group

```erb
<%= f.time_zone_select_group :time_zone %>
<%= f.time_zone_select_group :time_zone, ActiveSupport::TimeZone.us_zones %>
```

---

## Date and Time Fields

### date_group / date_field

Flatpickr-powered date picker.

```erb
<%= f.date_group :birth_date %>
<%= f.date_group :start_date, min_date: Date.today %>
<%= f.date_group :deadline, max_date: 1.year.from_now %>
```

### datetime_group / datetime_field

Date and time picker.

```erb
<%= f.datetime_group :starts_at %>
<%= f.datetime_group :appointment, time_24hr: true %>
```

### time_group / time_field

Time-only picker.

```erb
<%= f.time_group :opening_time %>
<%= f.time_group :closing_time, time_24hr: true %>
```

### month_group / month_field

Month/year picker.

```erb
<%= f.month_group :billing_month %>
```

### Typing into date/time fields

By default, date/datetime/time fields are **typeable** — users can pick a value
from the calendar/time popup or type it directly into the input. The visible
input uses a **numeric display format** (`d/m/Y`, e.g. `31/12/2026`), and Bali
auto-fills a `placeholder:` hint (`dd/mm/yyyy`) so users know what to type:

```erb
<%= f.date_group :birth_date %>
```

**Typed text is parsed against the visible input's format** (flatpickr's
`altFormat`) when the field loses focus; anything that doesn't match is silently
cleared. Pass an explicit `alt_format:` to change that format — the auto-filled
placeholder follows it:

```erb
<%= f.date_group :birth_date, alt_format: 'F j, Y' %>  <%# "December 31, 2026" %>
<%= f.time_group :start_at, alt_format: 'H:i' %>       <%# 24-hour time %>
```

The hint for each format letter comes from
`bali_view.form_builder.date_fields.placeholder_tokens`, so it speaks the app's
language: `dd/mm/aaaa` under `es`. A letter with no key there is copied as is.
For a verbose format like `'F j, Y'` (a localized month name, which has no
compact literal hint), the placeholder falls back to an i18n sample string
(e.g. "e.g., December 31, 2026"). A caller-supplied `placeholder:` always takes
precedence over the derived hint.

**Opt out with `allow_input: false`** to keep a field read-only — users must
pick a value from the popup and cannot type. The visible input renders with
flatpickr's `readonly` attribute and no placeholder hint:

```erb
<%= f.date_group :birth_date, allow_input: false %>
```

---

## Boolean Fields

### boolean_group / boolean_field

Checkbox input.

```erb
<%= f.boolean_group :terms_accepted %>
<%= f.boolean_group :active, color: :primary, size: :lg %>
<%= f.boolean_group :indie, text: "This is an indie film" %>
```

**Options:**
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl`
- `color` - `:primary`, `:secondary`, `:accent`, `:success`, `:warning`, `:info`, `:error`
- `text` - The caption **beside the checkbox** (default: the translated attribute name).
  `false` renders none.
- `label` - A `<legend>` **over the group**. No default: omit it and no legend is rendered.

### switch_group / switch_field

Toggle switch (styled checkbox).

```erb
<%= f.switch_group :notifications %>
<%= f.switch_field :dark_mode, color: :accent, size: :lg %>
```

**Options:**
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl`
- `color` - `:primary`, `:secondary`, `:accent`, `:success`, `:warning`, `:info`, `:error`
- `text` - The caption **beside the toggle** (default: the translated attribute name)
- `label` - A `<legend>` **over the group**, with no default
- `label_options` - HTML attributes for the `<label>` wrapping the control

### `text:` vs `label:` in these two families

They are two different captions, and until v3 a single `label:` fed both — so
`boolean_group :indie` rendered "Indie" as the legend *and* "Indie" beside
the box, and a screen reader read the field out as "Indie Indie".

- **`text:`** is the caption inside the `<label>` that wraps the control. This is
  where a checkbox's accessible name comes from, so it is the one with a default.
- **`label:`** is the `<legend>` naming the whole fieldset. It renders only when
  you ask for one — that is, when the group caption says something the inline
  text does not.

```erb
<%# One caption, which is what you want almost always %>
<%= f.boolean_group :indie, text: "This is an indie film" %>

<%# Two, when the group needs a heading of its own %>
<%= f.boolean_group :indie, label: "Distribution", text: "This is an indie film" %>
```

The caption stays a `<legend>` rather than becoming a `<label for>` the way the
other field groups' captions did: the control is already inside a `<label>`, and
a second `<label for>` pointing at it does not replace that name, it concatenates
with it.

### radio_group / radio_field

```erb
<%= f.radio_group :status, [["Active", "active"], ["Inactive", "inactive"]] %>
<%= f.radio_group :status, statuses, label: "Status", html: { orientation: :horizontal, color: :primary } %>
```

`html:` carries what each `<input type="radio">` gets, which for this family
includes the daisyUI variants `size:` and `color:` and the list's
`orientation:` (`:vertical`, the default, or `:horizontal`).

`variant: :card` in `html:` draws each option as a bordered row, the whole row the
click target, marked while its radio is checked; `:default` is the plain list. An
option's own hash, its third element, takes `meta:` — a figure or a short text after the
option's own, at the far end of a card's row, and read out as part of the option's name:

```erb
<%= f.radio_group :role_id, roles.map { |role| [ role.name, role.id, { meta: "#{role.people_count} people" } ] },
                  html: { variant: :card, size: :sm, color: :primary } %>
```

The card's look is in `@layer components`, so `radio_label_class:` beats any of it
without `!`.

### radio_buttons_group / radio_buttons_field

A segmented toggle over grouped radio values.

```erb
<%= f.radio_buttons_group :plan, values, keep_selection: true,
                          togglers: { class: "mb-4" }, radios: { class: "gap-2" } %>
```

`togglers:` and `radios:` are the attributes for the two halves of the control —
the button row and the radio lists it switches between.

---

## File Fields

### file_group / file_field

```erb
<%= f.file_group :avatar %>
<%= f.file_group :documents, multiple: true %>
<%= f.file_group :file, help: "CSV con columnas: nombre, correo, área" %>
```

The text under the control is `help:`. See
[Non-model forms](#non-model-forms) for `input_name:`, which is what names the input on a
form with no model behind it.

The native input sits invisible over the button: Tab reaches it, Enter or Space opens the
picker, and the button shows the focus ring. `required:` reaches the input and marks the
caption, and the browser's message points at the button. No browser fills a file input back
in, so an edit form whose record already has its file leaves `required:` off; validate
presence on the model as well.

### direct_upload_group

Active Storage direct upload support.

```erb
<%= f.direct_upload_group :avatar %>
```

---

## Submit Buttons

These follow the same `<type>_group` / `<type>_field` split as every field:
`submit_group` renders the button inside the actions row, `submit_field` renders
the button alone. `f.submit` is Rails' name for the bare button and keeps
working, exactly like `f.text_area`.

### submit_field

Styled submit button, on its own.

```erb
<%= f.submit_field "Save" %>
<%= f.submit_field "Save", variant: :primary %>
<%= f.submit_field "Create", variant: :success, size: :lg %>
<%= f.submit "Save" %>  <%# Rails' name for the same thing %>
```

**Options** (validated through `Bali::ButtonTaxonomy`, the same table as `Button`,
`Link` and `DeleteLink` — an unknown value raises naming the replacement):
- `variant` - the colour: `:neutral`, `:primary`, `:secondary`, `:accent`, `:info`, `:success`, `:warning`, `:error`, `:ghost`, `:link`
- `style` - the fill: `:outline`, `:soft`
- `size` - `:xs`, `:sm`, `:md`, `:lg`, `:xl`
- `modal` - Add modal submit action
- `drawer` - Add drawer submit action

### submit_group

The actions row: submit with the cancel control beside it. Spelled
`submit_actions` in v2, which still works for one cycle and warns.

```erb
<%= f.submit_group "Save", cancel_path: users_path %>
<%= f.submit_group "Save", cancel_path: :back %>
<%= f.submit_group "Save", modal: true %>  <%# Cancel closes modal %>
<%= f.submit_group "Save", drawer: true %> <%# Cancel closes drawer %>
```

**Options:**
- `cancel_path` - Path for cancel link
- `cancel_options` - HTML options for cancel link (including `:label`). Cancel renders
  `btn-ghost`: a form has one primary action, and Cancel is the way out of it rather than a
  second thing to do. Pass `class:` here to override.
- `modal` - Integrate with modal controller
- `drawer` - Integrate with drawer controller
- `field_class` - Wrapper class (default: flexbox with gap)

---

## Special Fields

### dynamic_fields_group

Add and remove nested records without a round trip.

The header — a caption plus an "add" button — is rendered for you, and each row
comes from a `_<singular>_fields` partial that the helper renders per associated
record and once more into a `<template>` for the add button to clone.

```erb
<%# app/views/invoices/_form.html.erb %>
<%= f.dynamic_fields_group :line_items, button_text: "Add line item" %>

<%# app/views/invoices/_line_item_fields.html.erb %>
<div class="line_item-fields">
  <%= f.text_group :description %>
  <%= f.number_group :quantity %>
  <%= f.currency_group :price %>
  <%= f.link_to_remove_fields "Remove" %>
</div>
```

Pass a block to replace the whole header:

```erb
<%= f.dynamic_fields_group :line_items do %>
  <h3>Line items</h3>
  <%= f.link_to_add_fields "Add line item", :line_items %>
<% end %>
```

**Options:**
- `label` - Header caption (default: the translated association name)
- `button_text` - Add-button text (default: `bali_view.form_builder.dynamic_fields.add`)
- `button_class` - Add-button classes (default: `btn btn-primary`)
- `partial` - Row partial (default: `_<singular>_fields`)
- `table` - Render the container as a `<tbody>` — see [Table mode](#table-mode)
- `columns` / `table_class` - Table mode only
- `array` - Name the rows `[][key]` — see [Array mode](#array-mode)
- `values` - Rows to render in array mode (default: `object.send(method)`)

`link_to_add_fields` and `link_to_remove_fields` render `<button type="button">`.
The names are historical — they emitted `<a href="#">` until v3 — but nothing
here navigates, so an anchor was announced by screen readers as a link going
nowhere. The `type="button"` matters: these sit inside a `<form>`, where a button
without one submits it.

#### Which mode

| Your rows are… | Mode | Names |
|---|---|---|
| An association with `accepts_nested_attributes_for` | default | `invoice[line_items_attributes][0][price]` |
| The same, but they have to be table rows | `table: true` | same as above |
| A JSON/array attribute — no association, no model per row | `array: true` | `chain[steps][][role]` |

The first two round-trip through `accepts_nested_attributes_for`, so a removed
row that the server already stores is flagged `_destroy` and the record is
deleted on save. Array mode has no records to destroy: the whole array is
replaced by what the form submits.

#### Removing a row

What happens on remove depends on whether the server already knows about the
row, and the marker is the `[id]` hidden field Rails emits only for a persisted
record:

- **Persisted row** — hidden, its visible inputs stripped, and its `_destroy`
  flag set to `true`. It stays in the DOM because the server needs its `id` back
  to know which record to delete.
- **Unsaved row** — removed from the DOM outright. There is nothing to destroy,
  and `_destroy` on a nested hash with no `id` was always a no-op.

Nothing about this needs configuring; it follows from the markup Rails already
emits.

#### Ordinals

Give an element inside the row the `ordinal` target and the controller writes the
row's 1-based number into it after every add, remove and reorder, counting only
the rows still on screen:

```erb
<div class="step-fields">
  <span class="badge" data-dynamic-fields-target="ordinal">1</span>
  …
</div>
```

The target holds the number **alone**. Punctuation around it belongs to the
markup outside the target, so it survives renumbering:

```erb
<span><span data-dynamic-fields-target="ordinal">1</span>.</span>
```

#### Table mode

`table: true` renders the container as the `<tbody>` of a table the helper emits,
so the row partial writes a `<tr>`:

```erb
<%= f.dynamic_fields_group :monetary_lines,
      table: true,
      columns: ["#", "Concept", "Amount", ""],
      table_class: "table table-sm",
      button_text: "Add line" %>
```

```erb
<%# app/views/business_cases/_monetary_line_fields.html.erb %>
<tr class="monetary_line-fields">
  <td><span data-dynamic-fields-target="ordinal">1</span></td>
  <td><%= f.text_field :concept %></td>
  <td><%= f.currency_field :amount %></td>
  <td><%= f.link_to_remove_fields "Remove", class: "btn btn-error btn-sm" %></td>
</tr>
```

`columns:` fills the `<thead>` and is optional — omit it and no `<thead>` is
rendered. `table_class:` defaults to `table`.

The header and its `<template>` render **outside** the `<table>`, which is the
only place they survive. A `<div>` sitting between `<table>` and `<tbody>` is
hoisted out of the table by the HTML parser, and the add button and its template
would go with it. A `<tr>` *inside* the `<template>` is fine: the HTML5 parser
switches to "in table body" for exactly that case, wherever the template sits.

That last point is worth remembering when you write tests. Nokogiri parses HTML4,
where `<template>` is an unknown element and the `<tr>` inside one is dropped, so
a Ruby-level assertion on the parsed document sees an empty template even though
the browser does not. Assert on the rendered string in Minitest and leave the
parsed-DOM half to a system or Cypress test.

#### Array mode

`array: true` is for an attribute that is a plain array of hashes rather than an
association — a JSON column, a serialized attribute, anything with no record per
row. No `fields_for`, no `_destroy`, and no association to reflect on:

```erb
<%= f.dynamic_fields_group :steps,
      array: true,
      partial: "step_fields",
      button_text: "Add step" %>
```

The row partial receives `name_prefix:`, `item:` and `index:` alongside `f`.
`name_prefix` already ends in the empty brackets Rails reads as "next element of
the array", so the partial appends its own key:

```erb
<%# app/views/approval_chains/_step_fields.html.erb %>
<% row_key = index || "new_record" %>
<div class="step-fields">
  <span data-dynamic-fields-target="ordinal"><%= index.to_i + 1 %></span>

  <%= f.text_group :role,
        name: "#{name_prefix}[role]",
        id: "chain_steps_#{row_key}_role",
        control_id: "chain_steps_#{row_key}_role",
        value: item&.dig("role") %>

  <%= f.link_to_remove_fields "Remove", destroy_flag: false %>
</div>
```

Three things about that partial:

- `f` is the **outer** builder. There is no nested record to build a scoped one
  from, so the names come from `name_prefix`, not from `f`. A Bali group takes
  its name through `name:` and its value through `value:`; `input_name:` is a
  different escape hatch that only `select_group` and `slim_select_group`
  understand.
- `control_id:` points the caption's `for` at this row's own control. Without it
  every row's label targets the same id. `new_record` is the placeholder the
  controller swaps for a timestamp when it clones the template, so cloned rows
  get unique ids for free.
- `destroy_flag: false` on the remove button. An array row always leaves the DOM
  on remove, so a `_destroy` key would only add noise to the hash the array
  submits.

Rows come from `object.send(method)` when the object answers to it, or from
`values:` when it does not.

##### Checkboxes do not work in array mode

Rails parses `a[][x]=1&a[][y]=2` by filling one hash until a key repeats, at
which point it starts a new element. A Rails checkbox renders **two** inputs with
the same name — a hidden `0` and the box itself — so a checked box repeats its
key inside the element and splits the array in two, silently, putting the
following fields on the wrong row.

With two rows and one checked box:

```ruby
Rack::Utils.parse_nested_query(
  "c[steps][][role]=Author&c[steps][][active]=0&c[steps][][active]=1" \
  "&c[steps][][role]=Reviewer&c[steps][][active]=0"
)["c"]["steps"]
# => [{"role" => "Author", "active" => "0"},
#     {"active" => "1", "role" => "Reviewer"},
#     {"active" => "0"}]
```

Two rows in, three out, and `active` landed on the wrong one. There is no fix on
the Bali side — it is how the query string is parsed — so **do not put a checkbox
in an array-mode row.** If you need a boolean, either use a `select_group` with
explicit options (one input, one key) or move the collection to a real
association and use the default mode.

The same hazard applies to any control that renders a paired hidden input, which
is why `link_to_remove_fields` takes `destroy_flag: false` here.

### coordinates_polygon_group

Map-based polygon selection.

```erb
<%= f.coordinates_polygon_group :coverage_area %>
```

### recurrent_event_rule_field

Recurring event schedule builder.

```erb
<%= f.recurrent_event_rule_field :schedule %>
```

---

## Common Options

These options work across most field types:

| Option | Where it lands | Description |
|--------|----------------|-------------|
| `label` | the caption | Custom label text (default: humanized attribute name) |
| `help` | under the control | Help text displayed below the input |
| `error` | under the control | Explicit error message(s) for the field — see [External Errors](#external-errors-error) |
| `placeholder` | the control | Input placeholder |
| `disabled` | the control | Disable the input |
| `readonly` | the control | Make input read-only |
| `class` | the `<fieldset>` **and** the control | Classes for both halves of the group — see [Which class lands where](#which-class-lands-where) |
| `data` | the control | Data attributes hash |
| `field_class` | the `<fieldset>` | Classes for the group: column span, max width, margins |
| `field_data` | the `<fieldset>` | Data attributes on the group, e.g. a Stimulus target |
| `control_class` | the box around the control | Classes for the input without touching the caption |
| `control_data` | the box around the control | Data attributes on that same box |
| `control_id` | — | The id the caption's `for` points at; `false` keeps a `<legend>` |
| `input_class` | the control itself | Classes for the `<input>` / `<select>` / `<textarea>` alone |
| `addon_class` | `search_group`'s button | Only that one family builds an addon out of it — see [Addons](#addons-prefixsuffix) |

### Which class lands where

Four destinations, and the reason this section exists: `class:` reaches two of
them at once, which is what sends a call site looking for the option that reaches
only one.

```erb
<%= f.number_group :amount, class: "font-mono" %>
<%# <fieldset class="fieldset w-full font-mono"> … <input class="input w-full font-mono"> %>

<%= f.number_group :amount, field_class: "sm:col-span-2" %>
<%# <fieldset class="fieldset w-full sm:col-span-2"> … <input class="input w-full"> %>

<%= f.number_group :amount, control_class: "font-mono" %>
<%# <fieldset class="fieldset w-full"> … <div class="control font-mono"><input class="input w-full"> %>

<%= f.number_group :amount, input_class: "bg-warning/20" %>
<%# <fieldset class="fieldset w-full"> … <div class="control"><input class="input w-full bg-warning/20"> %>
```

| Option | `<fieldset>` | box around the control | control |
|--------|--------------|------------------------|---------|
| `class:` | ✓ | — | ✓ |
| `field_class:` | ✓ | — | — |
| `control_class:` | — | ✓ | — |
| `input_class:` | — | — | ✓ |
| `html: { class: }` (the four families that take a second hash) | — | — | ✓ |

On those four families — `select_*`, `slim_select_*`, `time_zone_select_*`,
`radio_*` — the top-level `class:` reaches the `<fieldset>` **only**; the element's
own classes go in `html:`. Measured: `select_group(:status, [...], class: "font-mono")`
gives `<fieldset class="fieldset w-full font-mono">` with a clean `<select>`, and the
same option in `html:` gives the clean fieldset and
`<select class="select select-bordered w-full font-mono">`. `input_class:` is the
other spelling for that same destination and works on all four, so one name reaches
the control on every family that renders one.

#### Inherited, or from the box, or on the control itself

The three class options are not interchangeable, and which one you want follows
from the property, not from taste. Measured in Chromium on the `class_targets`
preview, against the dummy's compiled sheet:

- **Inherited** (`font-mono`, `text-right`, `text-xs`, a text colour): the box
  passes it down, so `control_class:` is enough and the caption — which lives
  outside the box — is left alone. `control_class: "font-mono"` → the `<input>`
  computes `ui-monospace, SFMono-Regular…`, the caption stays `-apple-system,…`.
- **Width**: every Bali control carries `w-full`, so it fills whatever the box
  gives it, and width belongs on the box. `control_class: "max-w-32"` → 128px, on
  every family. A bare `w-32` is the spelling that does **not** work: two width
  utilities land on the same element and Tailwind emits `.w-full` after `.w-32`,
  so the control stays 1248px. `max-w-*` has no such fight.
- **What the control paints for itself** (background, border, radius, shadow, a
  daisyUI `input-*` modifier): the box sits *behind* the control, so a copy there
  is invisible. `control_class: "bg-warning/20"` tints the `.control` div while the
  input keeps its own opaque `oklch(1 0 0)` on top of it, and
  `rounded-2xl border-2 border-error` on the box draws a second, larger frame
  around an input still at 4px and 1px. **`input_class:` is the one that works**:
  the same three land on the input and on nothing else.

`class:` would also reach the control for that third group, but it reaches the
`<fieldset>` at the same time — measured, `class: "bg-warning/20"` paints a tinted
band across the whole group, caption included.

**`class:` is not going to change.** Both of its destinations are load-bearing in
apps already on Bali: one host classes the control with it (`class: "font-mono"`,
19 call sites) and another classes the group (`class: "sm:col-span-2"`). Narrowing
it either way breaks one of them. What `input_class:` adds is the fourth name, not
a new meaning for an old one.

**The box is the `.control` div, or the `.join` when an addon replaces it.** A
family with an addon — `currency_group`, `percentage_group`, `search_group`, or
any field given `addon_left:`/`addon_right:` — renders no `.control` div at all,
and until #1147 it dropped `control_class:` and `control_data:` without a trace.
They land on the join now, which means they also reach the addons inside it: there
is no option that classes only the addons of those families, so a class that must
not touch the `$` or the `%` goes on the control with `input_class:`.

Two families need naming because their box is not quite the shape this section
describes. The **date families** (`date_group`, `datetime_group`, `time_group`)
prepend their own `w-full` to whatever you pass, which is what makes `w-32` a
no-op there specifically — `max-w-*` works, and so does every non-width class.
**`step_number_group`** puts its `.control` *inside* the `<div class="join">` that
holds the two step buttons, so `control_class:` reaches the input's box and not the
buttons; `button_class:` is what classes those.

**Eight families render no box, and there `control_class:` does nothing.**
`range_group` (its `<input class="range">` hangs off the `<fieldset>`),
`boolean_group` / `switch_group` (the control sits in the
`<label class="label cursor-pointer">` that carries its inline caption, which
`label_options: { class: ... }` already classes), `coordinates_polygon_group`,
`recurrent_event_rule_group`, `direct_upload_group` and `time_period_group` (each
renders a whole widget rather than a control in a box), plus `submit_group`, which
has no control at all. On the first three, `class:` and `input_class:` both reach
the control itself.

**Nine families have no control `input_class:` can reach**, which is a different
list: `file_group` (its `<input type="file">` is hidden and forced to Bali's own
class — `file_class:` styles the button you see), `block_editor_group` /
`rich_text_group` (what you type into is a `contenteditable` built client-side),
`radio_buttons_group` (its radios take a fixed option hash, so no class option
reaches them — `control_class:` classes the group container and
`radios: { class: ... }` each category's), the four widgets over a hidden input,
and `submit_group` (`button_class:`).

The authoritative lists live in
`test/bali/form_builder/control_class_option_test.rb` and
`test/bali/form_builder/input_class_option_test.rb`: each declares every family in
one of its two camps and fails when a new family lands in neither. One family is
in neither camp in both files and says so — `dynamic_fields_group`, which needs a
real association to render at all and is left unswept by name.

### `required:` is a plain HTML passthrough — and not every family has a control to put it on

`required:` is not a Bali option: it reaches the control as the HTML attribute on the
families whose control is a native input (`text_*`, `email_*`, `number_*`, `date_*`,
`select_*`, `boolean_*`, `switch_*`, `file_*`, and the rest of the native-control families),
and is **dropped silently** by the families whose visible control is a widget over a hidden
field — `slim_select_*`, `radio_*`, `radio_buttons_*`, `rich_text_*`,
`block_editor_*`, `rich_text_area_*`, `coordinates_polygon_*`,
`recurrent_event_rule_*`, `direct_upload_*`, `time_period_*` and the submit pair. A
`required` on a `type="hidden"` input would either do nothing or, worse, make the form
unsubmittable, so those families need a model validation instead of the attribute.

**Whichever camp the family is in, the caption says so.** `required: true` — at the top
level, or in `html:` on the families that take one — appends a red asterisk to the
`<label>`/`<legend>`, hidden from screen readers, plus a visually hidden "required"
(`bali_view.form_builder.required`) for them. On the dropped families that mark is the
only thing the option produces; on the rest it is the first, before the browser complains.
The submit pair renders no caption and takes no mark.

The authoritative list lives in `test/bali/form_builder/required_option_test.rb`, which
declares every family in one of the two camps and fails when a new family lands in
neither.

### Non-model forms

`form_with url: ..., scope: :import` builds a form with no object behind it, so there is
nothing for Rails to derive a control's `name` and `id` from. `input_name:` /
`input_id:` are the escape hatch, one field at a time:

```erb
<%= form_with url: imports_path, scope: :import do |f| %>
  <%= f.error_summary %>
  <%= f.file_group :file, input_name: "import[file]", accept: ".csv",
        help: "CSV con columnas: nombre, correo, área" %>
<% end %>
<%# => <input type="file" name="import[file]" accept=".csv"> — params.require(:import) works %>
```

Both are honoured by every family whose control is a native named input, and by the
three families whose control is a widget over a hidden field — the hidden field is what
the form submits, so that is what gets renamed. An explicit `name:` / `id:` still wins
over either.

`input_id:` also roots the ids of the group around the control: its fieldset, caption,
error and help become `<input_id>_field`, `_label`, `_error` and `_help`. That is what a
list of rows repeating one attribute without `fields_for` needs — one `input_id:` per row
and no id repeats, nor does a row's `aria-describedby` name another row's error. `id:`
renames the control alone.

```erb
<% items.each_with_index do |item, n| %>
  <%= f.text_area_group :text, input_name: "items[#{n}][text]", input_id: "item_#{n}_text",
        value: item.text %>
<% end %>
<%# => <fieldset id="item_0_text_field"> <label id="item_0_text_label" for="item_0_text"> … %>
```

**Without `scope:` there is nothing to escape.** `form_with url:` alone names each control
after its method, and a string method is the name as written — so a filter form needs no
hand-written SlimSelect. The builder's texts follow `I18n.locale` and any override of
`bali_view.form_builder.slim_select`, where a hand-written one only knows the page's `lang`,
and on a flat list `include_blank:` / `prompt:` become SlimSelect's placeholder instead of
an option:

```erb
<%= form_with url: stores_path, method: :get do |f| %>
  <%= f.slim_select_field :store_id, stores, include_blank: true %>
  <%= f.slim_select_field "q[region_eq]", regions %>
<% end %>
<%# => <select id="store_id" name="store_id"> and <select name="q[region_eq]"> %>
```

**A slot that hands you no builder** — `BulkActions`' `with_control`, drawn inside the
action's own form — gets one from `fields`, which emits no second `<form>`. Its
`namespace:` prefixes the ids, so two actions mounting the same control do not repeat one:

```erb
<% action.with_control do %>
  <%= fields namespace: "bulk_store" do |f| %>
    <%= f.slim_select_field :value, stores, control_class: "w-56", html: { "aria-label": "Store" } %>
  <% end %>
<% end %>
<%# => <div class="control w-56"> … <select id="bulk_store_value" name="value"> %>
```

The width goes on the box, through `control_class:`, as on every family. In a flex row like
that slot the widget sizes to its content — 108px for two short names — so it takes a `w-*`,
which gives 224px there, where a `max-w-*` only caps those 108px. A bare `w-*` is safe here
because SlimSelect's `.control` carries no `w-full` to lose to. `html: { class: }` lands on
the `<select>`, which SlimSelect clips to 1×1, so a width there changes nothing.

**A form that does have a model can still render a value that is not one of its
attributes** — a jsonb leaf, a threshold in a nested config, anything travelling
in `params`. The same hatch does it, and there is no separate `*_group_tag`
family to learn: `input_name:` names the parameter and the value comes from the
option that family already reads — `value:` on the input families, `selected:` on
the selects, `checked:` on the boolean and switch pair.

```erb
<%= form_with model: config, url: scoring_config_path, builder: Bali::FormBuilder do |f| %>
  <%= f.number_group :thresholds_investment_0, label: "Límite 1",
        value: 720_000, input_name: "thresholds[investment][0]" %>
<% end %>
<%# => <fieldset id="scoring_config_thresholds_investment_0_field" class="fieldset w-full">
         <label class="fieldset-legend" for="scoring_config_thresholds_investment_0">Límite 1</label>
         <div class="control"><input value="720000" name="thresholds[investment][0]" …></div>
       </fieldset> %>
```

Without `input_id:`, the method name is what derives every id, so pick one and keep it
stable.
And pass the value: without it Rails asks the model for the attribute and raises
`NoMethodError: undefined method 'thresholds_investment_0'`, which is the right
outcome — otherwise `f.text_group :titel` would render an empty field instead of
telling you about the typo.

Four families take `input_name:` and not `input_id:`, because they have no single id to
give: `radio_group` (Rails suffixes each button's id with its own value),
`block_editor_group` / `rich_text_group` (the hidden input's id is the component's own),
and `coordinates_polygon_group` (a hidden input is not labelable). `time_period_group`
takes both: `input_id:` names its hidden field, and its select and range field become
`<input_id>_period` and `<input_id>_date_range`.
`submit_*`, `radio_buttons_group`, `direct_upload_group`,
`recurrent_event_rule_group` and `dynamic_fields_group` take neither, for want of one
control to rename.

The authoritative list lives in `test/bali/form_builder/input_name_option_test.rb`, which
declares every family in one of the two camps and fails when a new family lands in
neither.

**`multiple:` keeps its `[]`.** Rails spells "this control submits a list" in the name,
but it only appends the suffix to a name it derived itself — so a name given here used
to arrive without one, three chosen files were submitted under one key, Rack kept the
last, and `params[:import][:documents]` was a file instead of an array. Silently. The
suffix is added now, and never doubled if you write it yourself:

```erb
<%= f.file_group :documents, multiple: true, input_name: "import[documents]" %>
<%# => <input type="file" multiple name="import[documents][]"> %>
```

It follows the element, not the call site — and the element follows both hashes, `html:`
first: on `slim_select_group` a top-level `multiple: true` used to be discarded in silence
(the `<select>` came out single-valued, the name stayed bare), while the same spelling
worked on `select_group`. Since #1123 it reaches the element either way, and an
`html: { multiple: false }` is what keeps a select single-valued when both are written.

> Before v3.1 the pair was read by the select families only. Everywhere else it fell
> through to Rails, which forwards what it does not recognise — the input came out
> carrying `input_name="import[file]"` as a literal HTML attribute while still submitting
> under the name Rails had derived, so `params.require(:import)` raised a 400 that Turbo
> swallowed and the screen sat there unchanged (#1111).

`error_summary` works on these forms too: it renders nothing rather than raising when
there is no object, so it can sit at the top of the form unconditionally and show
whatever `error:` the fields were given.

### `hint:` is not an option — the help text is `help:`

There is no `hint:`. It is not a Bali option and not a valid HTML attribute either, so
until v3.1 it was forwarded onto the element (`<input hint="Formato CSV…">`) and the
text appeared nowhere on screen. It now warns through `Bali.deprecator` and is dropped.
Same for `input_options:`, which is v2 muscle memory for "attributes for the element":
those are the options themselves, or `html:` on the families that take two hashes.

### Density (`size:`)

`size:` is the one option with two meanings on a form control, and both work:

- **Symbol** — the daisyUI density variant: `:xs`, `:sm`, `:md`, `:lg`, `:xl`.
  The class joins the control's base classes and no `size` attribute is emitted.
- **Integer** (or String) — the HTML `size` attribute it has always been: width
  in characters on an `<input>`, visible rows on a `<select>`.

```erb
<%= f.text_group :code, size: :sm %>   <%# <input class="input input-sm ..."> %>
<%= f.text_group :code, size: 8 %>     <%# <input size="8" class="input ..."> %>
<%= f.submit_group "Save", size: :sm %> <%# <button class="btn btn-primary btn-sm"> %>
```

A Symbol outside the variant list raises `ArgumentError` instead of leaking
`size="tiny"` into the markup.

Every family takes it, and each one puts the variant on the element it actually
has:

| Family | Class | Notes |
|--------|-------|-------|
| text, email, url, password, number, currency, percentage, numeric, step_number, date, datetime, time, month, search | `input-*` | |
| `select_group`, `time_zone_select_group` | `select-*` | |
| `text_area_group` | `textarea-*` | |
| `range_group` | `range-*` | |
| `boolean_group` | `checkbox-*` | |
| `switch_group` | `toggle-*` | |
| `radio_group` | `radio-*` | in `html:`, like its other input attributes |
| `slim_select_group` | `slim-select-sm` | `:sm` only — the one density the widget has CSS for; the others raise |
| `file_group` | `btn-*` | the native input is hidden, so the density is the CTA button's |
| `submit_group` / `submit_field` | `btn-*` | |

The families whose control is a widget over a hidden field — `rich_text_group`,
`block_editor_group`, `rich_text_area_group`, `coordinates_polygon_group`,
`time_period_group`, `recurrent_event_rule_group`, `direct_upload_group`,
`radio_buttons_group` — ignore the option entirely; there is no daisyUI
component underneath to give a density to.

Captions, help text and error messages take no variant of their own, and need
none: `fieldset-legend` and `fieldset-label` are 12px at every density —
measured on both columns of the **Form / Sizes → Default vs compact** preview.
A validation message is the last thing that should get smaller anyway.

One daisyUI behaviour worth knowing before filing it as a bug: `textarea-sm`
sets the **type size**, not the height. `.textarea` carries `min-height: 5rem`
at every density, so a compact textarea keeps its box and changes its text. Use
`rows:` for the height.

Two spellings the discrimination is worth knowing about:

- `select_group` reads `size:` from either hash (next to `label:` or inside
  `html:`), because Rails copies `:size` out of a select's options onto the
  element and both routes had to be closed.
- `text_area_group` keeps Rails' `size: "20x40"` String, which sets `cols` and
  `rows` — the String half of the rule, doing exactly what it always did.

---

## Error Handling

Bali FormBuilder automatically displays validation errors:

```erb
<%# Errors are shown automatically when present %>
<%= f.text_group :email %>
```

The input gets `input-error` class and error messages appear below.

### The error summary (`error_summary`)

`f.error_summary` lists every error of the model at the top of the form, and renders
nothing when there are none. It takes the focus whenever it is drawn with errors — after a
422, or on any render that carries them — so a keyboard or screen-reader user lands on the
list instead of at the top of the page. It carries `tabindex="-1"` and `autofocus`, which
Turbo honours after a page or frame render (after a stream, only when nothing else holds the
focus) and Bali's drawer and modal honour when they paint the response. On a page that
declares `turbo-refresh-method: morph`, Turbo draws a 422 by morphing and ignores
`autofocus`; the summary's `focus-on-connect` controller (`focus: true`) gives it the focus
there, again on every morph that keeps it in place. `autofocus: false` turns both off and
keeps the focus where it was:

```erb
<%= f.error_summary title: "Fix the following:" %>
<%= f.error_summary autofocus: false %>
```

### External Errors (`error:`)

`error:` carries a message that never lived in `object.errors` — because the
form has no object (`form_with url:`), or because something other than
ActiveModel validated the field. It takes a String, an Array of them, or
nil/false (both render nothing), so the raw return of the validator can be
passed unconditionally:

```erb
<%# A rodauth view: no model, the error comes from rodauth itself %>
<%= form_with url: rodauth.login_path, builder: Bali::FormBuilder do |f| %>
  <%= f.email_group :login, error: rodauth.field_error(rodauth.login_param), required: true %>
  <%= f.password_group :password, error: rodauth.field_error("password") %>
  <%= f.submit_group rodauth.login_button %>
<% end %>
```

The explicit error rides the same plumbing model errors use: the message
paragraph, `aria-invalid` + `aria-describedby`, and the family's `*-error`
class on the control. When the model **also** has errors on the field, the two
join rather than replace — explicit first — mirroring how an error and a help
message both render.

On the two-hash families (`select_*`, `slim_select_*`, `time_zone_select_*`,
`radio_*`) `error:` is a group option: pass it top-level, next to `label:`
(inside `html:` also works).

---

## Addons (Prefix/Suffix)

Add content before or after inputs:

```erb
<%# Currency prefix %>
<%= f.text_group :price, addon_left: "$" %>

<%# URL suffix %>
<%= f.text_group :subdomain, addon_right: ".myapp.com" %>

<%# Icon addon %>
<%= f.text_group :search, addon_left: render(Bali::Icon::Component.new("search")) %>
```

An addon replaces the `.control` div with a `<div class="join w-full">` holding
the addons and the input together, so on a field with addons that join is the box
`control_class:` and `control_data:` name — see
[Which class lands where](#which-class-lands-where). A class put there reaches the
addons too, because they are inside the join; `input_class:` is what reaches the
control alone.

`addon_class:` is **not** a general "class the addons" option, whatever the name
suggests. Only `search_group` reads it, to replace the default `btn btn-neutral`
on the button it builds. The `$` and `%` that `currency_group` and
`percentage_group` render carry Bali's own addon classes and take nothing from the
call site, and an addon you write yourself is markup you already control:

```erb
<%= f.search_group :name, addon_class: "btn btn-primary" %>
<%= f.text_group :amount, addon_left: tag.span("$", class: "join-item px-3 self-center") %>
```

---

## Integration with Stimulus

Many fields automatically integrate with Stimulus controllers:

| Field | Controller | Features |
|-------|------------|----------|
| `slim_select_*` | `slim-select` | Search, multi-select, AJAX |
| `date_*` | `datepicker` | Flatpickr integration |
| `datetime_*` | `datepicker` | Date + time picking |
| `step_number_*` | `step-number-input` | Increment/decrement |
| `rich_text_area_*` | `trix-attachments` | File size limits |
| `submit_field` (with modal) | `modal` | Form submission handling |

---

## Full Example

```erb
<%= form_with model: @product, builder: Bali::FormBuilder, class: "space-y-4" do |f| %>
  <div class="grid grid-cols-2 gap-4">
    <%= f.text_group :name %>
    <%= f.text_group :sku, help: "Stock keeping unit" %>
  </div>

  <%= f.rich_text_area_group :description %>

  <div class="grid grid-cols-3 gap-4">
    <%= f.currency_group :price %>
    <%= f.number_group :quantity, min: 0 %>
    <%= f.percentage_group :discount %>
  </div>

  <%= f.slim_select_group :category_id, Category.all.map { |c| [c.name, c.id] } %>

  <%= f.slim_select_group :tag_ids, Tag.all.map { |t| [t.name, t.id] },
      { select_all: true }, { multiple: true } %>

  <%= f.switch_field :active, color: :success %>
  <%= f.boolean_group :featured %>

  <%= f.submit_group "Save Product", cancel_path: products_path, variant: :primary %>
<% end %>
```
