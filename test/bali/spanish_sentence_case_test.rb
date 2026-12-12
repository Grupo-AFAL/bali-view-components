# frozen_string_literal: true

require "test_helper"

class SpanishSentenceCaseTest < ActiveSupport::TestCase
  def test_labels_that_carried_english_title_case_capitalise_only_their_first_word
    labels = {
      "bali_view.filters.apply_filters" => "Aplicar filtros",
      "bali_view.table.no_records" => "Sin registros",
      "bali_view.table.no_results" => "Sin resultados",
      "bali_view.data_table.column_selector.menu_title" => "Mostrar/ocultar columnas",
      "bali_view.document_editor.version_history" => "Historial de versiones"
    }

    assert_equal(labels, labels.keys.index_with { |key| I18n.t(key, locale: :es) })
  end
end
