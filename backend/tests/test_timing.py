import logging

import fastapi
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from backend import timing


def _timing_messages(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == timing.LOGGER_NAME]


@pytest.fixture
def timed_client() -> TestClient:
    app = fastapi.FastAPI()

    @app.get("/ping")
    def ping() -> dict[str, str]:
        return {"ok": "yes"}

    @app.post("/teapot", status_code=418)
    def teapot() -> dict[str, str]:
        return {}

    timing.install_request_timing(app)
    return TestClient(app)


def test_request_logs_method_path_status_and_duration(timed_client, caplog):
    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        timed_client.get("/ping")
        timed_client.post("/teapot")

    ping_line, teapot_line = _timing_messages(caplog)
    assert ping_line.startswith("request GET /ping 200 ")
    assert ping_line.endswith("ms")
    assert teapot_line.startswith("request POST /teapot 418 ")


def test_request_that_raises_is_logged_as_500(caplog):
    app = fastapi.FastAPI()

    @app.get("/boom")
    def boom() -> None:
        raise RuntimeError("boom")

    timing.install_request_timing(app)
    client = TestClient(app, raise_server_exceptions=False)

    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        response = client.get("/boom")

    (message,) = _timing_messages(caplog)
    assert response.status_code == 500
    assert message.startswith("request GET /boom 500 ")


def test_request_log_excludes_query_string(timed_client, caplog):
    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        timed_client.get("/ping", params={"secret": "abc"})

    assert "secret" not in _timing_messages(caplog)[0]


def test_logger_emits_info_to_a_stdout_handler_without_duplicates():
    stream_handlers = [h for h in timing.logger.handlers if h.__class__ is logging.StreamHandler]

    assert timing.logger.level == logging.INFO
    assert len(stream_handlers) == 1


@pytest.fixture
def timed_engine():
    engine = create_engine("sqlite:///:memory:")
    timing.install_query_timing(engine)
    return engine


def test_query_above_threshold_is_logged_with_collapsed_truncated_sql(
    timed_engine, caplog, monkeypatch
):
    monkeypatch.setattr(timing, "SLOW_QUERY_THRESHOLD_MS", 0.0)
    long_sql = "SELECT\n   1   AS   " + "x" * 200

    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        with timed_engine.connect() as conn:
            conn.execute(text(long_sql))

    (message,) = _timing_messages(caplog)
    sql_preview = message.split("ms ", maxsplit=1)[1]
    assert message.startswith("slow query ")
    assert sql_preview == ("SELECT 1 AS " + "x" * 200)[: timing.SQL_PREVIEW_LENGTH]


def test_query_below_threshold_is_not_logged(timed_engine, caplog, monkeypatch):
    monkeypatch.setattr(timing, "SLOW_QUERY_THRESHOLD_MS", 60_000.0)

    with caplog.at_level(logging.INFO, logger=timing.LOGGER_NAME):
        with timed_engine.connect() as conn:
            conn.execute(text("SELECT 1"))

    assert _timing_messages(caplog) == []


def test_default_threshold_is_50ms():
    assert timing.SLOW_QUERY_THRESHOLD_MS == 50.0


def test_failed_query_leaves_no_start_time_on_the_stack(timed_engine):
    with timed_engine.connect() as conn:
        with pytest.raises(Exception):
            conn.execute(text("SELECT * FROM missing_table"))

        assert conn.info[timing._QUERY_START_KEY] == []
