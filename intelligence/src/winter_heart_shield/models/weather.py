"""Normalized weather observation and forecast models."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator

from winter_heart_shield.models.base import StrictModel, ensure_finite


class WeatherUnits(StrictModel):
    """Explicit units for all normalized weather fields."""

    temperature: Literal["celsius"] = "celsius"
    apparent_temperature: Literal["celsius"] = Field(default="celsius", alias="apparentTemperature")
    wind_speed: Literal["km/h"] = Field(default="km/h", alias="windSpeed")
    relative_humidity: Literal["%"] = Field(default="%", alias="relativeHumidity")


class WeatherObservation(StrictModel):
    """Normalized current weather condition with explicit provenance and units."""

    temperature_c: float | None = Field(default=None, alias="temperatureC")
    apparent_temperature_c: float | None = Field(default=None, alias="apparentTemperatureC")
    humidity_percent: float | None = Field(default=None, alias="humidityPercent", ge=0.0, le=100.0)
    wind_speed_kmh: float | None = Field(default=None, alias="windSpeedKmh", ge=0.0)
    weather_code: int | None = Field(default=None, alias="weatherCode")
    description: str | None = None
    observed_at: datetime | None = Field(default=None, alias="observedAt")
    observation_type: Literal["modeled", "measured", "simulated"] = Field(
        default="modeled", alias="observationType"
    )
    provider_id: str = Field(alias="providerId")
    retrieved_at: datetime = Field(alias="retrievedAt")
    units: WeatherUnits = Field(default_factory=WeatherUnits)

    @field_validator(
        "temperature_c", "apparent_temperature_c", "humidity_percent", "wind_speed_kmh"
    )
    @classmethod
    def _finite_numbers(cls, value: float | None) -> float | None:
        return ensure_finite(value, "weather measurement")


class HourlyWeatherPoint(StrictModel):
    """Single hourly weather forecast interval [validAt, intervalEnd)."""

    sunshine_minutes: float | None = Field(default=None, alias="sunshineMinutes")
    direct_wm2: float | None = Field(default=None, alias="directWm2")
    cloud_percent: float | None = Field(default=None, alias="cloudPercent")
    uv: float | None = None
    precipitation_percent: float | None = Field(default=None, alias="precipitationPercent")
    valid_at: datetime = Field(alias="validAt")
    interval_end: datetime | None = Field(default=None, alias="intervalEnd")
    temperature_c: float | None = Field(default=None, alias="temperatureC")
    apparent_temperature_c: float | None = Field(default=None, alias="apparentTemperatureC")
    humidity_percent: float | None = Field(default=None, alias="humidityPercent", ge=0.0, le=100.0)
    wind_speed_kmh: float | None = Field(default=None, alias="windSpeedKmh", ge=0.0)
    weather_code: int | None = Field(default=None, alias="weatherCode")
    description: str | None = None

    @field_validator(
        "temperature_c", "apparent_temperature_c", "humidity_percent", "wind_speed_kmh"
    )
    @classmethod
    def _finite_hourly(cls, value: float | None) -> float | None:
        return ensure_finite(value, "hourly weather value")


class DailyWeatherPoint(StrictModel):
    """Single daily weather forecast summary in the location's local calendar."""

    date: str
    valid_at: datetime = Field(alias="validAt")
    temp_min_c: float | None = Field(default=None, alias="tempMinC")
    temp_max_c: float | None = Field(default=None, alias="tempMaxC")
    apparent_temp_min_c: float | None = Field(default=None, alias="apparentTempMinC")
    apparent_temp_max_c: float | None = Field(default=None, alias="apparentTempMaxC")
    weather_code: int | None = Field(default=None, alias="weatherCode")
    description: str | None = None
    sunrise: datetime | None = None
    sunset: datetime | None = None

    @field_validator("temp_min_c", "temp_max_c", "apparent_temp_min_c", "apparent_temp_max_c")
    @classmethod
    def _finite_daily(cls, value: float | None) -> float | None:
        return ensure_finite(value, "daily weather value")
