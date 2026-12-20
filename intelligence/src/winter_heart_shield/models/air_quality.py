"""Normalized air-quality observation and forecast models with strict AQI scale safety."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import Field, field_validator

from winter_heart_shield.models.base import StrictModel, ensure_finite


class AQIScale(StrEnum):
    """Explicit AQI index scale identifiers. Never mix or silently relabel scales."""

    US_AQI = "US_AQI"
    INDIA_NATIONAL_AQI = "INDIA_NATIONAL_AQI"
    UNKNOWN = "UNKNOWN"


US_AQI_BANDS: tuple[tuple[int, int, str], ...] = (
    (0, 50, "Good"),
    (51, 100, "Moderate"),
    (101, 150, "Unhealthy for Sensitive Groups"),
    (151, 200, "Unhealthy"),
    (201, 300, "Very Unhealthy"),
    (301, 500, "Hazardous"),
)

INDIA_AQI_BANDS: tuple[tuple[int, int, str], ...] = (
    (0, 50, "Good"),
    (51, 100, "Satisfactory"),
    (101, 200, "Moderately Polluted"),
    (201, 300, "Poor"),
    (301, 400, "Very Poor"),
    (401, 500, "Severe"),
)


def classify_aqi(value: int | None, scale: AQIScale) -> str | None:
    """Return official category label strictly matching the provided AQI scale."""
    if value is None or value < 0:
        return None
    if scale == AQIScale.US_AQI:
        if value > 500:
            return "Hazardous"
        for low, high, label in US_AQI_BANDS:
            if low <= value <= high:
                return label
    elif scale == AQIScale.INDIA_NATIONAL_AQI:
        for low, high, label in INDIA_AQI_BANDS:
            if low <= value <= high:
                return label
    return None


class PollutantConcentrations(StrictModel):
    """Pollutant mass concentrations in ug/m^3. Missing values stay None, never 0."""

    pm25: float | None = Field(default=None, ge=0.0)
    pm10: float | None = Field(default=None, ge=0.0)
    carbon_monoxide: float | None = Field(default=None, alias="carbonMonoxide", ge=0.0)
    nitrogen_dioxide: float | None = Field(default=None, alias="nitrogenDioxide", ge=0.0)
    sulphur_dioxide: float | None = Field(default=None, alias="sulphurDioxide", ge=0.0)
    ozone: float | None = Field(default=None, ge=0.0)
    unit: Literal["ug/m3"] = "ug/m3"

    @field_validator(
        "pm25",
        "pm10",
        "carbon_monoxide",
        "nitrogen_dioxide",
        "sulphur_dioxide",
        "ozone",
    )
    @classmethod
    def _finite_pollutant(cls, value: float | None) -> float | None:
        return ensure_finite(value, "pollutant concentration")


class AirQualityObservation(StrictModel):
    """Normalized current air-quality condition preserving exact scale and provenance."""

    aqi: int | None = Field(default=None, ge=0, le=500)
    scale: AQIScale = AQIScale.UNKNOWN
    category: str | None = None
    pollutants: PollutantConcentrations = Field(default_factory=PollutantConcentrations)
    observed_at: datetime | None = Field(default=None, alias="observedAt")
    observation_type: Literal["modeled", "measured", "simulated"] = Field(
        default="modeled", alias="observationType"
    )
    provider_id: str = Field(alias="providerId")
    domain: str | None = None
    retrieved_at: datetime = Field(alias="retrievedAt")


class HourlyAirQualityPoint(StrictModel):
    """Single hourly air-quality forecast interval."""

    valid_at: datetime = Field(alias="validAt")
    interval_end: datetime | None = Field(default=None, alias="intervalEnd")
    aqi: int | None = Field(default=None, ge=0, le=500)
    scale: AQIScale = AQIScale.UNKNOWN
    category: str | None = None
    pollutants: PollutantConcentrations = Field(default_factory=PollutantConcentrations)


class DailyAirQualitySummary(StrictModel):
    """Derived daily AQI summary computed from hourly slots with explicit completeness."""

    date: str
    valid_at: datetime = Field(alias="validAt")
    max_aqi: int | None = Field(default=None, alias="maxAqi", ge=0, le=500)
    mean_pm25: float | None = Field(default=None, alias="meanPm25", ge=0.0)
    scale: AQIScale = AQIScale.UNKNOWN
    category: str | None = None
    is_derived: bool = Field(default=True, alias="isDerived")
    aggregation_method: str = Field(default="hourly_max", alias="aggregationMethod")
    sample_count: int = Field(default=0, alias="sampleCount", ge=0)
    expected_samples: int = Field(default=24, alias="expectedSamples", ge=1)
    is_complete: bool = Field(default=False, alias="isComplete")

    @field_validator("mean_pm25")
    @classmethod
    def _finite_mean(cls, value: float | None) -> float | None:
        return ensure_finite(value, "mean_pm25")
