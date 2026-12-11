# frozen_string_literal: true

module ComponentTestHelpers
  def movie_form_builder(resource = Movie.new)
    view_context = ActionController::Base.new.view_context
    Bali::FormBuilder.new("movie", resource, view_context, {})
  end

  # Renders the block as if the host app had set `builder` as its default
  # (`config.action_view.default_form_builder`, which is what
  # `docs/guides/installation.md` recommends and what almost every app in the group
  # has switched on). It is the only way a test can exercise the path where an
  # internal `form_with` of the gem changed shape without anyone touching Bali (#1137).
  #
  # The previous value is ALWAYS restored: `ActionView::Base.default_form_builder` is a
  # global `cattr_accessor`, and leaving it set would change the markup of every other
  # test running afterwards in the same process.
  def with_default_form_builder(builder)
    previous = ActionView::Base.default_form_builder
    ActionView::Base.default_form_builder = builder
    yield
  ensure
    ActionView::Base.default_form_builder = previous
  end

  # `Bali.deprecator` writes to stderr in the test environment, so a deprecated
  # component under test prints a warning on every render. These two give a test a
  # way to assert on the warning and a way to keep it out of the run's output.
  def capture_deprecation
    captured = []

    with_deprecator_behavior(->(message, *) { captured << message }) { yield }

    captured.first
  end

  # The keys a Stimulus controller reads off `this.t` — `this.t.a.b`, and `const { b } = this.t.a`
  # — the ones its `translations` value has to carry now that the controllers keep no
  # fallbacks of their own: a key missing from the JSON paints "undefined".
  def translation_paths_read_by(controller_path)
    source = Bali::Engine.root.join(controller_path).read
    reads = source.scan(/this\.t\.(\w+)(?:\.(\w+))?/).map(&:compact)
    reads += source.scan(/const \{ ([^}]+) \} = this\.t\.(\w+)/).flat_map do |names, key|
      names.split(",").map { |name| [ key, name.split(":").first.strip ] }
    end
    reads.uniq
  end

  # Swaps each text under `bali_view.filters.<scope>` for its own key ("boolean.yes"), so a
  # test can tell which key a reader followed, and stores back exactly what was there:
  # `I18n.backend.reload!` would also discard whatever other tests stored (numeric_fields_test.rb).
  def with_filter_texts_marked(*scopes)
    store = ->(texts) { I18n.backend.store_translations(:en, bali_view: { filters: texts }) }
    previous = scopes.index_with { |scope| I18n.t("bali_view.filters.#{scope}", locale: :en) }
    store.call(previous.to_h { |scope, texts| [ scope, texts.to_h { |key, _| [ key, "#{scope}.#{key}" ] } ] })
    yield
  ensure
    store.call(previous) if previous
  end

  # Runs the block in a locale the dummy does not declare (it knows `en` and `es`), as a host that
  # adds its own meets Bali: `locale` is available, holds only `translations`, and looks things up
  # through `chain` — by default itself alone, with no hop to English. What the block changed is put
  # back as found: `I18n.backend.reload!` would also discard what other tests stored.
  def with_a_host_locale(locale = :fr, chain: [ locale ], translations: {}, &)
    available = I18n.available_locales
    fallbacks = I18n.fallbacks
    stored = I18n.backend.translations.fetch(locale, nil)&.deep_dup
    I18n.available_locales = available + [ locale ]
    I18n.fallbacks = I18n::Locale::Fallbacks.new(*chain)
    I18n.backend.store_translations(locale, translations)
    I18n.with_locale(locale, &)
  ensure
    if stored
      I18n.backend.translations[locale] = stored
    else
      I18n.backend.translations.delete(locale)
    end
    I18n.fallbacks = fallbacks
    I18n.available_locales = available
  end

  def silence_deprecations(&block)
    Bali.deprecator.silence(&block)
  end

  def with_deprecator_behavior(behavior)
    previous = Bali.deprecator.behavior
    Bali.deprecator.behavior = behavior
    yield
  ensure
    Bali.deprecator.behavior = previous
  end

  # The keys the JS file at `path` reads off `receiver` (`this.texts.loading`), which the
  # translations its component renders have to carry: a key missing there paints "undefined".
  def translation_keys_read_by(path, receiver)
    Bali::Engine.root.join(path).read.scan(/(?<![\w$.])#{Regexp.escape(receiver)}\.(\w+)/).flatten.uniq
  end
end
