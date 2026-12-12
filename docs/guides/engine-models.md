# Engine models: the tables Bali ships

Bali is mostly view components, but a few features need somewhere to *put* things. For
those, the engine ships the model layer itself — a table, an Active Record model, and a
concern or plain object your own models opt into — instead of asking every app to
reinvent the same schema.

This page is the adoption guide for all of them. For how your authentication reaches the
engine's **controllers**, see [Engines](engines.md); this page is about the **models**.

## The shape they all share

Every engine model follows the same four steps, so learning one teaches you the rest:

1. **Install the migration**, naming the feature you want:

   ```bash
   bin/rails bali:install:migrations:saved_views
   bin/rails db:migrate
   ```

2. **Opt a model in**, usually by including a concern. Nothing is global: a table with no
   model pointing at it simply stays empty.

3. **Configure the lambdas**, if the feature has an HTTP surface. The engine's controllers
   do not inherit your `ApplicationController`, so access is decided by configuration
   rather than by your `before_action`s. Every one of them denies by default.

4. **Everything is polymorphic.** Owners, records, users and authors are all polymorphic
   associations, because the engine cannot know whether your user is a `User`, a `Member`
   or an `Employee`. That is also why no engine table has a foreign key constraint
   pointing into your schema.

### Installing one feature at a time

The features on this page are unrelated to each other, and an app usually adopts one of
them. Rails' plain `bali:install:migrations` does not know that: it copies **every**
migration an engine ships, so asking for saved views also hands you every other
feature's table — tables you never asked for, permanently in the `db/schema.rb` every one
of your PRs reviews (#1079).

So name the feature. One task per table, listed by `bin/rails -T bali`:

```bash
bin/rails bali:install:migrations:saved_views
bin/rails bali:install:migrations:content_versions
bin/rails bali:install:migrations:entity_references
bin/rails bali:install:migrations:acknowledgments
bin/rails bali:install:migrations:block_editor_comments
bin/rails bali:install:migrations:dashboard_widgets
bin/rails bali:install:migrations:archivals
bin/rails bali:install:migrations:notices
```

Each copies exactly one migration, through the same copier the umbrella task uses: it
renumbers to the moment of the copy, keeps the `.bali.rb` suffix, and leaves a migration
you already installed alone. Run one now and the next one months later — that is the
point.

`bali:install:migrations` still copies every migration, for an app that really does want
everything. It now prints the per-feature list before it starts.

---

## Saved views (`bali_saved_views`)

The default storage behind the DataTable's "Views" dropdown: a named combination of
filters, belonging to an owner and to one listing.

```ruby
# The FilterForm resolves the engine's store for you
Bali::FilterForm.new(
  ...,
  saved_views_store: :default,
  saved_views_owner: current_user
)
```

Or use the store directly, which is what `:default` builds:

```ruby
store = Bali::SavedView.store_for(current_user, "movies_index")
store.list
store.save(name: "Finished", payload: { "attributes" => { "status_eq" => "done" } })
```

`owner` is polymorphic on purpose: the phase-2 idea of team or role views changes the
owner, not the schema. `storage_id` is the same key the FilterForm already uses to persist
filters, so a view belongs to exactly one listing.

**Configuration** (`config/initializers/bali.rb`):

| Config | Purpose | Default |
|---|---|---|
| `Bali.saved_views_owner` | Resolves the owner from the request | `->(controller) { controller.try(:current_user) }` |
| `Bali.saved_views_authorize` | Gates `Bali::SavedViewsController` | Owner present, else 403 |

The payload is sliced to the keys the FilterForm declares, so the UI cannot smuggle extra
data into the column. Someone else's view answers 404 rather than 403 — a 403 would
confirm it exists.

---

## Acknowledgments (`bali_acknowledgments`)

A signature book: *this person confirmed they read this*. Both halves are polymorphic, so
one table serves documents signed by `User`s, agreements signed by `Member`s, and whatever
comes next.

```ruby
class Document < ApplicationRecord
  include Bali::Acknowledgeable
end

@document.acknowledge(user: current_user)   # => Bali::Acknowledgment
@document.acknowledged_by?(current_user)    # => true
@document.acknowledgments                   # the signatures themselves
```

There is no macro to configure. The only thing the concern asks your model is
`version_label`, and it asks with `try`, so a model without versions works unchanged:

```ruby
class Document < ApplicationRecord
  include Bali::Acknowledgeable

  # Whatever you show people: "1.0", "Rev. C", "2026-Q2".
  attribute :version_label, :string, default: "1.0"
end
```

### What re-confirming does

`acknowledge` is **idempotent for the same version**: confirming twice returns the
signature that already existed, untouched. That is what makes the record usable as
evidence — the original `acknowledged_at` is when that person signed.

When `version_label` has **changed**, the person is signing a different text, so it is a
new act: the label *and* the date are both updated on the same row. There is never a
second row per person and record — the unique index on
`[acknowledgeable_type, acknowledgeable_id, user_type, user_id]` makes sure of it.

> **Note for anyone porting from gobierno-corporativo:** its `acknowledge` keeps the
> original `acknowledged_at` across a re-confirmation and only moves `version_number`. That
> leaves a row asserting someone signed v2.0 at a time when v2.0 did not exist yet. With
> only two columns the coherent reading is "`acknowledged_at` is when they signed
> `version_label`", so Bali moves them together.

### `content_version_id`

The column is there, nullable, **without a foreign key**, so that installing the signature
book never forces you to install the [content versions](#content-versions) table. When
both are present the concern fills it in with the record's newest version; when they are
not, it stays `nil`. You can always name it yourself:

```ruby
@document.acknowledge(user: current_user, content_version_id: some_version.id)
```

### The controller stays in your app

The engine deliberately ships **no** acknowledgments controller. The valuable part of one
is the `turbo_stream` response, and that renders a partial *of yours* — an engine
controller cannot do that without knowing your views. The whole thing is about twenty
lines:

```ruby
# app/controllers/acknowledgments_controller.rb
class AcknowledgmentsController < ApplicationController
  before_action :set_acknowledgeable

  def create
    authorize @acknowledgeable, :acknowledge?   # your authorization, your rules

    @acknowledgeable.acknowledge(user: current_user)

    respond_to do |format|
      format.turbo_stream                       # renders your own partial
      format.html { redirect_back fallback_location: @acknowledgeable }
    end
  end

  private

  # Whitelist, never `constantize` — the type arrives from the request.
  ACKNOWLEDGEABLE = { "document" => Document, "agreement" => Agreement }.freeze

  def set_acknowledgeable
    key = request.path_parameters.keys.find { |k| k.to_s.end_with?("_id") && k != :id }
    klass = ACKNOWLEDGEABLE[key.to_s.delete_suffix("_id")]
    raise ActiveRecord::RecordNotFound unless klass

    @acknowledgeable = klass.find(params[key])
  end
end
```

```ruby
# config/routes.rb
resources :documents do
  resources :acknowledgments, only: %i[index create]
end
```

Route it under each acknowledgeable resource and the nested `*_id` param tells the
controller what is being signed. Keep the whitelist: `params[:type].constantize` would let
a request name any class in your app.

### Read coverage

`Bali::ReadCoverage` answers "how much of the audience has signed?". The audience is
**injected** — the engine has no opinion about where it comes from, because that is the
part every app does differently (a department, a role, an explicit reader list):

```ruby
coverage = Bali::ReadCoverage.new(@document, audience: @document.readers, threshold: 80)

coverage.total_count          # => 4
coverage.confirmed_count      # => 3
coverage.pending_count        # => 1
coverage.confirmed_users      # => [#<User ...>, ...]
coverage.pending_users        # => [#<User ...>]
coverage.coverage_percentage  # => 75.0
coverage.below_threshold?     # => true
```

`audience` is any collection of user records — an Array or a Relation. All the objects
need is an `id` and a class, which is how they are matched against the polymorphic pair on
each signature. The signatures are read in a single query no matter how big the audience
is, and it does not group by department or area: that is your domain, not Bali's.

`threshold` defaults to `80`, the only value in production use today, but it is a
per-application policy, not a shared constant.

**An empty audience has no coverage, not zero coverage.** `coverage_percentage` returns
`nil` — `0/0` is not `0`, and reporting 0% would paint a dashboard red over records nobody
has to read, while reporting 100% would claim a coverage nobody confirmed. `nil` forces
whoever renders it to decide what goes there ("—", "No audience"), which is the honest
answer. `below_threshold?` still returns a boolean, and it is `false`: with nobody required
to read, nothing is outstanding. (gobierno-corporativo returns `0` and `true` here; this is
a deliberate change.)

### Porting the table from gobierno-corporativo

Its `acknowledgments` table is close but not identical:

| gobierno-corporativo | Bali | What to do |
|---|---|---|
| `user_id` bigint, `belongs_to :user` | `user` polymorphic | Backfill `user_type = 'User'` |
| `version_number` string | `version_label` | Rename; the name was colliding with the integer `version_number` of content versions |
| `document_version_id` | `content_version_id` | Only meaningful once content versions are installed |
| `ALLOWED_ACKNOWLEDGEABLE_TYPES` on the model | no whitelist on the model | The type never arrives from a request; whitelist it in *your* controller instead |

---

## Content versions

Shipped (#707): `Bali::ContentVersion` plus the `Bali::ContentVersionable` concern, with
the `create_bali_content_versions` migration. It backs DocumentEditor's version history
(preview and restore) — include the concern in the model whose content is versioned and
point the editor's `versions_url:`/`restore_version_url:` at the engine's endpoints (or
pass `record:` and let `:auto` resolve them).

## Comments and threads

Shipped (#706): `Bali::BlockEditorThread`, `Bali::BlockEditorComment` and
`Bali::BlockEditorReaction`, with the `create_bali_block_editor_comments` migration. They
back BlockEditor's comments sidebar — enable it with `comments:` in the editor's
`config:`.

## Entity references

Shipped (#708): `Bali::EntityReference` plus the `Bali::EntityReferenceable` concern,
with the `create_bali_entity_references` migration. It records which entities a document
mentions, so back-references ("mentioned in…") can be listed from either side.

---

## Archivable (`bali_archivals`)

Takes a host record out of circulation, with who did it, why, and what replaced it. One
polymorphic table serves every model, so a document, a policy and a contract share it.

Install the table:

```bash
bin/rails bali:install:migrations:archivals
bin/rails db:migrate
```

Opt a model in:

```ruby
class Document < ApplicationRecord
  include Bali::Archivable
  archivable reasons: Bali::Archivable::DEFAULT_REASONS,   # replaced no_longer_applicable superseded expired other
             successor_required_for: %i[replaced],
             reversible: false
end
```

`archivable` is optional: `include Bali::Archivable` alone takes the five default reasons, none
of them needing a successor, and makes the model irreversible.

| Method | Does | Raises |
|---|---|---|
| `archive!(by: nil, reason: nil, note: nil, successor: nil)` | Creates the current archival; returns it | `AlreadyArchived` when one exists, including a concurrent archive; `ActiveRecord::RecordInvalid` for an unknown `reason`, a missing required successor, a successor that is the record itself, or a `note` over 500 characters |
| `unarchive!(by: nil)` | Stamps `unarchived_at` and `unarchived_by` on the current archival; the row stays as history | `NotReversible` on a model without `reversible: true` (checked first); `NotArchived` when nothing is archived, including a concurrent reopen |
| `archived?` | Whether a current archival exists | |
| `archival` | The current archival, or `nil` | |
| `archivals` | Every archival, newest first | |
| `Document.archived` | Records with a current archival | |
| `Document.not_archived` | Records without one | |

The three errors (`AlreadyArchived`, `NotArchived`, `NotReversible`) live under
`Bali::Archivable`.

### Reasons and their labels

A reason is a string key from the model's list. Its label is looked up as
`activerecord.archival_reasons.<model>.<reason>` first, then
`bali_view.archivals.reasons.<reason>`, which ships in English and Spanish for the five defaults:

```yaml
# config/locales/es.yml
es:
  activerecord:
    archival_reasons:
      document:
        replaced: "Sustituido por otro documento"
        expired: "Vencido"
```

A custom reason (`archivable reasons: %w[withdrawn]`) needs only the model key; it does not need
an entry under `bali_view` and does not raise under `raise_on_missing_translations`.

### What replaced this

The concern adds no association for the successor. `Bali::Archival.where(successor: record)`
gives the archivals `record` replaced; to navigate from the successor, declare it on your model:

```ruby
has_many :predecessor_archivals, class_name: "Bali::Archival", as: :successor
has_many :predecessor_documents, through: :predecessor_archivals,
                                 source: :archivable, source_type: "Document"
```

### The trigger and the notice

The engine serves the form; your view links to it and shows the notice:

```erb
<%= render Bali::Link::Component.new(
      name: t('.archive'),
      href: bali.new_archival_path(record_type: 'Document', record_id: @document.id),
      drawer: true) %>

<%= render Bali::ArchivalNotice::Component.new(
      record: @document,
      successor_url: (document_path(@document.archival.successor) if @document.archival&.successor)) %>
```

The notice renders nothing for a record that is not archived. Pass `unarchive_url:` (for
example `bali.unarchive_archivals_path(record_type: 'Document', record_id: @document.id)`) to
add a "Reopen" button; do it only for a reversible model and a person who may reopen.

The form is a drawer body, served without a layout: the drawer inserts it, and the engine's own
layout links a stylesheet no host ships. To show it on a page of your own, render it yourself,
with the record in the URL as `new.html.erb` does:

```erb
<%= render Bali::ArchivalForm::Component.new(
      record: @document, successors: Document.not_archived.excluding(@document),
      return_to: documents_path,
      url: bali.archivals_path(record_type: 'Document', record_id: @document.id)) %>
```

The post still goes to the engine, so a validation failure comes back as the same layoutless
`422` body. `new_archival_path` takes `return_to:` as a query parameter too.

Where the person lands afterwards is `return_to` when it is a path or URL of your own host, else
the record's own page (`main_app.polymorphic_path(record)`). The controller reads it through
Rails' `url_from`, which drops anything else (`//host`, `https://other.example`, `javascript:`),
and passes the result to the form. The form trusts what it is given, as `link_to` does, so run a
`return_to` that comes from a request through `url_from` yourself. With one, Cancel is a link to
it: inside the drawer it only closes the drawer, on a page it navigates. Without one, Cancel is a
button that only closes the drawer, so on a page it does nothing. Pass `return_to:` when the
record has no route of its own: `polymorphic_path` would raise after the archival is committed.

The HTTP side needs four settings, the first two default-deny: see
[Archivals in Engines](engines.md#archivals-721). A malformed `archival` parameter answers
`400`; a validation failure answers `422` and re-renders the form in the drawer.

### One `Archivable` per model

`Bali::Archivable` is namespaced, so it never resolves to an `Archivable` of your own, but one
model cannot include both: they define the same `archive!` and `archived?`. Four fleet apps
have an `Archivable` already (an `archived_at` flag): afal-apps, opina, costa-norte and
centinela-web. Gobierno-corporativo has one too, and replaces it with this one.

### Porting the table from gobierno-corporativo

| gobierno-corporativo | Bali | What to do |
|---|---|---|
| `document_id` | `archivable` polymorphic | `archivable_type = 'Document'` |
| `user_id` (`belongs_to :user`) | `archived_by` polymorphic | `archived_by_type = 'User'` |
| `obsolescence_reason` (the key) | `reason` | Renamed; blank becomes NULL |
| `reason` (the free text) | `note` | Renamed — the two used to read as the same thing |
| `successor_document_id` | `successor` polymorphic | `successor_type = 'Document'` when present |
| `OBSOLESCENCE_REASONS` | `Bali::Archivable::DEFAULT_REASONS` | Same five keys |
| one row per document, forever | `unarchived_at` / `unarchived_by` | Unused while the model is irreversible |

---

## Inbox and notices (`bali_notices`)

One topbar icon, one popover and one page, each with two tabs: «Pendientes», what is waiting on the
person, read live from your models; and «Avisos», what happened, stored when it happened. A
notice about something that is also waiting on the person folds into that item instead of
appearing twice (#1512).

The two halves share no table. The inbox has none: providers you register answer, for one
person, what is pending, and an item leaves when the thing is resolved. Notices are rows in
`bali_notices`, with their text written at creation and a delivery log for email in
`bali_notice_deliveries`.

Install both tables:

```bash
bin/rails bali:install:migrations:notices
bin/rails db:migrate
```

### Notices

Register every kind, and include the concern in the models notices are about:

```ruby
# config/initializers/bali.rb
Bali.notice_kinds = {
  signature_assigned: { email: :immediate, announces: :signature },
  request_submitted: { email: :digest },
  newsletter: { email: :immediate, queue: :low },
  story_assigned: {}
}
Bali.notices_mailer = "NotificationMailer"
Bali.notices_deliver_if = ->(_notice) { !DataImport.running? }

class Signature < ApplicationRecord
  include Bali::Notifiable
end

signature.notify(recipient: approver, kind: :signature_assigned, message: "Firma el acta de cierre",
                 actor: requester, action_url: new_signature_decision_path(signature))
```

| Kind option | Does |
|---|---|
| `email:` | `nil` (in-app only, the default), `:immediate` (one email when created), `:digest` (waits for the hourly digest) |
| `queue:` | The queue an `:immediate` email goes on |
| `announces:` | The inbox kind this notice announces — see «Folding» below |

- `notify` does nothing for a blank recipient.
- With an `idempotency_key:` already used, `notify` returns that notice instead of a second one. It does this inside a savepoint, so the caller's transaction survives the rejected insert.
- A notice about nothing is `Bali::Notice.create!(recipient:, kind:, message:)`.
- A notice of an unregistered kind is invalid.

The model is `Bali::Notice`. `Bali::Notification` is the deprecated alert component's module until
4.0, and a class cannot reopen a module.

### Email

- **Writing the row.** An `email:` kind writes its delivery row in the notice's own transaction, unless `Bali.notices_deliver_if` says no. A crash between the two cannot drop an email silently.
- **`:immediate`.** These go through `Bali::NoticeDeliveryJob`, which calls `Bali.notices_mailer.constantize.notify(notice).deliver_now`. Your mailer keeps every template it has.
  - The job retries five times with `polynomially_longer`.
  - The row ends `delivered`, or `failed` with the exception's class and message, and that last failure goes to `Rails.error`. An error tracker hears it when it subscribes there: sentry-rails does with `config.rails.register_error_subscriber = true`, which bali-runtime sets for the fleet.
  - A delivered row is never sent again.
- **`:digest`.** These wait for `Bali::NoticeDigestJob`. Schedule it hourly as soon as any kind has `email:`, digest or not, because each run also enqueues again every `:immediate` delivery left `pending` for over an hour. That is the case of a job a worker of the previous deploy took without knowing its class.

  ```yaml
  # config/recurring.yml (Solid Queue)
  production:
    notice_digest:
      class: Bali::NoticeDigestJob
      schedule: every hour
  ```

  Each run works like this:
  - It claims the pending rows. On Postgres an overlapping run skips the ones already locked.
  - It marks `skipped` what the person already read in the app.
  - It sends one email per recipient through `Bali::NoticeDigestMailer`, which inherits `Bali.notices_parent_mailer` (`"ApplicationMailer"` by default), so it carries your layout and sender.
  - A kind with three or more notices gets its own block; the rest share «Otros avisos».
  - Rows link to each notice's `action_url`, made absolute, and never to an endpoint that marks it read: mail scanners fetch every link.
  - A run killed mid-send leaves rows in `sending`. They go back to `pending` after an hour, so a digest can go out twice but never gets lost.
  - A digest that fails for the fifth time goes to `Rails.error` too.

The digest's recipient must answer `email`, and `first_name` or `name` for the greeting. Its copy
is under `bali_view.notices.digest`. Override `app_name`, and give each digest kind its heading:

```yaml
es:
  bali_view:
    notices:
      digest:
        app_name: "AFAL Apps"
        kinds:
          request_submitted: "Solicitudes por revisar"
```

### Pendientes: providers

A provider answers what is waiting on one person. This is the contract gobierno-corporativo's
inbox already used:

```ruby
class SignaturesProvider
  include Bali::Inbox::Provider

  def kind = :signature
  def icon = "signature"          # "inbox" by default

  # A relation or an Array, preloaded for build_item; permission early-outs go here.
  def pending_for(user)
    Signature.where(approver: user, decision: "pending").includes(:signoff)
  end

  def build_item(signature, user:)
    item signature, title: signature.signoff.title, subtitle: signature.signoff.area_name,
                    due_at: signature.due_on, requested_by: signature.signoff.requested_by&.name,
                    href: new_signature_decision_path(signature)
  end
end

# config/initializers/bali.rb — by module, by class name, in the order of the filter pills
Bali.inbox_providers = { governance: %w[SignaturesProvider ApprovalsProvider] }
```

- `pending_count_for(user)` defaults to `pending_for(user).size`, which is a `COUNT` on a relation. Override it when you can count more cheaply than you list.
- `build_items(records, user:)` maps `build_item`. Override it for one lookup over the whole batch.
- `item(record, **fields)` fills in `kind` and `record`.
- The item's other fields are `title` (required), `subtitle`, `href`, `due_at` (a `Date` is due at the end of its day and runs late by days of the app's zone — «venció hace 2 días», «venció ayer» — as does a time at the end of its day, `due_on.end_of_day`; any other time runs late by the time since it), `requested_by` and `module_key`. An item takes its provider's module unless it names its own — for a kind whose records span modules, like gobierno-corporativo's workflow steps. The module it names is a key of `Bali.inbox_providers`, even one with no provider of its own (`documents: []`): the module filter offers those keys and nothing else.
- `priority` (`0` by default; higher first, unlike Solid Queue's) orders providers within each band: Centinela's emergencies before its older alerts in «Vencidos». The bands still lead, because the page and the popover group by them. Within a priority, items sort by due date.
- An item's address is its kind and its record's GlobalID: `/inbox/items/:kind/:gid`.
- A kind registered twice raises on first use.
- Providers are named by class, so a development reload never keeps a stale one.

`Bali::Inbox::Query.new(user)` is public:

| Method | Returns |
|---|---|
| `count(pending_by_module: {})`, `counts_by_kind` | What the badge and the filter pills show. `pending_by_module` takes what the caller already counted, as `Badge.compute` does |
| `items(module_key: nil, kind: nil)` | Sorted into «Vencidos» (past due), «Esta semana» (due within 7 days) and «Después» (later or undated). At most `FETCH_CAP` (100) per provider, the first in `pending_for`'s own order and before the module filter — a provider that can pass 100 orders it by due date, or an overdue item can fall past the cap |
| `capped?` | Once `items` ran, whether it may have left something out: a provider hit the cap and, under `module_key:`, what it cut can be of that module — the provider is that module's, or its first `FETCH_CAP` items name another |
| `find(kind, gid)` | The item, or `nil` when it is not pending for this user. The gid is only ever matched inside that kind's own `pending_for`, so a forged one reaches nothing |
| `fresh_keys(items)`, `mark_seen!(item)`, `mark_record_seen!(record)` | The «Nuevo» marks, and reading them: by the item, or by its record for a screen that has no item |

Labels are yours, under `bali_view.inbox.kinds.<kind>` (with `one`/`other`, since the pills
pluralize) and `bali_view.inbox.modules.<module>`. Both fall back to the humanized key.

### Folding

`announces: :signature` says that this notice tells someone a `:signature` item is now waiting on
them, about the notice's own `notifiable`. Such a notice behaves like this:

- It never appears in «Avisos».
- It never counts toward the icon's dot.
- It marks the item whose `record` is its `notifiable` «Nuevo», for the same recipient, while it is unread.
- Viewing the item reads it, and so does «Marcar todos como leídos».
- Its email still goes out as its kind says.

Declare it only where the notice and the provider are about the same record for the same
people. A notice that announces an item its provider never shows that person stays out of sight
for good. That is right when the person's turn has passed, and wrong when the provider has a bug.
An `announces:` naming a kind no provider has raises on first use.

### The controller, the routes and the topbar

```ruby
class ApplicationController < ActionController::Base
  include Bali::Concerns::Controllers::InboxBadge   # `inbox_badge`, refreshed by the user's writes
end

class InboxesController < ApplicationController
  include Bali::Concerns::Controllers::Inbox
end

# config/routes.rb
resource :inbox, only: :show do
  get :popover
  get :badge
  get "items/:kind/:gid", action: :item, as: :item
  get "items/:kind/:gid/open", action: :open_item, as: :open_item
  get "notices/:id/open", action: :open_notice, as: :open_notice
  post :read_all
end
```

```erb
<% topbar.with_action do %>
  <%= render Bali::Topbar::Inbox::Component.new(
        badge: inbox_badge, href: inbox_path, popover_url: popover_inbox_path,
        badge_url: badge_inbox_path, stream: current_user) %>
<% end %>
```

- **The host's controller.** `InboxesController` is yours, so your authentication, layout and rescue apply. No authorize lambda is needed: providers filter by person and notice queries by recipient.
- **The owner.** Both concerns read `inbox_owner`, which is `current_user` by default. Without one, `inbox_badge` is `nil`, the icon renders nothing, and the inbox actions answer `401`.
- **The views.** Bali's sit behind yours. An `app/views/inboxes/show.html.erb` replaces the page.
  - A partial `inbox/items/_<kind>.html.erb`, which gets `item`, replaces the generic detail for that kind.
  - The detail for an item that is no longer the person's is the same whether it was resolved, is someone else's or never existed.
- **Opening is reading.** `item`, `open_item` and `open_notice` mark notices read.
  - Their links carry `data-turbo-prefetch="false"`, so a hover does not read them.
  - Not while someone acts as the owner. When the controller answers `impersonating?` (bali-auth's helper) with `true`, `owner_reading?` is false: nothing is marked read and «Marcar todos como leídos» is not offered. An admin looking at someone's inbox leaves their «Nuevo», their dot and their digest email as they were. A host action of its own that marks read asks `owner_reading?` first.
  - `open_notice` follows an `action_url` on this site — a path, or a URL with this host (Rails' `url_from`). Anything else lands on the «Avisos» tab.
  - `open_item` takes `to`, for a page of yours that opens the item somewhere other than its `href`. It marks the item read and goes to `to` when it is on this site, by the same rule; otherwise to the `href`. The link carries `data-turbo-prefetch="false"`, as Bali's own do: Turbo prefetches a link on hover, and `open_item` marks read on that GET.

    ```erb
    <%= render Bali::Link::Component.new(name: "Review", data: { turbo_prefetch: "false" },
          href: open_item_inbox_path(kind: item.kind, gid: item.gid, to: new_task_review_path(item.record))) %>
    ```

    Not from a `drawer:` link: the drawer loads a redirect's destination as the whole page.
  - A screen of yours that opens the record itself, such as a panel in a drawer, calls `mark_inbox_seen(record)` (`InboxBadge`, private). Nothing is marked while someone acts as the owner (`owner_reading?`), nor for a prefetch (`X-Sec-Purpose` from Turbo, `Sec-Purpose` from the browser's speculation rules). A `drawer:` link is never prefetched; a page link to that screen still carries `data-turbo-prefetch="false"`, because Turbo would serve the click from the prefetched page, which marked nothing.

    ```ruby
    class TaskReviewsController < ApplicationController
      def new
        @task = Task.find(params[:task_id])
        mark_inbox_seen(@task)
      end
    end
    ```
- **The badge.** The icon's number is `Query#count`; its dot means unread notices that announce nothing. Both are cached per person for one minute.
  - A new notice, a mark-read through the engine, and any request of the person's that is not a GET expire the cache.
  - Someone else's action that changes your items without a notice shows within the minute.
  - With a warm cache a page runs one cache read and no provider or notice query.
  - Not while someone acts as the owner (`owner_reading?` false). The icon and the popover then count on every request and leave the person's cache alone: a host may show that session fewer rows, and the person would see its number on their next page.
  - `Bali::Inbox::Badge` is public in five calls: `for(owner)`, the cached numbers `inbox_badge` reads; `compute(owner, pending_by_module: {})`, counted now; `write_from(owner, pending_by_module: {})`, counted now and cached; `expire(owner)`; and `refresh(owner)`, which also tells the person's open pages. `Badge.new` and `write` are not: a member added to `Badge` would break a host that builds one.
  - A page of yours that already counted a module's items hands the count over instead of repeating Bali's rule: `write_inbox_badge(pending_by_module: { projects: @pending_tasks.size })` in the controller (`InboxBadge`), which also sets that request's `inbox_badge`. The key is a module of `Bali.inbox_providers` with providers, and its count stands for every provider under it; any other key raises `ArgumentError`. Bali counts the other modules and the unread notices, as `compute` does. It writes nothing while someone acts as the owner: it would be the number they see on their next page. Outside a controller, `Bali::Inbox::Badge.write_from(user, pending_by_module:)` writes unconditionally, so ask your own impersonation check first.
  - Once its transaction commits, writing a notice does not fail on account of the badge or the email. A failure in the broadcast or in the delivery job's enqueue — Action Cable's database down, the queue unreachable — goes to `Rails.error` instead of raising into whoever wrote it. The cache is expired before the broadcast, so the next page load counts again, while a page already open keeps its old number until it loads another; the hourly sweep resends an email whose job never went in. The delivery row is written inside the transaction, so a failure writing it still rolls the notice back.
- **turbo-rails.** The popover and «Marcar todos como leídos» answer with Turbo Streams, so the inbox needs turbo-rails, as dashboard widgets do; Bali's gemspec does not declare it.
- **The stream.** `stream:` subscribes the page to `[owner, :bali_inbox]`. Each new notice broadcasts a signal that carries no count, and the icon fetches `badge_url` again. That needs Action Cable too; without `stream:` the icon refreshes on the next page.
- **Layouts an engine renders too.** bali-auth's, bali-analytics' and Flightdeck's controllers inherit the host's `ApplicationController`, so `inbox_badge` is there on their screens; the layout only needs `main_app.` route helpers.

### Porting from afal-apps

| afal-apps | Bali | What to do |
|---|---|---|
| `notifications` | `bali_notices` | Copy keeping each `id`; move the sequence past the highest plus a gap, so the old container's inserts during the deploy keep free ids |
| `recipient_id`, `actor_id` | `recipient`, `actor` polymorphic | `*_type = 'User'` |
| `notifiable`, `kind`, `message`, `action_url`, `read_at` | the same | As they are |
| `Notifiable#notify` | `Bali::Notifiable#notify` | Same signature |
| `Notification::EMAIL_KINDS` | `email: :immediate` | One line per kind in `Bali.notice_kinds` |
| `TARGET_STATE_KINDS`, `target_resolved?` | `announces:` | Folding replaces the per-kind resolver |
| `TDFlow::Inbox::PROVIDERS` | `Bali.inbox_providers` | Each provider returns records and builds items |
| `Current.unread_notifications_count` | `inbox_badge` | Cached, refreshed by writes and new notices |

---

## Dashboard widgets (`bali_dashboard_widgets`)

A user-arrangeable bento dashboard: which widgets an owner sees, in what order, at what
size.

```bash
bin/rails bali:install:migrations:dashboard_widgets
bin/rails db:migrate
```

### The three pieces

`Bali::Widget::Base` is the contract a widget class implements. `Bali::DashboardWidget::Store`
reads and writes one owner's arrangement. `Bali::WidgetGrid::Component` renders it.

### The pattern is the type

A widget does not declare what shape it is; it **inherits** it. There are five bases, one per
shape, and picking one is what supplies both the declarations you may use and the methods you
owe:

| Base | The card shows | You implement | You declare |
|---|---|---|---|
| `Bali::Widget::ValueBase` | one figure | — | `value`, `display_value` |
| `Bali::Widget::ListBase` | how many, and which | — | `list`, `row` |
| `Bali::Widget::TrendBase` | a figure and how it moved | — | `trend`, `series` |
| `Bali::Widget::ProgressBase` | a ring toward a goal | — | `goal`, `series` |
| `Bali::Widget::CheckBase` | does it pass? | — | `check` |

This is single inheritance on purpose: **a widget is exactly one of these.** A class that could
claim two shapes could claim them inconsistently, and the card would have to ask which one it
meant. It never asks: a pattern answers only for what it *is*, and the card defaults the rest
(`items` to `[]`, `trend`, `series`, `goal` and `state` to `nil`). A `ValueBase` is not a thing
with no ring — it is a thing with a figure, and is never asked about rings. The uniform interface
is something the card wants, so the card builds it.

**Every pattern declares its data rather than defining methods for it.** A widget is a class body
of declarations; the only methods you write are private helpers two declarations share. A missing
one fails loudly rather than rendering half a thing — a `TrendBase` with no `t.current` raises
`NotImplementedError` naming the declaration.

```ruby
class LowStockItems < Bali::Widget::ListBase
  default_size :medium

  list { Item.low_stock.order(:name) }

  row do |r|
    r.title :name
    r.subtitle :outlet_name
    r.href { |item| item_path(item) }
  end

  view_all_path { items_path }
end
```

**`list` is the primitive.** `count` and the preview rows both fall out of one declaration, so
a list widget states its collection once.

**Order the scope yourself**, in the scope — there is no `order_by:` keyword, because there is
one obvious place to write it and it is the place you would write it anyway. Bali applies
`limit` *after* your block returns, so ordering written inside the scope is always applied
first. An unordered scope pages the preview off whatever the database happened to return, which
is a different bug in every database. `limit:` defaults to `ListBase::PREVIEW_ROWS` (8), which covers
every built-in size; raise it only if you have also raised `Card::Component.rows_budget` past eight.

**`list` takes a block and nothing else**, and that is deliberate rather than terse. A class
body runs once at boot, so a relation written there closes over the moment the process started:
`where(due_date: Date.current..)` would keep that day's window and the tile would show the wrong
week until a redeploy. The reloader re-runs the class body on every request, so the bug cannot
reproduce in development — it is silent, and only in production.

The block is re-read on every render and runs against the widget, so it also reaches `context`
and private helpers. A scope frozen into the class body could never be tenant- or user-scoped,
which is most widgets in a real app:

```ruby
list { Task.for_tenant(context.tenant).due_after(Date.current).order(:due_date) }
```

**`row` declares all three fields, and each takes the same three forms.** One rule, no
exceptions:

| You write | It means |
|---|---|
| `r.title :name` | a **Symbol** is sent to the **record** |
| `r.href { \|movie\| movie_path(movie) }` | a **block** runs on the **widget**, with the record yielded |
| `r.subtitle "In stock"` | a **String** is the value itself |

The Symbol is the point: `r.title :name` says everything `->(r) { r.name }` would. The block is
for anything computed, and it runs against the widget rather than the record — which is what lets
it reach route helpers, `context` and your own private methods. That is also why it takes the
record as an argument instead of reading it off `self`.

`r.title` is required; a row with no title renders blank, which reads as a data problem rather
than an unfinished widget, so it raises instead. `r.subtitle` and `r.href` are optional.

Each setter writes its own attribute, so **two `row` blocks merge field by field** rather than
the second replacing the first.

Because the block runs on the widget, **name the record parameter and use it** — don't reach for
attributes bare. `size`, `count`, `items`, `title`, `key` and `join` are all widget methods, and
several are ordinary column names too: inside `r.subtitle { … }`, a bare `size` is the widget's
size, not the record's. `join(a, b)` is one you will want — it joins two parts with the card's
separator and drops the blank ones, so a row with only one half renders no dangling divider.

```ruby
r.subtitle { |studio| join(studio.country, studio.size&.humanize) }
```

**A series draws a `:line` or a `:bar`, and nothing else.** `TrendBase` defaults to `:line`,
`ProgressBase` to `:bar`, and `s.type` takes only those two — validated at class-definition time,
so a typo is a boot failure rather than a blank tile. They are the two that survive the size
ladder: both have axes for the sparkline to strip below `large`, and both still read at a 2×1.
Chart.js's axis-less types (`pie`, `doughnut`, `polarArea`) do not, and a widget that wants one
wants the `body` slot and its own chart instead.

### A check is ternary, and its name carries the polarity

`CheckBase` answers one question with `true`, `false`, or **`nil` for "not checked yet"**:

```ruby
class BackupsHealthy < Bali::Widget::CheckBase
  default_size :small

  check do |c|
    c.value { Backup.last&.succeeded? }
    c.pass  "Healthy"
    c.fail  { "#{Backup.failures.count} failing" }
  end
end
```

`nil` is a third state, not a failure — it draws the muted icon and reports `count` 0, which is
what stops a pending check from claiming a pass. `false` reports `count` 1, because **a failing
check is not an empty one**: `count.positive?` is what drives the card's muted "nothing here"
treatment, and a red tick is an answer.

`c.pass` and `c.fail` default to Bali's own wording, so a check needing no custom copy declares
only its value. Both take the same three forms as every other field.

**Phrase the check so `true` is good.** There is no `positive_when` here as there is on a trend,
and that is deliberate: a trend's number has no polarity of its own — 12% up is neutral until you
say what it measures — so it must be declared. A check's *name* states it. "Backups healthy",
"Certificate valid", "Queue draining". Named the other way round the card renders a green tick
for bad news.

The card draws it through `Bali::BooleanIcon`, which owns the icon, the colour and the
screen-reader label for all three states — colour alone would fail WCAG 1.4.1.

`supports :small` by default, for `ValueBase`'s reason: a check is one fact, and there is nothing
to fill a 2×2 with.

### The sizes you offer are a promise about the data you have

`medium` and `large` put a context region beside or above the headline. `ValueBase` therefore
offers `small` alone, and that is the class's point rather than a limitation of it: a bare
figure at `large` is a title, a number and most of a 2×2 cell of whitespace. Say `supports`
yourself to override it.

`supports` is **declared, never inferred from the data.** Inferring "this widget has no series,
so hide `large`" would mean loading every widget just to render a picker — collapsing the
`authorized?`/data split that lets the picker list the authorized set without loading a widget. It
would also make the offered sizes vary with the data: a widget whose series is empty this week
would silently stop offering a size the user had already chosen. Apple declares
`supportedFamilies` for the same two reasons.

Both `default_size` and `supports` are validated at class-definition time, and `supports`
additionally rejects a default the user could not choose — a typo is a boot failure, not a
`KeyError` the first time someone opens the dashboard.

**Changing a `default_size` does not move a dashboard that already exists.** Every write
persists a concrete size — `Bali::Widget::Placement` resolves an omitted or retired name to
`default_size` at construction, and that is what is stored — so an arrangement is frozen at
the sizes its owner was shown. A new default reaches dashboards written after it, and leaves
the rest exactly where their owners left them, deliberately: a layout must not rearrange
itself under someone because a library was upgraded. To move existing rows, migrate them.

### What every widget gets from `Base`

`view_all_path` is on `Base` rather than on `ListBase`, because a figure, a trend and a ring
all link somewhere just as a list does. Route helpers are not available to a widget by default:
put `include Rails.application.routes.url_helpers` in a concern your widgets share, the way
`test/dummy/app/widgets/widget_routes.rb` does. (A shared `ApplicationWidget` superclass is not
an option here — the superclass slot belongs to the pattern.)

`authorized?` is a HOOK, never a rule Bali owns: roles, tenancy and feature flags are things only
your app can see, and it defaults to `true`. It must not touch the database — that split is what
lets the picker list the offering without loading anything. `context` is whatever your app needs
to gate on (a Pundit context, a user, nothing at all); Bali never reads it itself.

A list's preview is capped at `ListBase::PREVIEW_ROWS` (8 rows) while `count` reflects the whole
scope, which
is what lets a widget stay ignorant of the size its card renders at.

**One widget's failure must not take the page with it — but a widget does not rescue itself.**
It raises like any other object, and `Bali::Widget::Component` is an ERROR BOUNDARY around one
tile: it catches, reports, and renders a degraded "Couldn't load" card in that tile's place,
keeping the section so the tile stays draggable and resizable. The rescue is a rendering concern
— "one of twelve tiles must not kill the page" is a fact about the page, and a widget knows
nothing about being one of twelve.

In **development** the boundary RE-RAISES, because a widget bug in front of the person who can
fix it is a bug rather than a permanently apologetic tile. Everywhere else — production, and your
own test suite — it degrades. The exception is `Bali::Widget::Unavailable`, which a host raises
deliberately when a source is known to be down: that degrades in development too, since there is
nothing for a developer to fix:

```ruby
value { raise Bali::Widget::Unavailable, "the box office feed is down" }
```

### The five ladders

The card shows the same fact at every size and adds context as the canvas grows. It never
changes subject.

| Pattern | small → medium → large |
|---|---|
| **Value** | figure *(the only size it offers)* |
| **Check** | icon and label *(the only size it offers)* |
| **List** | count → count + 3 rows → count + 7 rows |
| **Trend** | figure + trend → + sparkline → + axed chart |
| **Progress** | ring → ring + sparkline → ring + axed chart |

A `small` card is a different card, not a narrower one: it drops everything but the headline
and the whole tile becomes one link, because a tile that size supports exactly one tap target.

```bash
bin/rails g bali:widget StudioFoundings --pattern trend --size medium
```

scaffolds exactly that pattern's required declarations — a raising placeholder in each, the
optional ones commented out, and the reasoning beside them — which is the shortest way to learn
what one needs.

### The widget's copy is yours, in your own locale scope

A widget's `title`, `short_title`, `description` and `empty` come from **your** app's locale
files, under a plain `widgets.<key>.*` scope — deliberately NOT under `bali_view.*`, which is
where Bali keeps its own chrome (the Edit/Done labels, the size names, "Couldn't load"). Bali
ships that chrome in `en` and `es`; the widget's own words are host content and it has none.

The `key` is derived from the class name **without its namespace**, so `LowStockItems` reads
`widgets.low_stock_items.*`. That means it is not unique by construction: `Reports::Overdue` and
`Tasks::Overdue` derive the same key, and Bali raises `Bali::Widget::DuplicateKey` rather than
letting one silently win. Declare one explicitly to disambiguate:

```ruby
class Overdue < Bali::Widget::ValueBase
  key "tasks_overdue"
end
```

Keys are deliberately *not* namespace-qualified. A qualified key would be `constantize`-able, and
this design's security property is that a submitted key becomes a widget only by being found in
the authorized offering — never by being resolved to a constant. It would also break every stored
row the day a class moved namespace, where today that refactor is free.



```yaml
en:
  widgets:
    low_stock_items:
      title: "Low stock items"
      short_title: "Low stock"        # optional; falls back to title
      description: "Ingredients running low"
      empty: "Nothing running low"
```

Without these you get `translation missing` on the card, so add them when you add the widget.
Point `Bali::Widget::Base.i18n_scope` elsewhere if `widgets` collides with something you
already use, or override the four class methods directly — which is what the Lookbook previews
in this engine do, since they have no locale file of their own.

### Gating: building the `offering:`

`Bali::DashboardWidget::Store` never decides who can see what. It is handed the
already-authorized set and can only subset, reorder and resize it — a stale or tampered
widget key finds nothing in that set and is inert.

```ruby
def offering
  Bali::Widget.authorized_for(WIDGETS.map { |klass| klass.new(pundit_user) })
end
```

`Bali::Widget.authorized_for` selects on `#authorized?`. It costs only whatever your `authorized?`
bodies cost — the hook **may** query (the dummy app's `ActiveStudios` runs one `EXISTS`), it just
must not run the widget's own data queries. Authorization and loading are deliberately kept
separate, which is what lets a picker list thirty widgets without loading thirty widgets.

Bali calls it once or twice per request and **does not memoise for you**: its own default is a
constant, and a host whose rule is expensive knows that where Bali cannot. Memoise in your own
hook if it costs something.

**You do not have to call it.** `Store` gates the `offering:` it is handed — in its
constructor, and again inside `arrange` and `choose` — so a host that forgets cannot widen the
boundary: a widget whose `authorized?` is false is not persistable and not renderable, whatever
list you pass. Calling it yourself is still worth it when you want the authorized set for
something else, such as building the picker's checkboxes; filtering twice is free.

### Constructing a `Store`

```ruby
layout = Bali::DashboardWidget::Store.new(
  owner: current_user,
  context: @tenant.id.to_s,   # the scoping string; "" for a single-tenant app
  dashboard_key: "today",     # which dashboard, for a host with more than one
  offering: offering
)
```

There is no `DashboardWidget.store_for` shortcut, unlike `Bali::SavedView.store_for`.
`Store.new` takes four keywords and a shortcut that forwarded all four unchanged
bought a saved line and a second name for one thing.

Two different things are both called "context" here, and they are not the same one.
`Store.new(context:)` is a scoping STRING — a tenant id — and it is unrelated to
`Bali::Widget::Base#context`, the actor object a widget's `authorized?` gates against.
`Store` never sees the actor object; `Base` never sees the scoping string.

`Bali::DashboardWidget::Store` is the DEFAULT implementation, not a requirement. A host
that already persists dashboards elsewhere — an existing table, its own model — can pass
its own object wherever a `Store` is expected, and never runs
`bali:install:migrations:dashboard_widgets`. See **Bring your own store** below.

### Rendering

```erb
<%= render Bali::WidgetGrid::Component.new(
      url: widget_layout_path, add_path: edit_user_widgets_path) do |grid| %>
  <% grid.with_heading { tag.h2("Today", class: "text-lg font-semibold") } %>
  <% layout.widgets.each do |widget| %>
    <% grid.with_widget(widget) %>
  <% end %>
<% end %>
```

`with_heading` replaces only the leading text next to the Edit/Done controls — the
controls themselves are structural and always render, deliberately, so a heading override
can never delete the dashboard's one entry point into edit mode.

A widget that isn't a list fills the card's `body` slot instead of falling through to the
default row list:

```erb
<% grid.with_widget(widget) do |card| %>
<% end %>
```

`add_path:` is optional. When given, a dashed "+" tile appears in edit mode — and, when
the grid has no widgets at all, it becomes the empty state's own call to action, so a host
that configured `add_path:` still has a way to add its first widget.

**There is currently no way to render a plain, non-editable grid.** `url:` is a required
keyword and the Edit/Done controls always render — deliberately, so a heading override
can never delete the dashboard's only entry point into edit mode (see above). One
consequence of that guarantee is that `Bali::WidgetGrid::Component` cannot express a
read-only bento: an admin viewing someone else's dashboard, an embedded summary, a
read-only export. A host that needs one today has to compose its own layout directly out
of `Bali::Widget::Component` cards. This is a current limitation, not a contract Bali is
promising to keep.

### The write path

**The fastest way in is `Bali::Concerns::Controllers::DashboardWidgets`.** It ships every
action a customisable dashboard needs, plus default templates for the grid and the picker, so
a host writes a catalog, an owner and nothing else:

```ruby
class DashboardController < ApplicationController
  include Bali::Concerns::Controllers::DashboardWidgets

  dashboard_widgets catalog: [
    OverdueTasks, ProductionBudget,   # the compact facts
    CostSpikes,                       # the metric
    LowStockItems                     # the list
  ]

  private

  def widget_owner = current_user
end
```

```ruby
# config/routes.rb
resource :dashboard, only: %i[show create edit update destroy] do
  patch :arrange
  get :refresh
end
```

| Action | Verb + path | What it is |
|---|---|---|
| `show` | `GET /dashboard` | the grid |
| `edit` | `GET /dashboard/edit` | the picker |
| `update` | `PATCH /dashboard` | save the picker (`Store#choose`) |
| `arrange` | `PATCH /dashboard/arrange` | drag, resize, remove (`Store#arrange`) |
| `destroy` | `DELETE /dashboard` | restore defaults (`Store#reset`) |
| `create` | `POST /dashboard` | adopt the defaults (`Store#adopt`), then edit mode |
| `refresh` | `GET /dashboard/refresh` | re-render the named cards (`?keys[]=`) |

The human-facing pair is plain REST — `edit` renders the form, `update` saves it. `arrange` is
verb-named and separate because it is not a form: it is what the grid's own JavaScript PATCHes
on every gesture, and it answers `204` for a move but a Turbo Stream for a **resize**, since a
card's interior is server-rendered and a grown card would otherwise keep its smaller body.

**`catalog:` is widget classes, and its order is the default dashboard** — an owner with no
stored rows sees the offering in exactly that sequence, top-left to bottom-right. Instantiating
and gating them is the concern's job; you do not write `ALL.map { |k| k.new(user) }`.

**It belongs to the dashboard, not to the app.** Write the list in the controller that owns the
dashboard rather than in a shared `Widgets::ALL` constant: two dashboards are two orderings that
may overlap, and one app-wide list stops being the right shape the moment there is a second one.

#### More than one dashboard

Each controller declares its own catalog, and `dashboard_key` defaults to `controller_path`, so
two dashboards need no extra wiring. Rows are scoped by `(owner, context, dashboard_key)` — the
same widget can sit on both at different sizes, and rearranging one never touches the other.

```ruby
class Sales::DashboardController < ApplicationController   # dashboard_key: "sales/dashboard"
  include Bali::Concerns::Controllers::DashboardWidgets
  dashboard_widgets catalog: [Revenue, Pipeline, TopAccounts]
  …
end
```

#### Keeping a widget current

A widget that goes stale between page loads declares how fast:

```ruby
class OverdueTasks < Bali::Widget::ValueBase
  refresh_every 30.seconds
  value { Task.overdue.count }
end
```

The card then asks the server for itself on that interval and swaps in the
turbo-stream that comes back — the same exchange a resize already uses, without the write.
**One URL for every widget:** the card sends its own key to `refresh`, so a widget needs no
route, action or controller of its own. The key is resolved against the offering like any
other, and the card comes back at the size **this owner stored**, not the widget's default.

`refresh_every` is off unless declared: most widgets answer a question that does not change
between page loads, and polling them costs a query per tile per interval for nothing. The
minimum is 5 seconds, checked at class-definition time — `0.5` for `5` is a plausible typo
that turns one tile into a load generator.

A card refreshes only when the page supplied a `refresh_url:`, so a widget rendered in a
preview, a test, or on its own outside a dashboard degrades to static rather than erroring.
`Bali::WidgetGrid::Component` passes it to every card for you.

**Four things stop a tick,** all of which defer rather than cancel — a refresh is never urgent:

| | |
|---|---|
| the tab is hidden | a backgrounded dashboard would otherwise poll for hours; it refreshes on return |
| the grid is in edit mode | SortableJS is tracking those nodes, and a replacement mid-drag drops the one under the pointer |
| a request is in flight | a slow server must not accumulate a queue of stale requests |
| focus is inside the card | a replaced element takes focus to `<body>` with it |

A failed refresh is **silent**, unlike a failed save. A save that fails loses work the user
did; a refresh that fails loses nothing, since the card keeps showing the last good answer.

**But a card that has stopped refreshing stops claiming to be current.** Every refreshing card
carries a `<time>` saying how old it is. It is `sr-only` while things are working — a healthy
dashboard costs a sighted reader nothing — and the controller reveals it after **two**
consecutive failures. One failure is a dropped packet or a redeploy and heals on the next tick;
a badge that appears and vanishes is worse than no badge.

There is deliberately **no "auto-refreshes every 30s" label**. Knowing the interval is not
actionable, and it would be the third thing on a tile designed to hold one fact. The useful
signal is not that a card refreshes but that it has *stopped*, so nothing shows until then.

Two consequences worth knowing:

- **A deferred tick is not a failure.** A hidden tab, edit mode or focus inside the card defer
  without counting, so a dashboard sitting in a background tab never badges itself stale.
- **The badge never appears on a `small` card.** A hero is one fact and one tap target; the
  `<time>` is still in the DOM there, so a screen reader can find the age, but nothing is shown.

Because the `<time>` is always present, a screen-reader user can ask how fresh a number is at
any moment — which is the one thing they cannot do by watching it change, the way a sighted
user can. Refreshes are not announced: two tiles on 20- and 60-second clocks would interrupt
continuously, which is worse than silence.

**Authorization is re-checked on every refresh**, not just at page load — the offering is
rebuilt per request, so `authorized?` runs again each time. A key that no longer resolves comes
back as a `remove` rather than a replace, so a role revoked while the page was open takes the
tile off the dashboard within one interval instead of leaving it frozen on what it held before.
An invented key gets the same `remove`, so the response cannot be used to ask which keys exist.

**If you know when your data changes, don't poll.** `Bali::Widget::Component.dom_id(key)` is
public and stable, so a host can `broadcast_replace_to` that id from its own model callback
and skip this entirely. Polling is the default because a widget counting `Task.overdue` has no
single model event to hang a broadcast on — but one that mirrors a record does.

#### Catching the widget you forgot to list

The one cost of authoring the list is that a widget class you never added is on no dashboard,
renders nowhere, and nothing says so. Bali ships the check rather than replacing the list:

```ruby
require "bali/testing/widget_catalog"

class WidgetCatalogTest < ActiveSupport::TestCase
  include Bali::Testing::WidgetCatalog

  def test_every_widget_is_on_a_dashboard
    assert_every_widget_catalogued DashboardController, Sales::DashboardController
  end
end
```

It reads the classes out of `app/widgets` on disk rather than from `Base.descendants`, which
would sweep up every anonymous widget your own test suite has ever defined. Test-only, and
`require`d explicitly — it globs and constantizes, which has no business happening at boot.

#### Seams

| | |
|---|---|
| `widget_owner` | **Required.** Whose rows these are. Forgetting it raises `NotImplementedError` naming your controller. |
| `widget_actor` | Who `authorized?` is asked about. Defaults to `widget_owner` — override when they differ, e.g. `pundit_user`. |
| `widget_context` | The scoping string, for a tenant. Defaults to `""`. |
| `dashboard_key:` | Macro argument. Defaults to `controller_path`. |

#### Views

`show` and `edit` render Bali's own templates, so a host that writes no ERB still gets a working
dashboard. Create `app/views/<your controller>/show.html.erb` (or `edit`) and yours wins — the
concern appends `bali/dashboard_widgets` **behind** your controller's own prefix, the same
mechanism a subclassed controller uses to inherit views.

The picker default is worth keeping. Its copy says that unticking everything **restores** your
defaults rather than emptying the dashboard, which is true, counter-intuitive, and something a
host writing that page from scratch has no way to know until a user complains.

#### Doing it by hand

Bali ships no routes, and nothing forces you through the concern — the write is just a `Store`
call. Every gesture PATCHes the **whole** arrangement, not a diff:

```
widgets[][key]=low_stock_items&widgets[][size]=medium&widgets[][key]=cost_spikes&widgets[][size]=
```

```ruby
def update
  store.arrange(submitted_layout)
  head :no_content
end

private

def store
  @store ||= Bali::DashboardWidget::Store.new(owner: current_user, context: @tenant.id.to_s,
                                              dashboard_key: "today", offering: offering)
end

def offering = @offering ||= Bali::Widget.authorized_for(Widgets::ALL.map { |k| k.new(current_user) })

# JUST THE WIRE FORMAT. `arrange` takes `{ key:, size: }` items and resolves
# them against the offering itself.
def submitted_layout
  return [] if params[:widgets].blank?

  params.expect(widgets: [[:key, :size]])
end
```

**All you supply is the shape of your own params.** `arrange` resolves each key against the
offering it was constructed with, and a key it cannot find there — unauthorized, retired, or
hand-edited into the payload — is **dropped**. Silently: a role revoked between rendering the
page and submitting it should degrade rather than 422, and refusing a made-up key would
confirm which keys are real.

That is the feature's entire security property, and it is safe **by construction** rather than
by convention — `arrange` is never handed a list of permitted keys to check against, it is
handed the widgets themselves and maps over them. There is no call for you to forget.

Two lines of that method are load-bearing:

- The `blank?` guard runs **before** `expect`, because `expect` raises
  `ActionController::ParameterMissing` — a **400** — on both an omitted `widgets` key and an
  empty `widgets: []`, and only one of those is an error. Removing the last card submits
  nothing at all, and that is the reset gesture below.
- `expect` rather than reading `params[:widgets]` directly, for the case the guard misses:
  `?widgets=lol` is a String, and indexing it with `[:key]` raises `TypeError` — a 500 for a
  request that deserves a 400. Nothing here is mass-assigned, so permitting buys no safety;
  the **shape** check is what earns the call.

`arrange` reads its items through `to_h`, so string keys work as well as symbols — a layout
rebuilt from parsed JSON is fine. That also means an **unpermitted** `Parameters` raises
`ActionController::UnfilteredParameters` instead of quietly working, which is the loud version
of forgetting to permit.

It also accepts the `Bali::Widget::Placement`s that `#widgets` returns, so a host that reorders
what it read can write it straight back — `store.arrange(store.widgets.reverse)`.

Two behaviours are not obvious and matter:

- **There is no way to store "an empty dashboard".** No visible rows means "never chose", so
  `#widgets` falls back to the whole offering. That is what gives a new user a populated
  dashboard and what makes "restore defaults" work — but it also means a picker in which the
  user unticks *everything* shows them MORE widgets, not none. Say so in your picker's copy;
  the gesture reads the other way round. Bali's own picker
  (`app/views/bali/dashboard_widgets/edit.html.erb`) says so, which is one reason to keep it.

- **An empty sequence means reset.** Removing the last widget submits nothing;
  `Store#arrange([])` deletes every row, and no rows means "never chose" — the next read
  restores every authorized widget, in catalog order.
- **The grid reloads after an empty sequence.** A `204` returns no markup, which would
  leave an empty grid on screen over a full dashboard already sitting in the database,
  wrong until the next navigation — so the grid's own JavaScript does a full reload
  specifically for this one case.

### `Bali::DashboardWidget::Store` methods

| Method | Returns |
|---|---|
| `#widgets` | the offering, subset, reordered and resized by what is stored. No **visible** stored row means "never chose" — the whole offering, in catalog order |
| `#stored_keys` | every stored key, including rows for widgets the owner cannot currently see |
| `#visible_keys` | stored keys ∩ offering keys, in stored order |
| `#customized?` | `visible_keys.any?` — whether there is anything visible to reset |
| `#choose(widgets)` | membership only: survivors keep their stored order, newly chosen widgets append. Re-supplies each survivor's stored size internally, because `arrange` (below) is a full reconcile — without that, every `choose` would silently reset every already-sized card back to its default |
| `#arrange(layout)` | reconciles to exactly `layout` — an ordered list of `{ key:, size: }` items (what `params.expect` gives you) or `Placement`s (what `#widgets` gives you), where position is the array index. Resolves every key against the offering and drops what it cannot find. `delete_all` then `insert_all`, **not** an upsert, and an omitted `size` means "no opinion" — resolved to the widget's `default_size` and **stored as that name**, so the arrangement is frozen at the size its owner was shown rather than tracking a default that may later change. A repeated key is deduped, keeping the first occurrence, before the insert — `choose`'s own union already guarantees uniqueness, but `arrange` is the lower-level primitive a host's controller can reach directly from params, and `insert_all`'s `ON CONFLICT DO NOTHING` would otherwise silently drop everything after the first without raising |
| `#adopt` | writes the offering as rows, **only** if nothing visible is stored yet — turns a defaults-by-absence dashboard into one the owner can rearrange. A no-op otherwise — idempotent rather than locked, so two concurrent adopts compute the same defaults and write the same rows (see "There is no locking", below) |
| `#reset` | drops every row — what "restore defaults" and an emptied grid both mean |

`arrange` rebuilds every row, but `created_at` is not rebuilt with them: it reads the
existing timestamps before deleting and carries each surviving widget's forward, so "when did
you first add this widget?" stays answerable across any number of drags. A widget that was
absent is dated now; one removed and later re-added is dated from its return, because absence
of a row means "off". `updated_at` is always the moment of the write.

Rows never grant visibility, and a row for a widget the owner can no longer see survives
rather than being deleted — so a temporarily revoked role, or a feature flag flipped off
and back on, does not silently erase someone's arrangement.

### Bring your own store

`Bali::DashboardWidget::Store` is the **default** implementation of the contract above, not
a requirement of it — the same seam `Bali::SavedView::Store` offers for saved views. A host
that already persists dashboards elsewhere (an existing table, its own model) can write a
plain object and pass it anywhere this guide passes a `Store` — the grid, the controller and
the picker all just call methods on whatever they were handed. That host never installs
`bali_dashboard_widgets`; nothing in Bali requires the table to exist.

**Hold it to the contract**, rather than to a list in a comment that nothing checks:

```ruby
require "bali/testing/store_contract"

class MyDashboardStoreTest < ActiveSupport::TestCase
  include Bali::Testing::StoreContract

  def test_it_can_stand_in_for_balis_own
    assert_bali_store_contract MyDashboardStore.new(owner: user, offering: [OverdueTasks])
  end
end
```

It checks shape, not semantics — the eight messages exist and the reads answer in the right
shapes. It also **calls** `arrange([])` and `choose([])` rather than inspecting their arity, so
give it a scratch store: an empty layout is the documented reset and will clear the one you
hand it. Your own tests cover what they mean. Bali's own `Store` is held to it too.

A replacement also has to hold the boundary itself: `Store` refuses an offering where two
widget classes derive the same key, and yours should.

### There is no locking, and that turned out fine

`choose`, `arrange`, `reset` and `adopt` do not lock before writing — earlier versions
did (`SELECT ... FOR UPDATE` inside the transaction), but it bought nothing a plain
`delete_all` doesn't already buy: it cannot lock rows that don't exist yet, so a
first-ever write is unserialized with or without it; it does not prevent a lost update
even when rows already exist, because each request computes its target state from its
own snapshot and the later commit wins wholesale regardless; and on SQLite — what the
dummy app runs — `.lock` emits no `FOR UPDATE` at all, so the guarantee was real only on
PostgreSQL to begin with. It was two extra `SELECT`s per write for a promise the code's
own comments already conceded it couldn't keep, so it was removed rather than kept as
reassurance.

`adopt` later reintroduced a lock twice, and both were wrong in ways this section already
predicted: locking its own rows, which are empty in exactly the case `adopt` exists for; and
then locking the **owner** row, which is the host's table — an engine holding `FOR UPDATE` on
host data, in a lock order the host cannot see, while still serializing only `adopt` against
`adopt`. `adopt` is idempotent instead: two concurrent calls compute the same defaults from
the same offering, so the race has one outcome.

What actually happens on a race: two concurrent writes for the same owner both delete
what's there and insert their own layout; the later commit wins wholesale, no exception,
no conflict, just silence. In practice this bounds the exposure to one owner racing
themselves — two tabs, a retried request — and the grid's own JavaScript already
serializes its writes client-side (a 250ms debounce plus a promise queue). A host that
needs a stronger guarantee should reach for an advisory lock keyed on the scope
(`pg_advisory_xact_lock`), which serializes writers even with zero rows present. Bali
does not ship one: it is PostgreSQL-only, and the engine runs on whatever database the
host has.
