"""Structured JSON logging safe for AWS CloudWatch and CLI stderr."""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

# Strict allowlist of structured telemetry fields. Personal profile fields,
# names, emails, phone numbers, credentials, and raw URLs with query strings
# are intentionally excluded.
SAFE_EXTRA_FIELDS: frozenset[str] = frozenset(
    {
        "event",
        "correlationId",
        "provider",
        "operation",
        "durationMs",
        "httpStatusCode",
        "retryCount",
        "cacheStatus",
        "freshness",
        "ruleEvaluationCount",
        "advisoryCount",
        "errorCode",
        "city",
        "countryCode",
        "mode",
        "scenario",
    }
)


class JsonLogFormatter(logging.Formatter):
    """Formats log records as single-line UTC JSON objects."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestampUtc": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key in SAFE_EXTRA_FIELDS:
            value = getattr(record, key, None)
            if value is not None:
                payload[key] = value
        if record.exc_info and record.exc_info[0] is not None:
            payload["exceptionType"] = record.exc_info[0].__name__
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


class _DynamicStderrHandler(logging.Handler):
    """Writes formatted log lines to the current sys.stderr safely."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            msg = self.format(record)
            stream = sys.stderr
            if stream and not stream.closed:
                stream.write(msg + "\n")
                stream.flush()
        except Exception:
            self.handleError(record)


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure package logger to emit JSON lines to stderr."""
    logger = logging.getLogger("winter_heart_shield")
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    logger.propagate = False

    if not logger.handlers:
        stderr_handler = _DynamicStderrHandler()
        stderr_handler.setFormatter(JsonLogFormatter())
        logger.addHandler(stderr_handler)
    else:
        for existing_handler in logger.handlers:
            existing_handler.setFormatter(JsonLogFormatter())

    return logger


def get_logger(name: str = "winter_heart_shield") -> logging.Logger:
    """Return a child logger under the package namespace."""
    return logging.getLogger(name)
