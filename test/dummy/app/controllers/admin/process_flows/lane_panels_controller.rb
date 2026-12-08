# frozen_string_literal: true

module Admin
  module ProcessFlows
    # `urls[:lane_panel]` of Bali::BpmnEditor: the app draws who the selected
    # lane is in the `bpmn-lane-panel` frame, from the params the editor sends,
    # and answers the form with `bali_bpmn_lane_update`. The editor's DOM id
    # travels in the URL the app wrote (`editor_id`), not in the contract.
    class LanePanelsController < BaseController
      skip_forgery_protection

      def show
        @assignees = ProcessFlowReferences.assignees(params[:locale] || :es)
        render layout: false
      end

      def update
        lane = params.require(:lane)
        assignee = ProcessFlowReferences.assignees(params[:locale] || :es).find { |item| item[:id] == lane[:assignee_id] }
        render turbo_stream: helpers.bali_bpmn_lane_update(target: params.require(:editor_id), client_lane_id: params.require(:lane_id),
                                                           name: lane[:name], kind: lane[:kind], assignee: assignee)
      end
    end
  end
end
