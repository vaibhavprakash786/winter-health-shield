"""Bounded, retry-aware HTTPS client wrapper around HTTPX."""

from __future__ import annotations

import email.utils
import random
import time
from collections.abc import Callable, Mapping
from typing import Any
from urllib.parse import urlparse

import httpx

from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import (
    ConfigurationError,
    InvalidProviderResponseError,
    ProviderError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from winter_heart_shield.logging_config import get_logger

_TRANSIENT_STATUS_CODES: frozenset[int] = frozenset({429, 500, 502, 503, 504})
_PERMANENT_CLIENT_STATUS_CODES: frozenset[int] = frozenset({400, 401, 403, 404})


def _parse_retry_after(header_value: str | None, *, max_seconds: float) -> float | None:
    if not header_value:
        return None
    stripped = header_value.strip()
    try:
        numeric = float(stripped)
        if numeric >= 0:
            return min(numeric, max_seconds)
    except ValueError:
        pass
    try:
        parsed_dt = email.utils.parsedate_to_datetime(stripped)
        delta = parsed_dt.timestamp() - time.time()
        if delta >= 0:
            return min(delta, max_seconds)
    except (TypeError, ValueError):
        return None
    return None


class BoundedHttpClient:
    """Reusable HTTPS transport with timeouts, host allowlisting, retries, and JSON validation."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
        jitter_fn: Callable[[float, float], float] = random.uniform,
    ) -> None:
        self._settings = settings or Settings()
        self._settings.validate_provider_hosts()
        self._sleep = sleep_fn
        self._jitter = jitter_fn
        self._logger = get_logger("winter_heart_shield.http")
        self._owns_client = client is None
        if client is not None:
            self._client = client
        else:
            timeout = httpx.Timeout(
                connect=self._settings.http_connect_timeout_s,
                read=self._settings.http_read_timeout_s,
                write=self._settings.http_write_timeout_s,
                pool=self._settings.http_pool_timeout_s,
            )
            self._client = httpx.Client(
                timeout=timeout,
                verify=True,
                follow_redirects=False,
                headers={"Accept": "application/json", "User-Agent": "winter-heart-shield/1.0"},
            )

    def close(self) -> None:
        """Close the underlying HTTPX client if owned by this wrapper."""
        if self._owns_client:
            self._client.close()

    def __enter__(self) -> BoundedHttpClient:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _validate_target_url(self, url: str) -> None:
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ConfigurationError(
                "Outbound provider requests must use HTTPS.",
                details={"scheme": parsed.scheme},
            )
        hostname = (parsed.hostname or "").lower()
        allowed = {h.lower() for h in self._settings.allowed_provider_hosts}
        if hostname not in allowed:
            raise ConfigurationError(
                f"Blocked outbound request to untrusted host '{hostname}'.",
                details={"host": hostname},
            )

    def get_json(
        self,
        *,
        provider: str,
        operation: str,
        url: str,
        params: Mapping[str, Any] | None = None,
        correlation_id: str | None = None,
    ) -> dict[str, Any]:
        """Execute a GET request, retrying bounded transient errors, and parse a JSON object."""
        self._validate_target_url(url)
        max_retries = self._settings.http_max_retries
        start_ns = time.perf_counter_ns()
        attempt = 0

        while True:
            try:
                response = self._client.get(url, params=params)
            except httpx.TimeoutException as exc:
                if attempt < max_retries:
                    delay = self._compute_backoff(attempt)
                    attempt += 1
                    self._sleep(delay)
                    continue
                duration_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 2)
                self._log_call(
                    provider=provider,
                    operation=operation,
                    duration_ms=duration_ms,
                    retry_count=attempt,
                    error_code="PROVIDER_TIMEOUT",
                    correlation_id=correlation_id,
                )
                raise ProviderTimeoutError(
                    f"Provider '{provider}' timed out during {operation}.",
                    provider=provider,
                ) from exc
            except httpx.TransportError as exc:
                if attempt < max_retries:
                    delay = self._compute_backoff(attempt)
                    attempt += 1
                    self._sleep(delay)
                    continue
                duration_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 2)
                self._log_call(
                    provider=provider,
                    operation=operation,
                    duration_ms=duration_ms,
                    retry_count=attempt,
                    error_code="PROVIDER_UNAVAILABLE",
                    correlation_id=correlation_id,
                )
                raise ProviderUnavailableError(
                    f"Transport error communicating with '{provider}': {type(exc).__name__}.",
                    provider=provider,
                ) from exc

            status = response.status_code
            duration_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 2)

            if status == 200:
                try:
                    data = response.json()
                except ValueError as exc:
                    self._log_call(
                        provider=provider,
                        operation=operation,
                        duration_ms=duration_ms,
                        http_status=status,
                        retry_count=attempt,
                        error_code="INVALID_PROVIDER_RESPONSE",
                        correlation_id=correlation_id,
                    )
                    raise InvalidProviderResponseError(
                        f"Provider '{provider}' returned invalid JSON.",
                        provider=provider,
                        status_code=status,
                    ) from exc

                if not isinstance(data, dict):
                    self._log_call(
                        provider=provider,
                        operation=operation,
                        duration_ms=duration_ms,
                        http_status=status,
                        retry_count=attempt,
                        error_code="INVALID_PROVIDER_RESPONSE",
                        correlation_id=correlation_id,
                    )
                    raise InvalidProviderResponseError(
                        f"Provider '{provider}' returned non-object JSON payload.",
                        provider=provider,
                        status_code=status,
                    )

                self._log_call(
                    provider=provider,
                    operation=operation,
                    duration_ms=duration_ms,
                    http_status=status,
                    retry_count=attempt,
                    correlation_id=correlation_id,
                )
                return data

            if status in _PERMANENT_CLIENT_STATUS_CODES:
                self._log_call(
                    provider=provider,
                    operation=operation,
                    duration_ms=duration_ms,
                    http_status=status,
                    retry_count=attempt,
                    error_code="PROVIDER_ERROR",
                    correlation_id=correlation_id,
                )
                raise ProviderError(
                    f"Provider '{provider}' rejected request with HTTP {status}.",
                    provider=provider,
                    status_code=status,
                    http_status_hint=502 if status >= 400 else 500,
                    retryable=False,
                )

            if status in _TRANSIENT_STATUS_CODES:
                retry_after = _parse_retry_after(
                    response.headers.get("Retry-After"),
                    max_seconds=self._settings.http_max_retry_after_s,
                )
                if attempt < max_retries:
                    delay = (
                        retry_after if retry_after is not None else self._compute_backoff(attempt)
                    )
                    attempt += 1
                    self._sleep(delay)
                    continue

                if status == 429:
                    self._log_call(
                        provider=provider,
                        operation=operation,
                        duration_ms=duration_ms,
                        http_status=status,
                        retry_count=attempt,
                        error_code="PROVIDER_RATE_LIMITED",
                        correlation_id=correlation_id,
                    )
                    raise ProviderRateLimitError(
                        f"Provider '{provider}' rate-limited request (HTTP 429).",
                        provider=provider,
                        retry_after_s=retry_after,
                        status_code=status,
                    )

                self._log_call(
                    provider=provider,
                    operation=operation,
                    duration_ms=duration_ms,
                    http_status=status,
                    retry_count=attempt,
                    error_code="PROVIDER_UNAVAILABLE",
                    correlation_id=correlation_id,
                )
                raise ProviderUnavailableError(
                    f"Provider '{provider}' unavailable after retries (HTTP {status}).",
                    provider=provider,
                    status_code=status,
                )

            # Other unexpected non-200 status codes
            self._log_call(
                provider=provider,
                operation=operation,
                duration_ms=duration_ms,
                http_status=status,
                retry_count=attempt,
                error_code="PROVIDER_ERROR",
                correlation_id=correlation_id,
            )
            raise ProviderError(
                f"Provider '{provider}' returned unexpected HTTP {status}.",
                provider=provider,
                status_code=status,
                retryable=False,
            )

    def _compute_backoff(self, attempt: int) -> float:
        base = self._settings.http_retry_base_delay_s * (2**attempt)
        jitter = self._jitter(0.0, base * 0.25)
        return float(min(base + jitter, self._settings.http_max_retry_after_s))

    def _log_call(
        self,
        *,
        provider: str,
        operation: str,
        duration_ms: float,
        retry_count: int,
        http_status: int | None = None,
        error_code: str | None = None,
        correlation_id: str | None = None,
    ) -> None:
        level = self._logger.warning if error_code else self._logger.info
        level(
            f"provider.{operation}",
            extra={
                "event": "provider_http_call",
                "provider": provider,
                "operation": operation,
                "durationMs": duration_ms,
                "httpStatusCode": http_status,
                "retryCount": retry_count,
                "errorCode": error_code,
                "correlationId": correlation_id,
            },
        )
