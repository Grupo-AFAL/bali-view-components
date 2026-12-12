# frozen_string_literal: true

module Bali
  module Table
    class Preview < ApplicationViewComponentPreview
      HEADERS = [
        { name: 'Name' },
        { name: 'Amount' }
      ].freeze

      RECORDS = [
        { id: 1, name: 'Name 1', amount: 1 },
        { id: 2, name: 'Name 2', amount: 2 },
        { id: 3, name: 'Name 3', amount: 3 }
      ].freeze

      WIDE_HEADERS = [ 'Request', 'District', 'Restaurant', 'Requested by', 'Material', 'Quantity',
                       'Status' ].map { |name| { name: name } }.freeze

      BULK_ACTION_HEADERS = [
        { name: 'Product' },
        { name: 'SKU' },
        { name: 'Price' },
        { name: 'Stock' },
        { name: 'Status' }
      ].freeze

      GROUPING_HEADERS = [
        { name: 'Leader' },
        { name: 'Role' },
        { name: 'Members' }
      ].freeze

      # Pre-sorted by area — grouping assumes caller-controlled row order.
      GROUPING_RECORDS = [
        { id: 1, area: 'Norte', leader: 'Ana Torres', role: 'Coordinator', members: 12 },
        { id: 2, area: 'Norte', leader: 'Bruno Díaz', role: 'Volunteer', members: 4 },
        { id: 3, area: 'Norte', leader: 'Carla Ruiz', role: 'Volunteer', members: 6 },
        { id: 4, area: 'Norte', leader: 'Diego Sosa', role: 'Volunteer', members: 3 },
        { id: 5, area: 'Centro', leader: 'Elena Vidal', role: 'Coordinator', members: 15 },
        { id: 6, area: 'Centro', leader: 'Fabián Mora', role: 'Volunteer', members: 5 },
        { id: 7, area: 'Centro', leader: 'Gabriela León', role: 'Volunteer', members: 8 },
        { id: 8, area: 'Centro', leader: 'Hugo Peña', role: 'Volunteer', members: 2 },
        { id: 9, area: 'Sur', leader: 'Irene Campos', role: 'Coordinator', members: 10 },
        { id: 10, area: 'Sur', leader: 'Julián Rojas', role: 'Volunteer', members: 7 },
        { id: 11, area: 'Sur', leader: 'Karina Vega', role: 'Volunteer', members: 9 },
        { id: 12, area: 'Sur', leader: 'Lucas Ibarra', role: 'Volunteer', members: 1 }
      ].freeze

      # Grouped by an enum: the value that arrives is the database one, and it is what
      # `with_row(group:)` and the keys of `group_counts` have to keep carrying.
      GROUPING_ENUM_HEADERS = [
        { name: 'Asset' },
        { name: 'Owner' },
        { name: 'Rows' }
      ].freeze

      GROUPING_ENUM_RECORDS = [
        { id: 1, kind: 'table', asset: 'fact_sales', owner: 'Ana Torres', rows: '1.2M' },
        { id: 2, kind: 'table', asset: 'dim_customer', owner: 'Bruno Díaz', rows: '84K' },
        { id: 3, kind: 'view', asset: 'v_active_customers', owner: 'Carla Ruiz', rows: '61K' },
        { id: 4, kind: 'view', asset: 'v_monthly_revenue', owner: 'Diego Sosa', rows: '36' },
        { id: 5, kind: 'restricted', asset: 'employee_payroll', owner: 'Elena Vidal', rows: '412' },
        { id: 6, kind: nil, asset: 'tmp_import_2024', owner: 'Fabián Mora', rows: '9K' }
      ].freeze

      # GROUP BY totals: RAW keys, which is why the label is translated at paint time and not
      # by feeding the translation into `with_row(group:)`. `nil` is the NULL band.
      GROUPING_ENUM_COUNTS = { 'table' => 96, 'view' => 41, 'restricted' => 7, nil => 3 }.freeze

      BULK_ACTION_RECORDS = [
        { id: 1, product: 'MacBook Pro 14"', sku: 'MBP-14-M3', price: '$1,999', stock: 45, status: 'active' },
        { id: 2, product: 'iPhone 15 Pro', sku: 'IP15-PRO-256', price: '$999', stock: 120, status: 'active' },
        { id: 3, product: 'iPad Air', sku: 'IPAD-AIR-M2', price: '$599', stock: 0, status: 'out_of_stock' },
        { id: 4, product: 'AirPods Pro', sku: 'APP-2ND-GEN', price: '$249', stock: 200, status: 'active' },
        { id: 5, product: 'Apple Watch Ultra', sku: 'AW-ULTRA-49', price: '$799', stock: 15, status: 'low_stock' },
        { id: 6, product: 'Mac Mini M2', sku: 'MM-M2-512', price: '$799', stock: 30, status: 'active' },
        { id: 7, product: 'Studio Display', sku: 'SD-27-5K', price: '$1,599', stock: 8, status: 'low_stock' }
      ].freeze

      SELECT_GROUP_HEADERS = [
        { name: 'Branch' },
        { name: 'Manager' },
        { name: 'Headcount' }
      ].freeze

      # Two shapes of the same case on one screen: the first table is one whole selection
      # group, the second also groups inside itself — its rows fit in both.
      SELECT_GROUP_REGIONS = [
        {
          id: 1, name: 'Región Norte', grouped: false,
          branches: [
            { id: 101, branch: 'Tijuana Centro', manager: 'Ana Torres', headcount: 24 },
            { id: 102, branch: 'Mexicali', manager: 'Bruno Díaz', headcount: 18 },
            { id: 103, branch: 'Ensenada', manager: 'Carla Ruiz', headcount: 11 }
          ]
        },
        {
          id: 2, name: 'Región Sur', grouped: true,
          branches: [
            { id: 201, branch: 'Mérida Norte', manager: 'Diego Sosa', headcount: 31, zone: 'Yucatán' },
            { id: 202, branch: 'Progreso', manager: 'Elena Vidal', headcount: 9, zone: 'Yucatán' },
            { id: 203, branch: 'Cancún', manager: 'Fabián Mora', headcount: 27, zone: 'Quintana Roo' },
            { id: 204, branch: 'Playa del Carmen', manager: 'Gabriela León', headcount: 14, zone: 'Quintana Roo' }
          ]
        }
      ].freeze

      CATALOG_HEADERS = [
        { name: 'Code' },
        { name: 'Description' },
        { name: 'State' }
      ].freeze

      COLLAPSIBLE_HEADERS = [
        { name: 'Title' },
        { name: 'Area' },
        { name: 'Leader' },
        { name: 'Quadrant' }
      ].freeze

      # From the TDFlow portfolio: every band is a funnel stage and carries a colour dot, a
      # label, a count and a summary — what the band's default text cannot paint. The classes
      # go LITERAL in the hash: Tailwind v4 purges interpolated ones.
      COLLAPSIBLE_STATUSES = {
        'prioritization' => { label: 'Priorización', dot: 'bg-primary',
                              summary: 'Revisión y sello del equipo de TD' },
        'business_case' => { label: 'Caso de negocio', dot: 'bg-secondary',
                             summary: 'Modelo financiero en construcción' },
        'pending_approval' => { label: 'Pendiente de aprobación', dot: 'bg-warning',
                                summary: 'Cifras congeladas en el gate' },
        'in_project' => { label: 'Proyecto asignado', dot: 'bg-success',
                          summary: 'Ejecución en curso' },
        'measuring' => { label: 'Medición de valor', dot: 'bg-info',
                         summary: 'Midiendo el beneficio prometido' }
      }.freeze

      # Pre-sorted by status, as grouping requires.
      COLLAPSIBLE_RECORDS = [
        { id: 62, status: 'prioritization', title: 'Firma electrónica de contratos con proveedores',
          area: 'Legal', leader: 'Mariana Escobedo', quadrant: '1 · Quick win' },
        { id: 58, status: 'prioritization', title: 'Chatbot de soporte interno de TI',
          area: 'Tecnología', leader: 'Óscar Lomelí', quadrant: '3 · Relleno' },
        { id: 51, status: 'business_case', title: 'Migrar los reportes de cierre a BI',
          area: 'Finanzas', leader: 'Ana Sofía Treviño', quadrant: '2 · Estratégica' },
        { id: 47, status: 'business_case', title: 'Monitoreo IoT de temperatura en cadena de frío',
          area: 'Operación', leader: 'Raúl Cardona', quadrant: '4 · Evitar' },
        { id: 38, status: 'pending_approval', title: 'Portal de autoservicio para constancias laborales',
          area: 'Recursos Humanos', leader: 'Nancy Morales', quadrant: '1 · Quick win' },
        { id: 33, status: 'in_project', title: 'Tablero de nivel de servicio para atención a clientes',
          area: 'Comercial', leader: 'Diana Guerrero', quadrant: '2 · Estratégica' },
        { id: 28, status: 'measuring', title: 'Rediseño del proceso de alta de colaboradores',
          area: 'Recursos Humanos', leader: 'Nancy Morales', quadrant: '2 · Estratégica' },
        { id: 21, status: 'measuring', title: 'Centralizar el catálogo de proveedores',
          area: 'Compras', leader: 'Mariana Escobedo', quadrant: '1 · Quick win' }
      ].freeze

      # GROUP BY totals, with raw keys: the page shows two of the nine in prioritization, so
      # that band reads "(9) — showing 2".
      COLLAPSIBLE_COUNTS = {
        'prioritization' => 9, 'business_case' => 2, 'pending_approval' => 1,
        'in_project' => 1, 'measuring' => 2
      }.freeze

      # Only proposed records are approved in bulk; approved and retired ones sit on the same
      # page because there is a single listing, and they take no part in the selection.
      CATALOG_RECORDS = [
        { id: 1, code: 'MAT-0091', description: 'Acero inoxidable 304', state: 'proposed' },
        { id: 2, code: 'MAT-0104', description: 'Aluminio 6061', state: 'proposed' },
        { id: 3, code: 'MAT-0042', description: 'Cobre electrolítico', state: 'approved' },
        { id: 4, code: 'MAT-0117', description: 'Polietileno de alta densidad', state: 'proposed' },
        { id: 5, code: 'MAT-0008', description: 'Latón naval', state: 'retired' }
      ].freeze

      def default
        render_with_template(
          template: 'bali/table/previews/default',
          locals: {
            headers: HEADERS,
            records: RECORDS
          }
        )
      end

      # @label Wrapping headers
      # A header does not wrap by default: daisyUI sets `white-space: nowrap` on a `.table`'s
      # thead and the header cells inherit it. `class: "whitespace-normal"` on a header beats
      # an inherited value without `!`, so in a narrow panel its text breaks over two lines
      # instead of pushing its column out of the panel.
      # @param wrap toggle
      def wrapping_headers(wrap: true)
        render_with_template(template: 'bali/table/previews/wrapping_headers', locals: { wrap: wrap })
      end

      def empty_table
        render_with_template(
          template: 'bali/table/previews/default',
          locals: {
            headers: HEADERS,
            records: []
          }
        )
      end

      # @label Empty, wider than the screen
      # Seven columns do not fit on a phone, so the table scrolls sideways inside its box. Its
      # empty state is as wide as the part of the box you can see and stays there while the
      # table scrolls, instead of centring on the whole table — off the screen at 390px
      # (#1696). Open it at a phone width.
      # @param custom toggle
      # @param sticky_headers toggle
      def empty_wider_than_the_screen(custom: false, sticky_headers: false)
        render_with_template(
          template: 'bali/table/previews/empty_wider_than_the_screen',
          locals: { headers: WIDE_HEADERS, custom: custom, sticky_headers: sticky_headers }
        )
      end

      def with_custom_no_records_notification
        render_with_template(
          template: 'bali/table/previews/with_custom_no_records_notification',
          locals: {
            headers: HEADERS,
            records: []
          }
        )
      end

      # @label Container id
      # `id:` identifies the COMPONENT, not the `<table>`: it is emitted ONCE, on the
      # `<div class="table-component">` that wraps it. That is the `**options` convention —the
      # attribute goes on the component's root— and it is where `getElementById`, an anchor and
      # a `turbo_stream.replace` already found it, because the `<div>` comes first in document
      # order. The row ids of the collapsible groups and the id of the empty-state `<tr>` hang
      # off that id too.
      #
      # It is the only `**options` key that does not go down to the `<table>`: `class:`, `data:`
      # and the rest still do. The container's own attributes go in `table_container:`, with one
      # caveat: classes and data go there, not the identity. An `id:` inside that sub-hash wins
      # the `<div>`'s attribute —it is painted later— but does not feed `container_id`, so the
      # row ids and the empty `<tr>`'s id still come out of the top-level `id:` (or out of a
      # random prefix if there is none), and passing both leaves the top-level id with no
      # element.
      def with_container_id
        render_with_template(
          template: 'bali/table/previews/with_container_id',
          locals: {
            headers: HEADERS,
            records: RECORDS
          }
        )
      end

      # @label With Grouping
      # Pass `group:` to `with_row` to render a group-header row whenever the
      # value changes between consecutive rows. The header shows the group value
      # and the count of rows in that run (e.g. "Norte (4)").
      #
      # The collection must arrive **pre-sorted by the group field** — the
      # component never re-orders rows. The same value reappearing later starts a
      # new group. Grouping is therefore incompatible with user-driven column
      # sorting, and a group may continue across Pagy page boundaries.
      def with_grouping
        render_with_template(
          template: 'bali/table/previews/with_grouping',
          locals: {
            headers: GROUPING_HEADERS,
            records: GROUPING_RECORDS
          }
        )
      end

      # @label Translated group bands
      # The band labels itself with the column's raw value, which for an enum is the database
      # one (`table`, `view`). `group_i18n_scope:` resolves it as `"scope.value"` and
      # `group_label:` is the escape hatch for whatever does not come out of a key per value.
      #
      # Both resolve the label AT PAINT TIME, so `with_row(group:)` still carries the raw
      # value and `group_counts:` keeps its keys: the counts below are the global ones
      # (96, 41, 7, 3), not the page's. Only `group_label:` is asked about the NULL band, so
      # only the second table can name it; a blank answer would leave it on "Ungrouped".
      def with_translated_groups
        render_with_template(
          template: 'bali/table/previews/with_translated_groups',
          locals: {
            headers: GROUPING_ENUM_HEADERS,
            records: GROUPING_ENUM_RECORDS,
            counts: GROUPING_ENUM_COUNTS
          }
        )
      end

      # @label Collapsible groups
      # `collapsible_groups: true` turns every group band into a disclosure button that folds
      # and unfolds the rows of its run (Stimulus `table-groups`). The state lives in the DOM
      # — `aria-expanded` on the button, `hidden` on the rows — so without JS nothing is
      # hidden: the server only marks the button, and the controller folds the rows on
      # connect. `collapsed_groups:` names the bands born folded (raw values, a callable, or
      # `true` for all of them).
      #
      # `with_group_header { |group| }` replaces the band's text with the block's output:
      # `group` carries `value`, `rows`, the translated `label` and the global `count`, so
      # the host paints a colour dot, a pill and a summary without redoing either lookup.
      # Keep it static — the content sits inside the disclosure button.
      #
      # The second table shows that folding and selection coexist: the group select-all
      # stays in its own cell, outside the button, and still selects the folded rows.
      def collapsible_groups
        render_with_template(
          template: 'bali/table/previews/collapsible_groups',
          locals: {
            headers: COLLAPSIBLE_HEADERS,
            statuses: COLLAPSIBLE_STATUSES,
            records: COLLAPSIBLE_RECORDS,
            counts: COLLAPSIBLE_COUNTS
          }
        )
      end

      # @label Selectable
      # `selectable: true` renders the checkbox column plus a select-all header, wired to
      # the `bulk-actions` Stimulus controller. Every row needs a `record_id:`.
      #
      # The controller must live on an ancestor element — a `DataTable` with
      # `with_bulk_actions` puts it there for you; standalone, wrap the table in a
      # `Bali::BulkActions::Component` (its default `variant: :floating` bar is the
      # replacement for the removed `bulk_actions:` array), as this preview does.
      def selectable
        render_with_template(
          template: 'bali/table/previews/selectable',
          locals: {
            headers: BULK_ACTION_HEADERS,
            records: BULK_ACTION_RECORDS
          }
        )
      end

      # @label Selectable by group
      # `select_group:` narrows a table's select-all to its own rows, so N listings can live
      # under ONE `Bali::BulkActions` — one bar, one counter, one total to confirm against —
      # instead of one instance per listing, which would give N counters and no total.
      #
      # Nesting works because the ids are a space-separated list, like classes: a row in a
      # grouped table carries its table's id AND its group's, so the header select-all covers
      # the whole table while each group header covers only its run. Group ids are derived
      # from the group VALUE, so the same value reappearing further down is the same group.
      #
      # Two instances of `Bali::BulkActions` nested inside each other would NOT work: Stimulus
      # assigns every target to its closest controller ancestor, so the outer bar would never
      # see the rows and its counter would sit at 0 in silence.
      def selectable_by_group
        render_with_template(
          template: 'bali/table/previews/selectable_by_group',
          locals: {
            headers: SELECT_GROUP_HEADERS,
            regions: SELECT_GROUP_REGIONS
          }
        )
      end

      # @label Rows outside the selection
      # `with_row(selectable: false)` keeps a row out of the selection: no checkbox, an empty
      # cell in its place so the columns stay aligned, and the select-all never reaches it.
      # This is the listing that shows every state on one page and only lets you act on some
      # of them — here, only proposed records can be approved in bulk.
      #
      # A row that is *meant* to be selectable and simply lost its `record_id:` still raises:
      # degrading it silently would leave a row nobody can check and nothing would say so.
      def partially_selectable
        render_with_template(
          template: 'bali/table/previews/partially_selectable',
          locals: {
            headers: CATALOG_HEADERS,
            records: CATALOG_RECORDS
          }
        )
      end

      # @label Stacked on a phone
      # `stack_below: :sm`: under 640px each row is a block and each cell carries its column's
      # header above it. The header row keeps only the cells holding a control — the sort
      # links and the select-all —, a group band stays one block, and a row with a cell that
      # spans columns (the footer here) goes unlabelled. Narrow the viewport to see it.
      # @param selectable toggle
      # @param grouped toggle
      # @param empty toggle
      def stacked(selectable: true, grouped: false, empty: false, q: {})
        filter_form = Bali::FilterForm.new(Movie.all, ActionController::Parameters.new(q: q))
        movies = filter_form.result.includes(:studio).limit(6)
        movies = movies.reorder(:genre, :name) if grouped

        render_with_template(
          template: 'bali/table/previews/stacked',
          locals: { filter_form: filter_form, movies: empty ? [] : movies.to_a,
                    selectable: selectable, grouped: grouped }
        )
      end
    end
  end
end
