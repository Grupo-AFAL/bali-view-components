# frozen_string_literal: true

module Bali
  module Concerns
    module Controllers
      # THE INBOX PAGE, THE POPOVER AND EVERY ACTION BEHIND THEM, FROM ONE CONTROLLER (#1512).
      #
      #   class InboxesController < ApplicationController
      #     include Bali::Concerns::Controllers::Inbox
      #   end
      #
      #   # config/routes.rb
      #   resource :inbox, only: :show do
      #     get :popover
      #     get :badge
      #     get "items/:kind/:gid", action: :item, as: :item
      #     get "items/:kind/:gid/open", action: :open_item, as: :open_item
      #     get "notices/:id/open", action: :open_notice, as: :open_notice
      #     post :read_all
      #   end
      #
      # It is the host's controller, so the host's authentication, layout and rescue apply —
      # which is why this is a concern and not an engine controller. Nothing here needs an
      # authorize lambda: every provider filters by the person, and every notice query by
      # recipient.
      #
      # Views: Bali's sit behind the controller's own (`_prefixes`), so
      # `app/views/inboxes/show.html.erb` in the host wins. A host partial
      # `inbox/items/_<kind>` replaces the generic detail for that kind; it gets `item`.
      #
      # `item`, `open_item` and `open_notice` are GETs that mark notices read, because viewing
      # is reading. Every link to them carries `data-turbo-prefetch="false"`: Turbo prefetches
      # a link on hover, and these would mark it read on hover.
      #
      # Seam: `owner_reading?`, false while someone acts as the owner (bali-auth's
      # `impersonating?`). Then nothing is marked read and «Marcar todos como leídos» is not
      # offered: a read notice also skips its digest email, so an admin looking at a driver's
      # inbox would take the «Nuevo» marks, the dot and the emails the driver never saw. A host
      # action of its own that marks read asks it first.
      module Inbox
        extend ActiveSupport::Concern

        PER_PAGE = 20
        POPOVER_LIMIT = 10

        included do
          include InboxBadge

          helper Bali::InboxHelper
          helper_method :inbox_query, :inbox_tab, :owner_reading?

          before_action :require_inbox_owner
        end

        class_methods do
          # Rails already memoises `_prefixes`, so this must not memoise again.
          def _prefixes = super + %w[bali/inbox]
        end

        def show
          inbox_tab == "notices" ? load_notices : load_pending
        end

        def item
          @item = inbox_query.find(params[:kind], params[:gid])
          @gone = @item.nil?
          inbox_query.mark_seen!(@item) if @item && owner_reading?
          return render(:item, layout: false) if request.headers["Turbo-Frame"].present?

          load_pending
          render :show
        end

        def popover
          return render(partial: "popover_notices", locals: popover_notices) if inbox_tab == "notices"

          load_popover
          render :popover, layout: false
        end

        def badge
          render :badge, layout: false
        end

        # `to` replaces the href. Not from a `drawer:` link: ModalController loads the destination of
        # a redirect as the whole page, so a drawer reads with `mark_inbox_seen` itself.
        def open_item
          item = inbox_query.find(params[:kind], params[:gid])
          destination = item && (url_from(params[:to]) || item.href.presence)
          unless destination
            return redirect_to(url_for(action: :item, kind: params[:kind], gid: params[:gid]), status: :see_other)
          end

          inbox_query.mark_seen!(item) if owner_reading?
          redirect_to destination, status: :see_other
        end

        def open_notice
          notice = Bali::Notice.addressed_to(inbox_owner).find(params[:id])
          notice.mark_read! if owner_reading?
          redirect_to url_from(notice.action_url) || url_for(action: :show, tab: "notices"), status: :see_other
        end

        # From the popover it re-renders the popover on its «Avisos» tab; from the page it goes
        # back to the page. A param and not `respond_to`: Turbo asks every form submission for a
        # stream first, the page's too.
        def read_all
          Bali::Notice.mark_all_read!(inbox_owner) if owner_reading?
          return redirect_to(url_for(action: :show, tab: "notices"), status: :see_other) unless params[:from] == "popover"

          load_popover
          @notices = latest_notices
          render :read_all, formats: :turbo_stream
        end

        private

        def inbox_query = @inbox_query ||= Bali::Inbox::Query.new(inbox_owner)

        def inbox_tab = params[:tab] == "notices" ? "notices" : "pending"

        def require_inbox_owner
          head :unauthorized unless inbox_owner
        end

        def unread_notices = Bali::Notice.unread.listed.addressed_to(inbox_owner)

        def load_pending
          @kind = params[:kind].presence&.to_sym if action_name == "show"
          @module_key = params[:module].presence&.to_sym
          all = inbox_query.items(module_key: @module_key, kind: @kind)
          @page = page_param
          @items = all.slice((@page - 1) * PER_PAGE, PER_PAGE) || []
          @total = all.size
          @next_page = @page + 1 if @total > @page * PER_PAGE
          @fresh = inbox_query.fresh_keys(@items)
        end

        def load_notices
          scope = Bali::Notice.listed.addressed_to(inbox_owner)
          @page = page_param
          @notice_total = scope.count
          @notices = scope.recent.includes(:actor).offset((@page - 1) * PER_PAGE).limit(PER_PAGE).to_a
          @unread_count = unread_notices.count
          # Pagy's rule, not `@page - 1`: a page past the end (`?page=9` of 21) points back to the
          # last page, and that link is the only way back from it (#1615).
          last_page = [ @notice_total.fdiv(PER_PAGE).ceil, 1 ].max
          @previous_page = [ @page - 1, last_page ].min if @page > 1
          @next_page = @page + 1 if @page < last_page
        end

        # The popover's numbers are live, so they also become the icon's: the badge frame the
        # popover's stream updates and, while the owner is the one reading, the cache.
        def load_popover
          @items = inbox_query.items.first(POPOVER_LIMIT)
          @fresh = inbox_query.fresh_keys(@items)
          @badge = owner_reading? ? Bali::Inbox::Badge.write_from(inbox_owner) : Bali::Inbox::Badge.compute(inbox_owner)
        end

        def popover_notices = { notices: latest_notices, unread_count: unread_notices.count }

        def latest_notices = Bali::Notice.listed.addressed_to(inbox_owner).recent.limit(POPOVER_LIMIT).to_a

        def page_param = [ params[:page].to_i, 1 ].max
      end
    end
  end
end
