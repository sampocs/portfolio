"""
Sign in with Apple for the phone app

The app trades an Apple identity token for a session key, which it then sends as its bearer
token in place of the old access code. Session keys are stateless: an HS256 JWT naming the
Apple user, signed with a key derived from FASTAPI_SECRET, so there is no table to migrate.
They never expire, like the stored access code they replace; rotating FASTAPI_SECRET revokes
every session (and the Sheet's token) at once.
"""

import hashlib
from dataclasses import dataclass

import jwt

from backend.config import config, logger

APPLE_ISSUER = "https://appleid.apple.com"
SESSION_TYPE = "portfolio-session"
SESSION_ALGORITHM = "HS256"
# Domain-separates the session signing key from the raw secret that the Sheet sends as-is
SESSION_KEY_CONTEXT = b"portfolio-apple-session:"
JWKS_LIFESPAN_SECONDS = 60 * 60
JWKS_TIMEOUT_SECONDS = 10


class InvalidAppleToken(Exception):
    """The identity token failed verification, or names an Apple account that isn't allowed"""


@dataclass(frozen=True)
class AppleIdentity:
    sub: str
    email: str | None


# PyJWKClient caches Apple's keys and refetches when it meets an unknown key id (a rotation)
_jwks_client = jwt.PyJWKClient(
    config.apple_jwks_url,
    cache_keys=True,
    lifespan=JWKS_LIFESPAN_SECONDS,
    timeout=JWKS_TIMEOUT_SECONDS,
)


def verify_apple_token(identity_token: str) -> AppleIdentity:
    """Checks the identity token's signature, issuer, audience and expiry, and the allowlist"""
    try:
        signing_key = _jwks_client.get_signing_key_from_jwt(identity_token)
        claims = jwt.decode(
            identity_token,
            key=signing_key.key,
            algorithms=["RS256"],
            audience=config.apple_bundle_id,
            issuer=APPLE_ISSUER,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError as error:
        # Every PyJWT failure (bad signature, wrong audience, expired, keys unreachable)
        # means "not a valid sign-in", which the route maps to a 401
        raise InvalidAppleToken(str(error)) from error

    identity = AppleIdentity(sub=claims["sub"], email=claims.get("email"))
    if not is_allowed_sub(identity.sub):
        # Logged so the owner's id can be read off Railway and added to APPLE_ALLOWED_SUBS
        logger.warning(f"Refused Apple sign-in for sub {identity.sub}")
        raise InvalidAppleToken("Apple account is not allowed")

    logger.info(f"Apple sign-in for sub {identity.sub}")
    return identity


def is_allowed_sub(sub: str) -> bool:
    """Any Apple account signed in through our app, unless APPLE_ALLOWED_SUBS narrows it"""
    if not config.apple_allowed_subs:
        return True
    return sub in config.apple_allowed_subs


def create_session_key(sub: str) -> str:
    """A bearer key for the Apple user, accepted wherever the access code is"""
    return jwt.encode(
        {"typ": SESSION_TYPE, "sub": sub},
        key=_session_signing_key(),
        algorithm=SESSION_ALGORITHM,
    )


def is_valid_session_key(raw_key: str) -> bool:
    """Whether the key is one of ours and its Apple user is still allowed"""
    try:
        claims = jwt.decode(
            raw_key,
            key=_session_signing_key(),
            algorithms=[SESSION_ALGORITHM],
            options={"require": ["sub"]},
        )
    except jwt.PyJWTError:
        return False

    if claims.get("typ") != SESSION_TYPE:
        return False
    return is_allowed_sub(claims["sub"])


def _session_signing_key() -> bytes:
    return hashlib.sha256(SESSION_KEY_CONTEXT + config.fastapi_secret.encode()).digest()
