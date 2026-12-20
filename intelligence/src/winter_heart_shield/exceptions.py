"""Typed exception hierarchy and machine-readable error serialization."""

from __future__ import annotations

from enum import StrEnum
from typing import Any


class ErrorCategory(StrEnum):
    """High-level error classification for API gateway and Lambda mapping."""

    INPUT = "input"
    UPSTREAM_TRANSIENT = "upstream_transient"
    UPSTREAM_PERMANENT = "upstream_permanent"
    DATA_QUALITY = "data_quality"
    CONFIGURATION = "configuration"
    INTERNAL = "internal"


class IntelligenceError(Exception):
    """Base exception for all Winter Heart Shield intelligence errors."""

    default_error_code = "INTELLIGENCE_ERROR"
    default_category = ErrorCategory.INTERNAL
    default_http_status = 500
    default_retryable = False

    def __init__(
        self,
        message: str,
        *,
        error_code: str | None = None,
        category: ErrorCategory | None = None,
        http_status_hint: int | None = None,
        retryable: bool | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.error_code = error_code or self.default_error_code
        self.category = category or self.default_category
        self.http_status_hint = (
            http_status_hint if http_status_hint is not None else self.default_http_status
        )
        self.retryable = retryable if retryable is not None else self.default_retryable
        self.details: dict[str, Any] = dict(details) if details else {}

    def to_error_payload(self, *, correlation_id: str | None = None) -> dict[str, Any]:
        """Serialize error safely without exposing stack traces or credentials."""
        payload: dict[str, Any] = {
            "error": {
                "code": self.error_code,
                "category": self.category.value,
                "message": self.message,
                "retryable": self.retryable,
                "httpStatusHint": self.http_status_hint,
            }
        }
        if self.details:
            payload["error"]["details"] = self.details
        if correlation_id:
            payload["error"]["correlationId"] = correlation_id
        return payload


class ConfigurationError(IntelligenceError):
    """Raised when runtime settings or provider URLs are invalid."""

    default_error_code = "CONFIGURATION_ERROR"
    default_category = ErrorCategory.CONFIGURATION
    default_http_status = 500
    default_retryable = False


class RuleConfigurationError(ConfigurationError):
    """Raised when declarative rule configuration is malformed."""

    default_error_code = "RULE_CONFIGURATION_ERROR"


class LocationResolutionError(IntelligenceError):
    """Raised when a city or coordinate input cannot be safely resolved."""

    default_error_code = "LOCATION_RESOLUTION_ERROR"
    default_category = ErrorCategory.INPUT
    default_http_status = 400
    default_retryable = False


class ProviderError(IntelligenceError):
    """Base error for external environmental provider failures."""

    default_error_code = "PROVIDER_ERROR"
    default_category = ErrorCategory.UPSTREAM_PERMANENT
    default_http_status = 502
    default_retryable = False

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        status_code: int | None = None,
        error_code: str | None = None,
        category: ErrorCategory | None = None,
        http_status_hint: int | None = None,
        retryable: bool | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        merged_details: dict[str, Any] = {"provider": provider}
        if status_code is not None:
            merged_details["upstreamStatusCode"] = status_code
        if details:
            merged_details.update(details)
        super().__init__(
            message,
            error_code=error_code,
            category=category,
            http_status_hint=http_status_hint,
            retryable=retryable,
            details=merged_details,
        )
        self.provider = provider
        self.status_code = status_code


class ProviderTimeoutError(ProviderError):
    """Raised when an upstream environmental API exceeds its timeout budget."""

    default_error_code = "PROVIDER_TIMEOUT"
    default_category = ErrorCategory.UPSTREAM_TRANSIENT
    default_http_status = 504
    default_retryable = True


class ProviderRateLimitError(ProviderError):
    """Raised when an upstream provider throttles requests (HTTP 429)."""

    default_error_code = "PROVIDER_RATE_LIMITED"
    default_category = ErrorCategory.UPSTREAM_TRANSIENT
    default_http_status = 429
    default_retryable = True

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        retry_after_s: float | None = None,
        status_code: int | None = 429,
        details: dict[str, Any] | None = None,
    ) -> None:
        merged = dict(details) if details else {}
        if retry_after_s is not None:
            merged["retryAfterSeconds"] = retry_after_s
        super().__init__(
            message,
            provider=provider,
            status_code=status_code,
            details=merged,
        )
        self.retry_after_s = retry_after_s


class ProviderUnavailableError(ProviderError):
    """Raised when an upstream provider returns 5xx or fails network transport."""

    default_error_code = "PROVIDER_UNAVAILABLE"
    default_category = ErrorCategory.UPSTREAM_TRANSIENT
    default_http_status = 503
    default_retryable = True


class InvalidProviderResponseError(ProviderError):
    """Raised when an upstream provider returns malformed JSON or invalid schema."""

    default_error_code = "INVALID_PROVIDER_RESPONSE"
    default_category = ErrorCategory.UPSTREAM_PERMANENT
    default_http_status = 502
    default_retryable = False


class DataNormalizationError(IntelligenceError):
    """Raised when environmental measurements fail unit or timestamp validation."""

    default_error_code = "DATA_NORMALIZATION_ERROR"
    default_category = ErrorCategory.DATA_QUALITY
    default_http_status = 422
    default_retryable = False


class UnsupportedAQIScaleError(IntelligenceError):
    """Raised when an AQI value or rule references an unsupported AQI scale."""

    default_error_code = "UNSUPPORTED_AQI_SCALE"
    default_category = ErrorCategory.DATA_QUALITY
    default_http_status = 422
    default_retryable = False


class InsufficientDataError(IntelligenceError):
    """Raised when required environmental inputs are completely missing."""

    default_error_code = "INSUFFICIENT_DATA"
    default_category = ErrorCategory.DATA_QUALITY
    default_http_status = 503
    default_retryable = True
