# frozen_string_literal: true

require "test_helper"

# iPhone Safari measures `vh` as if its bars were hidden, so a height or cap written against
# `100vh` runs under the bottom bar while it shows; `dvh` follows the bars (#1721). Every
# browser Tailwind 4 builds for has `dvh`.
class ViewportUnitsTest < ActiveSupport::TestCase
  COMMENTS = {
    ".css" => %r{/\*.*?\*/}m,
    ".erb" => /<%#.*?%>/m,
    ".rb" => /^\s*#.*$/
  }.freeze

  # `h-screen` and `max-h-screen` are Tailwind's `100vh`. `min-h-screen` is left out: a floor
  # under a page that scrolls does no harm, and AppLayout keeps it off only under the lock (#1721).
  FULL_VIEWPORT = /(?<![\w.])100vh\b|(?<![\w-])(?:max-)?h-screen\b/

  def test_no_component_sizes_against_the_viewport_with_its_bars_hidden
    offenders = Dir[Bali::Engine.root.join("app/components/**/*.{css,erb,rb}")].select do |path|
      File.read(path).gsub(COMMENTS.fetch(File.extname(path)), "").match?(FULL_VIEWPORT)
    end

    assert_empty(offenders.map { |path| Pathname(path).relative_path_from(Bali::Engine.root).to_s })
  end
end
