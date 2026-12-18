import datetime
import hmac
from fastapi import APIRouter, Request, HTTPException, Depends
from fastapi.security import HTTPAuthorizationCredentials
from fastapi import Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from backend.database import connection, crud
from backend.config import config, ASSET_DURATIONS, VALID_DURATIONS
from backend.router import transforms
from backend.jobs import jobs
from backend import alerts, apple_auth
from backend.scrapers import robinhood

router = APIRouter()

_last_indexed_trades = datetime.datetime.now() - datetime.timedelta(
    minutes=config.trades_cache_ttl_min
)


class AppleSignInRequest(BaseModel):
    identity_token: str


class SignInResponse(BaseModel):
    session_key: str


def verify_token(request: Request):
    """
    Verify the request's bearer token: either the shared secret (the Google Sheet and the
    desktop app send it) or a session key from Sign in with Apple (the phone app)
    """
    auth_header = request.headers.get("Authorization") or ""
    scheme, _, token = auth_header.partition(" ")
    if scheme != "Bearer" or not token:
        raise HTTPException(status_code=401, detail="Unauthorized")

    if hmac.compare_digest(token.encode(), config.fastapi_secret.encode()):
        return
    if apple_auth.is_valid_session_key(token):
        return
    raise HTTPException(status_code=401, detail="Unauthorized")


@router.get("/status")
def health_check():
    return "ok"


@router.post("/auth/apple", response_model=SignInResponse)
def sign_in_with_apple(body: AppleSignInRequest) -> SignInResponse:
    """Trades an Apple identity token for a session key the app uses as its bearer token"""
    try:
        identity = apple_auth.verify_apple_token(body.identity_token)
    except apple_auth.InvalidAppleToken:
        raise HTTPException(status_code=401, detail="Unauthorized")

    return SignInResponse(session_key=apple_auth.create_session_key(identity.sub))


@router.get("/authenticate")
def authenticate(_: HTTPAuthorizationCredentials = Depends(verify_token)):
    return "ok"


@router.get("/trades")
async def get_trades(
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns all trades"""
    return crud.get_trades(db)


@router.get("/trades/{asset}")
async def get_trades_by_asset(
    asset: str,
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns all trades for the given asset"""
    if asset not in config.assets.keys():
        return HTTPException(
            status_code=400,
            detail=f"Invalid asset, must be one of {','.join(config.assets.keys())}",
        )

    return crud.get_trades(db, asset=asset)


@router.get("/positions")
async def get_positions(
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns all trades"""
    return transforms.get_enriched_positions(db)


@router.get("/positions/{asset}/performance/{duration}")
async def get_asset_performance(
    asset: str,
    duration: str,
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns one asset's value history and cash-flow baseline over the duration"""
    if asset not in config.assets.keys():
        raise HTTPException(
            status_code=400,
            detail=f"Invalid asset, must be one of {','.join(config.assets.keys())}",
        )

    if duration not in ASSET_DURATIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid duration, must be one of: {','.join(ASSET_DURATIONS)}",
        )

    return transforms.get_asset_performance(db, asset=asset, duration=duration)


@router.get("/watchlist")
async def get_watchlist(
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns the current price and percent change for every watch-list asset"""
    return transforms.get_watchlist(db)


@router.get("/performance/{duration}")
async def get_performance(
    duration: str,
    assets: str | None = Query(
        None, description="Comma-separated list of asset symbols"
    ),
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns the historical performance of the portfolio over time"""
    if duration not in VALID_DURATIONS:
        return HTTPException(
            status_code=400,
            detail=f"Invalid duration, must be on of: {','.join(VALID_DURATIONS)}",
        )

    asset_list = (
        [asset.strip().upper() for asset in assets.split(",") if asset.strip()]
        if assets
        else []
    )

    invalid_assets = [
        asset for asset in asset_list if asset not in config.assets.keys()
    ]
    if invalid_assets:
        return HTTPException(
            status_code=400,
            detail=f"Invalid asset(s), must be one of {','.join(config.assets.keys())}",
        )

    return transforms.get_performance(db, duration=duration, assets=asset_list)


@router.get("/prices/{asset}")
async def get_prices_by_asset(
    asset: str,
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns the historical price data for the given asset"""
    if asset not in config.assets.keys():
        return HTTPException(
            status_code=400,
            detail=f"Invalid asset, must be one of {','.join(config.assets.keys())}",
        )

    return transforms.get_asset_prices(db, asset=asset)


@router.post("/sync")
async def sync_trades(
    _: HTTPAuthorizationCredentials = Depends(verify_token),
    db: Session = Depends(connection.get_db),
):
    """Returns all trades"""
    global _last_indexed_trades

    if (datetime.datetime.now() - _last_indexed_trades) < datetime.timedelta(
        minutes=config.trades_cache_ttl_min
    ):
        return {"status": "failed", "error": "rate limit exceeded"}

    try:
        jobs.index_recent_trades(db)
        _last_indexed_trades = datetime.datetime.now()
        return {"status": "success"}

    except Exception as e:
        return {"status": "failed", "error": str(e)}


@router.get("/robinhood/connect")
def robinhood_connect(expires: int, signature: str):
    """
    Redirects to a freshly minted SnapTrade Connection Portal URL

    This is the link carried by the disconnect notification. It's opened from a phone
    rather than the app, so it authenticates with a signed query string instead of the
    bearer token, and mints the portal URL on demand because those expire in 5 minutes
    """
    if not alerts.is_valid_reconnect_signature(expires=expires, signature=signature):
        raise HTTPException(status_code=403, detail="Invalid or expired link")

    # With no connection to repair, the portal would link a brand new brokerage account,
    # so a link still in circulation could attach someone else's account to this portfolio.
    # The first connection is only ever made from the CLI
    if not robinhood.get_connection(robinhood.get_client()):
        raise HTTPException(
            status_code=409,
            detail="Robinhood is not connected, run `make robinhood-connect` to link it",
        )

    return RedirectResponse(robinhood.get_connection_portal_url())
