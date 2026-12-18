"""Typed provider interfaces and provenance metadata wrappers."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal, Protocol

from winter_heart_shield.models.location import LocationQuery, ResolvedLocation


@dataclass(frozen=True, slots=True)
class RawProviderPayload:
    """Raw JSON payload with provider provenance and retrieval metadata."""

    provider_id: str
    provider_name: str
    license: str
    attribution_url: str
    observation_type: Literal["modeled", "measured", "simulated"]
    payload: dict[str, Any]
    retrieved_at: datetime
    domain: str | None = None
    cache_hit: bool = False


class GeocodingProvider(Protocol):
    """Contract for resolving city queries into coordinates and timezones."""

    def resolve(
        self,
        query: LocationQuery,
        *,
        correlation_id: str | None = None,
    ) -> ResolvedLocation:
        """Resolve a LocationQuery into a validated ResolvedLocation."""


class WeatherProvider(Protocol):
    """Contract for fetching raw weather conditions and forecasts."""

    def fetch_weather(
        self,
        location: ResolvedLocation,
        *,
        correlation_id: str | None = None,
    ) -> RawProviderPayload:
        """Fetch raw current and forecast weather data for a resolved location."""


class AirQualityProvider(Protocol):
    """Contract for fetching raw air-quality conditions and forecasts."""

    def fetch_air_quality(
        self,
        location: ResolvedLocation,
        *,
        correlation_id: str | None = None,
    ) -> RawProviderPayload:
        """Fetch raw current and forecast air-quality data for a resolved location."""
