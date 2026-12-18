import time

import fastapi
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from backend import apple_auth
from backend.config import config
from backend.router import routes

KEY_ID = "test-key"
OWNER_SUB = "001234.owner"


class _StubJwksClient:
    """Stands in for Apple's JWKS endpoint with one locally generated key"""

    def __init__(self, public_key: rsa.RSAPublicKey) -> None:
        self._public_key = public_key

    def get_signing_key_from_jwt(self, token: str) -> jwt.PyJWK:
        if jwt.get_unverified_header(token).get("kid") != KEY_ID:
            raise jwt.PyJWKClientError("Unable to find a signing key")
        return jwt.PyJWK.from_dict(
            {**jwt.algorithms.RSAAlgorithm.to_jwk(self._public_key, as_dict=True), "kid": KEY_ID}
        )


@pytest.fixture
def private_key(monkeypatch) -> rsa.RSAPrivateKey:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(apple_auth, "_jwks_client", _StubJwksClient(key.public_key()))
    monkeypatch.setattr(config, "apple_allowed_subs", {OWNER_SUB})
    return key


@pytest.fixture
def client() -> TestClient:
    """Serves the router on its own, so the app's scheduler never starts"""
    app = fastapi.FastAPI()
    app.include_router(routes.router)
    return TestClient(app)


def _identity_token(
    private_key: rsa.RSAPrivateKey,
    sub: str = OWNER_SUB,
    audience: str | None = None,
    expires_in: int = 600,
) -> str:
    now = int(time.time())
    claims = {
        "iss": apple_auth.APPLE_ISSUER,
        "aud": audience or config.apple_bundle_id,
        "sub": sub,
        "iat": now,
        "exp": now + expires_in,
    }
    return jwt.encode(claims, key=private_key, algorithm="RS256", headers={"kid": KEY_ID})


def _sign_in(client: TestClient, identity_token: str):
    return client.post("/auth/apple", json={"identity_token": identity_token})


def _authenticate(client: TestClient, token: str):
    return client.get("/authenticate", headers={"Authorization": f"Bearer {token}"})


def test_the_shared_secret_still_works_for_the_sheet(client, private_key):
    assert _authenticate(client, config.fastapi_secret).status_code == 200


def test_apple_sign_in_returns_a_key_the_api_accepts(client, private_key):
    response = _sign_in(client, _identity_token(private_key))

    assert response.status_code == 200
    session_key = response.json()["session_key"]
    assert session_key != config.fastapi_secret
    assert _authenticate(client, session_key).status_code == 200


@pytest.mark.parametrize(
    "token_kwargs",
    [{"audience": "com.someone.else"}, {"expires_in": -60}],
    ids=["another app's token", "expired token"],
)
def test_apple_sign_in_rejects_invalid_identity_tokens(client, private_key, token_kwargs):
    response = _sign_in(client, _identity_token(private_key, **token_kwargs))

    assert response.status_code == 401


def test_apple_sign_in_rejects_a_token_signed_by_another_key(client, private_key):
    forger = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    assert _sign_in(client, _identity_token(forger)).status_code == 401


def test_other_apple_accounts_are_refused(client, private_key):
    response = _sign_in(client, _identity_token(private_key, sub="999.stranger"))

    assert response.status_code == 401


def test_removing_an_account_from_the_allowlist_ends_its_sessions(
    client, private_key, monkeypatch
):
    session_key = _sign_in(client, _identity_token(private_key)).json()["session_key"]
    monkeypatch.setattr(config, "apple_allowed_subs", set())

    assert _authenticate(client, session_key).status_code == 401
    assert _sign_in(client, _identity_token(private_key)).status_code == 401


@pytest.mark.parametrize(
    "authorization",
    ["", "Bearer ", "Bearer not-a-key", "Basic abc"],
    ids=["missing", "empty", "garbage", "wrong scheme"],
)
def test_other_bearers_are_unauthorized(client, private_key, authorization):
    response = client.get("/authenticate", headers={"Authorization": authorization})

    assert response.status_code == 401


def test_a_session_key_signed_with_the_raw_secret_is_rejected(client, private_key):
    forged = jwt.encode(
        {"typ": apple_auth.SESSION_TYPE, "sub": OWNER_SUB},
        key=config.fastapi_secret,
        algorithm="HS256",
    )

    assert _authenticate(client, forged).status_code == 401
