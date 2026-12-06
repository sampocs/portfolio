import datetime
import itertools
import logging
import threading
from decimal import Decimal

import pytest

from backend import timing
from backend.config import InvalidPriceResponse, config
from backend.database import crud, models
from backend.scrapers import prices

TICKERS = ["AAA", "BBB", "CCC", "DDD"]


@pytest.fixture(autouse=True)
def _tickers(monkeypatch):
    monkeypatch.setattr(type(config), "stock_tickers", property(lambda self: TICKERS))


def test_all_tickers_returned_with_their_own_prices(monkeypatch):
    expected = {ticker: Decimal(index + 1) for index, ticker in enumerate(TICKERS)}
    monkeypatch.setattr(prices, "_get_current_stock_price", lambda asset: expected[asset])

    assert prices._get_current_stock_prices() == expected


def test_one_api_call_per_ticker(monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(
        prices, "_get_current_stock_price", lambda asset: calls.append(asset) or Decimal(1)
    )

    prices._get_current_stock_prices()

    assert sorted(calls) == sorted(TICKERS)


def test_tickers_are_fetched_concurrently(monkeypatch):
    # Every call waits for all the others, so this only completes if they overlap
    barrier = threading.Barrier(len(TICKERS), timeout=5)

    def fetch(asset: str) -> Decimal:
        barrier.wait()
        return Decimal(1)

    monkeypatch.setattr(prices, "_get_current_stock_price", fetch)

    assert set(prices._get_current_stock_prices()) == set(TICKERS)


def test_invalid_price_response_propagates(monkeypatch):
    def fetch(asset: str) -> Decimal:
        if asset == "CCC":
            raise InvalidPriceResponse(price_type="current", source="FinHub", response_data={})
        return Decimal(1)

    monkeypatch.setattr(prices, "_get_current_stock_price", fetch)

    with pytest.raises(InvalidPriceResponse):
        prices._get_current_stock_prices()


def _seed_stale_price(db_session) -> None:
    # Days old, because SQLite drops the tzinfo and the naive value is re-read as local time
    stale = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=2)
    db_session.add(models.LivePrice(asset="AAA", price=Decimal("1"), updated_at=stale))
    db_session.commit()


def test_refresh_logs_finnhub_and_coingecko_durations_separately(db_session, monkeypatch, caplog):
    _seed_stale_price(db_session)
    clock = itertools.chain([0.0, 0.25, 10.0, 10.5], itertools.repeat(10.5))
    monkeypatch.setattr(prices.time, "perf_counter", lambda: next(clock))
    monkeypatch.setattr(prices, "_get_current_stock_prices", lambda: {"AAA": Decimal("2")})
    monkeypatch.setattr(prices, "_get_current_crypto_prices", lambda: {"BTC": Decimal("3")})
    monkeypatch.setattr(crud, "store_live_prices", lambda db, price_dict: None)

    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        result = prices.get_cached_asset_prices(db_session)

    assert result == {"AAA": Decimal("2"), "BTC": Decimal("3")}
    messages = [r.getMessage() for r in caplog.records if r.name == timing.LOGGER_NAME]
    assert messages == ["price refresh finnhub=250.0ms coingecko=500.0ms"]


def test_invalid_response_still_falls_back_to_stale_prices(db_session, monkeypatch, caplog):
    _seed_stale_price(db_session)

    def fail() -> dict[str, Decimal]:
        raise InvalidPriceResponse(price_type="current", source="FinHub", response_data={})

    monkeypatch.setattr(prices, "_get_current_stock_prices", fail)

    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        result = prices.get_cached_asset_prices(db_session)

    assert result == {"AAA": Decimal("1")}
    assert not [r for r in caplog.records if r.name == timing.LOGGER_NAME]
