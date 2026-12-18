"""Runtime configuration and packaged rule-set loading."""

from __future__ import annotations

import json
from importlib import resources
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from winter_heart_shield.exceptions import ConfigurationError, RuleConfigurationError

DEFAULT_ALLOWED_HOSTS: tuple[str, ...] = (
    "geocoding-api.open-meteo.com",
    "api.open-meteo.com",
    "air-quality-api.open-meteo.com",
)


class Settings(BaseSettings):
    """Environment-driven settings safe for AWS Lambda and local execution."""

    model_config = SettingsConfigDict(
        env_prefix="WHS_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        frozen=True,
    )

    default_mode: Literal["live", "demo"] = "live"

    # HTTP timeouts and retry budgets
    http_connect_timeout_s: float = Field(default=3.0, gt=0.0, le=30.0)
    http_read_timeout_s: float = Field(default=8.0, gt=0.0, le=60.0)
    http_write_timeout_s: float = Field(default=5.0, gt=0.0, le=30.0)
    http_pool_timeout_s: float = Field(default=3.0, gt=0.0, le=30.0)
    http_max_retries: int = Field(default=2, ge=0, le=5)
    http_retry_base_delay_s: float = Field(default=0.35, gt=0.0, le=10.0)
    http_max_retry_after_s: float = Field(default=5.0, ge=0.0, le=30.0)

    # Trusted HTTPS provider endpoints
    geocoding_base_url: str = "https://geocoding-api.open-meteo.com/v1"
    weather_base_url: str = "https://api.open-meteo.com/v1"
    air_quality_base_url: str = "https://air-quality-api.open-meteo.com/v1"
    allowed_provider_hosts: tuple[str, ...] = DEFAULT_ALLOWED_HOSTS

    # Bounded forecast horizons
    weather_forecast_days: int = Field(default=7, ge=1, le=16)
    hourly_forecast_hours: int = Field(default=48, ge=1, le=168)
    air_quality_forecast_hours: int = Field(default=96, ge=1, le=120)

    # Freshness policies (seconds)
    weather_freshness_max_age_s: int = Field(default=3600, ge=60, le=86400)
    air_quality_freshness_max_age_s: int = Field(default=5400, ge=60, le=86400)
    forecast_freshness_max_age_s: int = Field(default=10800, ge=60, le=86400)
    max_future_observation_skew_s: int = Field(default=900, ge=0, le=3600)

    # Bounded regional cache (no profile data ever stored)
    cache_enabled: bool = True
    cache_ttl_s: int = Field(default=300, ge=1, le=3600)
    cache_max_entries: int = Field(default=128, ge=1, le=4096)

    # Logging
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    @field_validator("geocoding_base_url", "weather_base_url", "air_quality_base_url")
    @classmethod
    def _validate_https_url(cls, value: str) -> str:
        cleaned = value.strip().rstrip("/")
        parsed = urlparse(cleaned)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("Provider base URL must use HTTPS and include a host.")
        return cleaned

    def validate_provider_hosts(self) -> None:
        """Verify all configured provider URLs belong to the trusted host allowlist."""
        allowed = {host.lower() for host in self.allowed_provider_hosts}
        for label, url in (
            ("geocoding_base_url", self.geocoding_base_url),
            ("weather_base_url", self.weather_base_url),
            ("air_quality_base_url", self.air_quality_base_url),
        ):
            hostname = (urlparse(url).hostname or "").lower()
            if hostname not in allowed:
                raise ConfigurationError(
                    f"Configured host '{hostname}' for {label} is not in allowed_provider_hosts.",
                    details={"field": label, "host": hostname},
                )


def load_raw_rules_json(rules_path: Path | None = None) -> dict[str, object]:
    """Load rules JSON from an explicit path or packaged data resource."""
    try:
        if rules_path is not None:
            text = rules_path.read_text(encoding="utf-8")
        else:
            text = (
                resources.files("winter_heart_shield.data")
                .joinpath("rules.json")
                .read_text(encoding="utf-8")
            )
        parsed = json.loads(text)
    except (OSError, json.JSONDecodeError) as exc:
        raise RuleConfigurationError(
            f"Unable to load rules configuration: {exc}",
        ) from exc

    if not isinstance(parsed, dict):
        raise RuleConfigurationError("Rules configuration root must be a JSON object.")
    return parsed
