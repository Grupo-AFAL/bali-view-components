# frozen_string_literal: true

require "test_helper"

class BaliFeedbackWidgetTokenGeneratorTest < ActiveSupport::TestCase
  def test_generates_valid_jwt_structure
    token = generate_token
    parts = token.split(".")

    assert_equal 3, parts.size, "JWT should have 3 segments (header.payload.signature)"
  end

  def test_header_contains_hs256_algorithm
    token = generate_token
    header = decode_segment(token, 0)

    assert_equal "HS256", header["alg"]
    assert_equal "JWT", header["typ"]
  end

  def test_payload_contains_user_fields
    token = generate_token(user_id: 42, email: "test@example.com", project_slug: "my-project")
    payload = decode_segment(token, 1)

    assert_equal 42, payload["sub"]
    assert_equal "test@example.com", payload["email"]
    assert_equal "my-project", payload["project_slug"]
  end

  def test_payload_contains_expiration
    token = generate_token(expires_in: 3600)
    payload = decode_segment(token, 1)

    assert payload["exp"].is_a?(Integer)
    assert payload["exp"] > Time.current.to_i
    assert payload["exp"] <= (Time.current + 3600).to_i + 1
  end

  def test_different_secrets_produce_different_signatures
    token1 = generate_token(secret: "secret-one")
    token2 = generate_token(secret: "secret-two")

    sig1 = token1.split(".").last
    sig2 = token2.split(".").last

    assert_not_equal sig1, sig2
  end

  def test_signature_is_deterministic_for_same_inputs
    frozen_time = Time.current
    travel_to(frozen_time) do
      token1 = generate_token
      token2 = generate_token

      assert_equal token1, token2
    end
  end

  def test_payload_contains_name_when_user_name_given
    token = generate_token(user_name: "Ana López")
    payload = decode_segment(token, 1)

    assert_equal "Ana López", payload["name"]
  end

  def test_payload_omits_name_when_user_name_not_given
    token = generate_token
    payload = decode_segment(token, 1)

    assert_not payload.key?("name")
  end

  # Minted with these inputs at this instant by the generator before `acting_user_id:` existed.
  # Every host that does not impersonate keeps handing the embed this exact string (#1617).
  def test_without_an_acting_user_the_token_is_the_one_minted_before_the_option
    minted_before = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." \
                    "eyJzdWIiOiJpZHAtNDIiLCJlbWFpbCI6ImFuYUBleGFtcGxlLmNvbSIsInByb2plY3Rfc2x1ZyI6Im15LXByb2plY3QiLC" \
                    "JleHAiOjE4MDAwMDM2MDAsIm5hbWUiOiJBbmEgTMOzcGV6In0." \
                    "m82r7voTuTNLFAW-BMlz5BF7CbrC5cLsGOoN6yWXoVg"

    travel_to(Time.zone.at(1_800_000_000)) do
      assert_equal minted_before, generate_token(project_slug: "my-project", user_id: "idp-42",
                                                 email: "ana@example.com", user_name: "Ana López")
    end
  end

  def test_an_acting_user_is_signed_as_the_act_claim_and_leaves_sub_alone
    payload = decode_segment(generate_token(user_id: "idp-42", acting_user_id: "idp-7"), 1)

    assert_equal "idp-42", payload["sub"]
    assert_equal({ "sub" => "idp-7" }, payload["act"])
  end

  # bali-auth's `acting_user` is `current_user` while nobody is impersonated: signing it would
  # mark every token as acted, and an embed that refuses writes on `act` would refuse them all.
  def test_an_acting_user_who_is_the_user_signs_no_act_claim
    payload = decode_segment(generate_token(user_id: "idp-42", acting_user_id: "idp-42"), 1)
    assert_not payload.key?("act")

    payload = decode_segment(generate_token(user_id: 42, acting_user_id: "42"), 1)
    assert_not payload.key?("act")
  end

  def test_a_blank_acting_user_signs_no_act_claim
    payload = decode_segment(generate_token(acting_user_id: ""), 1)

    assert_not payload.key?("act")
  end

  private

  def generate_token(secret: "test-secret", project_slug: "test", user_id: 1, email: "a@b.com", expires_in: 3600,
                     user_name: nil, acting_user_id: nil)
    Bali::FeedbackWidget::TokenGenerator.call(
      secret: secret,
      project_slug: project_slug,
      user_id: user_id,
      email: email,
      expires_in: expires_in,
      user_name: user_name,
      acting_user_id: acting_user_id
    )
  end

  def decode_segment(token, index)
    JSON.parse(Base64.urlsafe_decode64(token.split(".")[index]))
  end
end
