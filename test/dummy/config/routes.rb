# frozen_string_literal: true

Rails.application.routes.draw do
  # Rails' own default healthcheck route (what `rails new` generates on 7.1+). Not
  # added automatically by the framework — a real app has to opt in, and this dummy
  # never had. Kept here rather than a bespoke test route because it is genuinely
  # representative of "a route mounted directly on the host, no engine involved":
  # exactly what `Bali::Topbar::ToolsMenu::Tool#route_helper` is for.
  get "up" => "rails/health#show", as: :rails_health_check

  # Marketing / Landing
  # A POST that answers an empty Turbo Stream. The chat preview's composer sends here so that
  # pressing Send exercises the real path —the reset, the follow-the-send scroll— without
  # leaving the page: a preview that navigates away is not showing you the component, and a
  # preview that reloads quietly takes the teeth out of every test that checks what survives.
  post "/lookbook/noop", to: proc { [ 200, { "Content-Type" => "text/vnd.turbo-stream.html" }, [ "" ] ] }
  # A frame that reads differently on every request, for a refresh to have something to change.
  get "/lookbook/token_frame", to: proc {
    [ 200, { "Content-Type" => "text/html" },
      [ %(<turbo-frame id="token-frame"><span data-test="frame-token">#{SecureRandom.hex(4)}</span></turbo-frame>) ] ]
  }

  root "dashboard#index"
  get "landing", to: "pages#landing"
  get "showcase", to: "pages#showcase"
  get "workspace", to: "pages#workspace"

  # Auth pages (demo/reference)
  get "login", to: "sessions#new"
  get "register", to: "sessions#register"
  get "forgot-password", to: "sessions#forgot_password", as: :forgot_password
  post "login", to: "sessions#create"
  delete "logout", to: "sessions#destroy"

  # Admin section (AppLayout with sidebar)
  namespace :admin do
    root "dashboard#index"

    resources :movies do
      resources :characters, only: %i[new create destroy] do
        collection do
          patch :sort
        end
      end
    end

    namespace :movies do
      resource :bulk_actions, only: :create
    end

    resources :studios

    resources :projects, only: %i[index show] do
      resources :tasks, only: :update, module: :projects
      # Fake Gantt schedule endpoints (#705): the executable reference of the
      # mutation contract the island's scheduleClient.js implements. Phase 3
      # (#719) points `mode: :interactive` at these same URLs.
      resource :schedule, only: %i[show update], module: :projects
      resources :dependencies, only: %i[create destroy], module: :projects
    end

    # Reference host of Bali::BpmnEditor (#1489): the save, finalize and
    # search endpoints of docs/api/bpmn-editor.md.
    resources :process_flows, only: %i[show edit] do
      scope module: :process_flows do
        resource :diagram, only: %i[show update]
        resource :annotations, only: :update
        resource :finalization, only: :create
        resource :import, only: %i[new create]
        resource :host_event, only: :create
        resources :references, only: %i[index new create]
        resources :lane_assignees, only: %i[index new create]
        resource :lane_panel, only: %i[show update]
      end
    end

    resources :analytics, only: :index
    resources :revenue, only: :index
    resource :settings, only: %i[show update]
  end

  # === Existing routes (keep for Cypress tests) ===
  # No `index`: the four reference indexes live under /admin. What is left here are the
  # detail and form pages Cypress and the previews visit directly.
  resources :movies, except: :index do
    resources :characters, only: %i[new create destroy] do
      collection do
        patch :sort
      end
    end
  end

  resource :settings, only: %i[show update]

  # DirectUpload test
  resources :direct_uploads, only: %i[new create]
  get "sidemenu-example", to: "pages#sidemenu_example"
  get "z-stack", to: "pages#z_stack" # Manual check for the overlay z-index scale
  get "toast-stack", to: "pages#toast_stack"
  get "feedback-widget-demo", to: "pages#feedback_widget_demo"
  # SplitView reference page. `?selected=<id>` is the deep link; the Lookbook
  # preview of the component navigates its detail frame here.
  get "split-view", to: "split_views#show", as: :split_view
  # `height: :full` needs a bounded parent to fill, so its reference page is the
  # pairing the guide documents: an AppLayout with `viewport_locked: true`.
  get "split-view/full", to: "split_views#full", as: :split_view_full
  # The detail of Bali::BpmnEditor's «split view» preview, fetched into the
  # SplitView's frame: the flow behind a box of the map.
  get "bpmn_flows/:box", to: "bpmn_flows#show", as: :bpmn_flow
  get "embed/feedback_posts", to: "pages#feedback_embed" # Stand-in for Opina's embed page
  get "embed/feedback_posts/:id", to: "pages#feedback_embed" # ...and for one report in it
  get "api/v1/projects/:project_slug/badge", to: "pages#feedback_badge" # ...and for its badge
  post "api/v1/projects/:project_slug/badge/read", to: "pages#feedback_badge_read"

  # Modal/Drawer content routes (for remote loading)
  get "modals/basic", to: "modals#basic"
  get "modals/form", to: "modals#form"
  get "modals/confirm", to: "modals#confirm"
  get "drawers/user_details", to: "drawers#user_details"
  get "drawers/filters", to: "drawers#filters"
  get "drawers/order_history", to: "drawers#order_history"

  # Existing demo routes
  get "show-content-in-hovercard", to: "hovercard#show"
  get "tab1", to: "tabs#tab1"
  get "tab2", to: "tabs#tab2"
  get "tab3", to: "tabs#tab3"
  patch "sortable_list", to: "sortable_list#update"
  # Where the Kanban previews' cards save their moves (`update_url: "/tasks/N"`).
  resources :tasks, only: :update, controller: :kanban_moves
  resource :widget_layout, only: :update

  # Scaffolding for `cypress/e2e/modal-history.cy.js`. `modal_redirect#go` exists
  # only to redirect, which is the one condition that sends `ModalController#open`
  # down `_replaceBodyAndURL` — the body-swapping branch whose Back behaviour was
  # previously untested.
  get "modal_redirect", to: "modal_redirect#index", as: :modal_redirect
  get "modal_redirect/go", to: "modal_redirect#go", as: :modal_redirect_go
  get "modal_redirect/landing", to: "modal_redirect#landing", as: :modal_redirect_landing
  get "modal_redirect/expired", to: "modal_redirect#expired", as: :modal_redirect_expired
  get "modal_redirect/bare", to: "modal_redirect#bare", as: :modal_redirect_bare

  # Scaffolding for `cypress/e2e/confirm-dialog-refresh.cy.js`.
  resource :confirm_refresh, only: :show, controller: :confirm_refresh do
    post :review
    post :reopen
    post :close
    post :lock
  end

  # The real widget dashboard demo, as opposed to the Lookbook preview's stub
  # above. A SINGULAR resource — there is one dashboard per user, not a collection.
  # Named `dashboard_widgets` so the path helper keeps that name; the concern
  # itself uses `url_for(action:)` and does not care what this is called.
  # #1512 — the inbox page. Its actions come from Bali::Concerns::Controllers::Inbox, and the
  # digest email links here by name (`inbox_url`).
  resource :inbox, only: :show do
    get :popover
    get :badge
    get "items/:kind/:gid", action: :item, as: :item
    get "items/:kind/:gid/open", action: :open_item, as: :open_item
    get "notices/:id/open", action: :open_notice, as: :open_notice
    post :read_all
  end

  resource :dashboard_widgets, only: %i[show create edit update destroy] do
    patch :arrange
    get :refresh
  end

  get "users", to: "users#index"

  # BlockEditor. Comment threads are NOT here anymore: the engine owns the nine
  # endpoints (`mount Bali::Engine` below), and `config/initializers/bali.rb` says
  # which records may carry threads. That substitution is the adoption test — the
  # dummy consumes the engine the same way a host app does.
  post "block_editor/ai", to: "block_editor_ai#create"

  # Documents (full editing experience reference)
  # No `edit`: editing a document happens in the overlay `documents#show` opens, not on a
  # page of its own, so `DocumentsController` implements six of the seven actions and the
  # seventh route answered 404 to anyone who followed it.
  # Versions are NOT routes of this app anymore: `versions_url: :auto` in the DocumentEditor
  # points at the `Bali::ContentVersionsController` of the engine mounted below (#707). Nor
  # are the comments (#706): `comments: { url: :auto, commentable: }` points at the engine's
  # nine endpoints.
  resources :documents, except: :edit

  mount Bali::Engine, at: "/bali"
  mount Lookbook::Engine, at: "/lookbook"
end
