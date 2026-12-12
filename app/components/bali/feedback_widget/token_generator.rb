# frozen_string_literal: true

module Bali
  module FeedbackWidget
    # Generates HS256 JWT tokens for Opina embed authentication.
    # Compatible with Opina's embed/base_controller token verification.
    class TokenGenerator
      # @param acting_user_id [String, nil] who is really acting when the host impersonates
      #   `user_id`, the same kind of id as `user_id`; signed as RFC 8693's `act: { sub: }`. Not
      #   signed when blank or when it names `user_id` itself, so a host may pass bali-auth's
      #   `acting_user`, which is `current_user` while nobody is impersonated.
      def self.call(secret:, project_slug:, user_id:, email:, expires_in: 3600, user_name: nil, acting_user_id: nil)
        new(secret:, project_slug:, user_id:, email:, expires_in:, user_name:, acting_user_id:).call
      end

      def initialize(secret:, project_slug:, user_id:, email:, expires_in:, user_name: nil, acting_user_id: nil)
        @secret = secret
        @project_slug = project_slug
        @user_id = user_id
        @email = email
        @expires_in = expires_in
        @user_name = user_name
        @acting_user_id = acting_user_id
      end

      def call
        segments = [ encode_segment(header), encode_segment(payload) ]
        signing_input = segments.join(".")
        signature = OpenSSL::HMAC.digest("SHA256", @secret, signing_input)

        "#{signing_input}.#{base64url(signature)}"
      end

      private

      def header
        { alg: "HS256", typ: "JWT" }
      end

      def payload
        {
          sub: @user_id,
          email: @email,
          project_slug: @project_slug,
          exp: (Time.current + @expires_in).to_i
        }.merge({ name: @user_name, act: actor }.compact)
      end

      def actor
        { sub: @acting_user_id } if @acting_user_id.present? && @acting_user_id.to_s != @user_id.to_s
      end

      def encode_segment(data)
        base64url(data.to_json)
      end

      def base64url(str)
        Base64.urlsafe_encode64(str, padding: false)
      end
    end
  end
end
