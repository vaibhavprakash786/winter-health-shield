"""Location query and resolved geographical metadata models."""

from __future__ import annotations

from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, field_validator, model_validator

from winter_heart_shield.models.base import StrictModel, ensure_finite


class LocationQuery(StrictModel):
    """Input location specified by city name and/or direct coordinates."""

    city: str | None = Field(default=None, min_length=1, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    country_code: str | None = Field(default="IN", alias="countryCode", min_length=2, max_length=2)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("city", "state", mode="before")
    @classmethod
    def _clean_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.strip().split())
        return cleaned or None

    @field_validator("country_code", mode="before")
    @classmethod
    def _normalize_country_code(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().upper()
        if not cleaned:
            return None
        if len(cleaned) != 2 or not cleaned.isalpha():
            raise ValueError("countryCode must be a 2-letter ISO-3166-1 alpha-2 code.")
        return cleaned

    @field_validator("latitude", "longitude")
    @classmethod
    def _check_finite_coord(cls, value: float | None) -> float | None:
        return ensure_finite(value, "coordinate")

    @field_validator("timezone")
    @classmethod
    def _check_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        try:
            ZoneInfo(cleaned)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unknown IANA timezone '{value}'.") from exc
        return cleaned

    @model_validator(mode="after")
    def _require_city_or_coords(self) -> LocationQuery:
        has_coords = self.latitude is not None or self.longitude is not None
        if has_coords and (self.latitude is None or self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        if not self.city and not has_coords:
            raise ValueError("Provide either a city name or both latitude and longitude.")
        return self


class ResolvedLocation(StrictModel):
    """Normalized, geocoded location with coordinates and IANA timezone."""

    city: str
    state: str | None = None
    country_code: str = Field(alias="countryCode")
    country_name: str | None = Field(default=None, alias="countryName")
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    timezone: str
    canonical_name: str = Field(alias="canonicalName")
    provider_location_id: str | None = Field(default=None, alias="providerLocationId")
    resolution_source: Literal["geocoding_api", "direct_coordinates", "demo_fixture"] = Field(
        alias="resolutionSource"
    )

    @field_validator("latitude", "longitude")
    @classmethod
    def _check_finite_coords(cls, value: float) -> float:
        checked = ensure_finite(value, "coordinate")
        assert checked is not None
        return checked

    @field_validator("timezone")
    @classmethod
    def _validate_tz(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unknown IANA timezone '{value}'.") from exc
        return value

    @property
    def location_key(self) -> str:
        """Stable PII-free geographic key for caching and deterministic advisory IDs."""
        return (
            f"{self.city.lower()}|{self.country_code.lower()}|"
            f"{self.latitude:.3f},{self.longitude:.3f}"
        )
