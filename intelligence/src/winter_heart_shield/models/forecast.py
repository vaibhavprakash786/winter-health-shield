"""Normalized multi-source environmental forecast bundle."""

from __future__ import annotations

from datetime import datetime

from pydantic import Field

from winter_heart_shield.models.air_quality import DailyAirQualitySummary, HourlyAirQualityPoint
from winter_heart_shield.models.base import StrictModel
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.weather import DailyWeatherPoint, HourlyWeatherPoint


class NormalizedForecast(StrictModel):
    """Combined normalized weather and air-quality forecast data."""

    location: ResolvedLocation
    weather_hourly: list[HourlyWeatherPoint] = Field(default_factory=list, alias="weatherHourly")
    weather_daily: list[DailyWeatherPoint] = Field(default_factory=list, alias="weatherDaily")
    air_quality_hourly: list[HourlyAirQualityPoint] = Field(
        default_factory=list, alias="airQualityHourly"
    )
    air_quality_daily: list[DailyAirQualitySummary] = Field(
        default_factory=list, alias="airQualityDaily"
    )
    weather_issue_time: datetime | None = Field(default=None, alias="weatherIssueTime")
    air_quality_issue_time: datetime | None = Field(default=None, alias="airQualityIssueTime")
    weather_cadence_minutes: int | None = Field(default=60, alias="weatherCadenceMinutes")
    air_quality_cadence_minutes: int | None = Field(default=60, alias="airQualityCadenceMinutes")
    retrieved_at: datetime = Field(alias="retrievedAt")
