import http
import logging
import re
import sys
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from sqlalchemy import event
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.engine.interfaces import DBAPICursor, ExceptionContext, ExecutionContext

LOGGER_NAME = "portfolio.timing"
SLOW_QUERY_THRESHOLD_MS = 50.0
SQL_PREVIEW_LENGTH = 120
_QUERY_START_KEY = "portfolio_query_start_times"

logger = logging.getLogger(LOGGER_NAME)


def _configure_logger() -> None:
    """
    Makes the timing logger emit INFO lines to stdout (where Railway collects logs)
    uvicorn only configures its own loggers, so without a handler here these records would be dropped
    The handler lives on this logger rather than the root so it can't double-print if root is configured
    """
    logger.setLevel(logging.INFO)
    if logger.handlers:
        return

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("%(asctime)s %(name)s %(message)s"))
    logger.addHandler(handler)


_configure_logger()


def install_request_timing(app: FastAPI) -> None:
    """Logs one line per HTTP request: method, path, status and duration in ms"""

    @app.middleware("http")
    async def _log_request(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            _log_request_duration(request, http.HTTPStatus.INTERNAL_SERVER_ERROR, start)
            raise

        _log_request_duration(request, response.status_code, start)
        return response


def _log_request_duration(request: Request, status_code: int, start: float) -> None:
    duration_ms = (time.perf_counter() - start) * 1000
    logger.info("request %s %s %d %.1fms", request.method, request.url.path, status_code, duration_ms)


def install_query_timing(engine: Engine) -> None:
    """Logs queries slower than SLOW_QUERY_THRESHOLD_MS with their duration and a SQL preview"""

    @event.listens_for(engine, "before_cursor_execute")
    def _start_query(
        conn: Connection,
        cursor: DBAPICursor,
        statement: str,
        parameters: object,
        context: ExecutionContext | None,
        executemany: bool,
    ) -> None:
        # A stack, since a connection can have nested executions
        conn.info.setdefault(_QUERY_START_KEY, []).append(time.perf_counter())

    @event.listens_for(engine, "handle_error")
    def _discard_failed_query_start(exception_context: ExceptionContext) -> None:
        # after_cursor_execute never fires for a failed query, so drop its start time here
        connection = exception_context.connection
        if connection is None:
            return

        start_times = connection.info.get(_QUERY_START_KEY)
        if start_times:
            start_times.pop()

    @event.listens_for(engine, "after_cursor_execute")
    def _log_slow_query(
        conn: Connection,
        cursor: DBAPICursor,
        statement: str,
        parameters: object,
        context: ExecutionContext | None,
        executemany: bool,
    ) -> None:
        duration_ms = (time.perf_counter() - conn.info[_QUERY_START_KEY].pop()) * 1000
        if duration_ms < SLOW_QUERY_THRESHOLD_MS:
            return

        sql_preview = re.sub(r"\s+", " ", statement).strip()[:SQL_PREVIEW_LENGTH]
        logger.info("slow query %.1fms %s", duration_ms, sql_preview)
