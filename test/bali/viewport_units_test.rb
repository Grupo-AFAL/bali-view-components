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

  def test_no_component_sizes_against_the_viewport_with_its_bars_hidden
    offenders = Dir[Bali::Engine.root.join("app/components/**/*.{css,erb,rb}")].select do |path|
      File.read(path).gsub(COMMENTS.fetch(File.extname(path)), "").match?(/(?<![\w.])100vh\b/)
    end

    assert_empty(offenders.map { |path| Pathname(path).relative_path_from(Bali::Engine.root).to_s })
  end
end
