"""Top-level Intelligence Engine response contract models."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import Field

from winter_heart_shield.models.advisory import AdvisoryCollection, RuleEvidence
from winter_heart_shield.models.air_quality import (
    AirQualityObservation,
    DailyAirQualitySummary,
    HourlyAirQualityPoint,
)
from winter_heart_shield.models.base import StrictModel
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.weather import (
    DailyWeatherPoint,
    HourlyWeatherPoint,
    WeatherObservation,
)


class ExecutionMode(StrEnum):
    """Explicit distinction between live provider data and offline demo scenarios."""

    LIVE = "live"
    DEMO = "demo"


class DataQualityStatus(StrEnum):
    """Explicit quality classification. Missing/stale never masquerades as fresh."""

    FRESH = "fresh"
    STALE = "stale"
    MISSING = "missing"
    PARTIAL = "partial"
    UNAVAILABLE = "unavailable"
    INVALID = "invalid"


class DataQualitySummary(StrictModel):
    """Per-source and aggregate data freshness/completeness status."""

    weather: DataQualityStatus
    air_quality: DataQualityStatus = Field(alias="airQuality")
    forecast: DataQualityStatus
    overall: DataQualityStatus
    weather_age_seconds: int | None = Field(default=None, alias="weatherAgeSeconds")
    air_quality_age_seconds: int | None = Field(default=None, alias="airQualityAgeSeconds")
    details: list[str] = Field(default_factory=list)


class SourceAttribution(StrictModel):
    """Provenance metadata for each environmental data source."""

    provider_id: str = Field(alias="providerId")
    name: str
    license: str
    attribution_url: str = Field(alias="attributionUrl")
    observation_type: Literal["modeled", "measured", "simulated"] = Field(alias="observationType")
    domain: str | None = None
    retrieved_at: datetime = Field(alias="retrievedAt")
    observation_time: datetime | None = Field(default=None, alias="observationTime")
    forecast_issue_time: datetime | None = Field(default=None, alias="forecastIssueTime")


class EngineWarning(StrictModel):
    """Non-fatal data quality, partial-failure, or compatibility warning."""

    code: str
    message: str
    severity: Literal["info", "warning", "error"] = "warning"
    field: str | None = None


class CurrentConditionsSnapshot(StrictModel):
    """Combined normalized current weather and air-quality snapshot."""

    weather: WeatherObservation | None = None
    air_quality: AirQualityObservation | None = Field(default=None, alias="airQuality")


class ForecastPayload(StrictModel):
    """Normalized hourly and daily environmental forecasts."""

    hourly_weather: list[HourlyWeatherPoint] = Field(default_factory=list, alias="hourlyWeather")
    daily_weather: list[DailyWeatherPoint] = Field(default_factory=list, alias="dailyWeather")
    hourly_air_quality: list[HourlyAirQualityPoint] = Field(
        default_factory=list, alias="hourlyAirQuality"
    )
    daily_air_quality: list[DailyAirQualitySummary] = Field(
        default_factory=list, alias="dailyAirQuality"
    )
    weather_issue_time: datetime | None = Field(default=None, alias="weatherIssueTime")
    air_quality_issue_time: datetime | None = Field(default=None, alias="airQualityIssueTime")


class AnalysisResult(StrictModel):
    """Canonical intelligence engine response for Member 3 and Stage 6 integration."""

    schema_version: str = Field(default="1.0.0", alias="schemaVersion")
    mode: ExecutionMode
    scenario: str | None = None
    location: ResolvedLocation
    generated_at: datetime = Field(alias="generatedAt")
    current: CurrentConditionsSnapshot
    forecast: ForecastPayload
    data_quality: DataQualitySummary = Field(alias="dataQuality")
    advisories: AdvisoryCollection
    current_evidence: list[RuleEvidence] = Field(default_factory=list, alias="currentEvidence")
    sources: list[SourceAttribution] = Field(default_factory=list)
    warnings: list[EngineWarning] = Field(default_factory=list)
    compatibility_notices: list[str] = Field(default_factory=list, alias="compatibilityNotices")
    disclaimer: str = (
        "Environmental awareness tool only. Does not predict or diagnose heart attacks "
        "or replace medical advice. In a medical emergency in India, call 112."
    )
