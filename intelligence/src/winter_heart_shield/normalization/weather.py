"""Normalize raw weather provider payloads into WeatherObservation and forecast lists."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from winter_heart_shield.exceptions import DataNormalizationError
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.response import EngineWarning
from winter_heart_shield.models.weather import (
    DailyWeatherPoint,
    HourlyWeatherPoint,
    WeatherObservation,
)
from winter_heart_shield.normalization.timestamps import align_time_series
from winter_heart_shield.normalization.units import (
    to_celsius,
    to_kmh,
    validate_humidity,
)
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.utils.identifiers import wmo_code_description
from winter_heart_shield.utils.time_utils import parse_iso_datetime, resolve_zoneinfo


@dataclass(frozen=True, slots=True)
class NormalizedWeatherBundle:
    """Normalized weather observation, hourly/daily forecasts, and quality warnings."""

    current: WeatherObservation | None
    hourly: list[HourlyWeatherPoint]
    daily: list[DailyWeatherPoint]
    forecast_issue_time: datetime | None
    cadence_minutes: int | None
    warnings: list[EngineWarning]


def _safe_series_get(series: Any, index: int) -> Any:
    if not isinstance(series, list) or index >= len(series):
        return None
    return series[index]


def _parse_int_or_none(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _parse_optional_iso(value: Any, *, tz: ZoneInfo) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return parse_iso_datetime(value, default_tz=tz).astimezone(tz)
    except DataNormalizationError:
        return None


def normalize_weather_payload(
    raw: RawProviderPayload,
    location: ResolvedLocation,
    *,
    max_hourly_points: int = 168,
) -> NormalizedWeatherBundle:
    """Convert raw Open-Meteo or fixture weather JSON into strict internal models."""
    payload = raw.payload
    location_tz = resolve_zoneinfo(location.timezone)
    warnings: list[EngineWarning] = []

    forecast_issue_time: datetime | None = None
    if isinstance(payload.get("forecast_issue_time"), str):
        forecast_issue_time = _parse_optional_iso(payload["forecast_issue_time"], tz=location_tz)

    # 1. Normalize current weather
    current_obs: WeatherObservation | None = None
    current_block = payload.get("current")
    current_units = payload.get("current_units") or {}
    if isinstance(current_block, dict):
        temp_unit = str(current_units.get("temperature_2m", "°C"))
        app_unit = str(current_units.get("apparent_temperature", temp_unit))
        wind_unit = str(current_units.get("wind_speed_10m", "km/h"))
        hum_unit = str(current_units.get("relative_humidity_2m", "%"))

        obs_time: datetime | None = None
        if isinstance(current_block.get("time"), str):
            try:
                obs_time = parse_iso_datetime(
                    current_block["time"], default_tz=location_tz
                ).astimezone(location_tz)
            except DataNormalizationError as exc:
                warnings.append(
                    EngineWarning(
                        code="INVALID_WEATHER_TIMESTAMP",
                        message=str(exc),
                        severity="warning",
                        field="current.time",
                    )
                )

        try:
            temp_c = to_celsius(
                current_block.get("temperature_2m"),
                unit=temp_unit,
                field_name="current.temperature_2m",
            )
            app_c = to_celsius(
                current_block.get("apparent_temperature"),
                unit=app_unit,
                field_name="current.apparent_temperature",
            )
            humidity = validate_humidity(
                current_block.get("relative_humidity_2m"),
                unit=hum_unit,
                field_name="current.relative_humidity_2m",
            )
            wind_kmh = to_kmh(
                current_block.get("wind_speed_10m"),
                unit=wind_unit,
                field_name="current.wind_speed_10m",
            )
        except DataNormalizationError as exc:
            warnings.append(
                EngineWarning(
                    code="INVALID_CURRENT_WEATHER",
                    message=exc.message,
                    severity="warning",
                    field="current",
                )
            )
            temp_c = app_c = humidity = wind_kmh = None

        wcode = _parse_int_or_none(current_block.get("weather_code"))
        if any(v is not None for v in (temp_c, app_c, humidity, wind_kmh)) or obs_time is not None:
            current_obs = WeatherObservation(
                temperature_c=temp_c,
                apparent_temperature_c=app_c,
                humidity_percent=humidity,
                wind_speed_kmh=wind_kmh,
                weather_code=wcode,
                description=wmo_code_description(wcode),
                observed_at=obs_time,
                observation_type=raw.observation_type,
                provider_id=raw.provider_id,
                retrieved_at=raw.retrieved_at,
            )

    # 2. Normalize hourly weather forecast
    hourly_points: list[HourlyWeatherPoint] = []
    cadence_minutes: int | None = 60
    hourly_block = payload.get("hourly")
    hourly_units = payload.get("hourly_units") or {}
    if isinstance(hourly_block, dict) and isinstance(hourly_block.get("time"), list):
        times = [str(t) for t in hourly_block["time"]]
        alignment = align_time_series(
            times,
            location_tz=location_tz,
            expected_cadence_minutes=60,
            series_name="weather.hourly",
        )
        warnings.extend(alignment.warnings)
        cadence_minutes = alignment.detected_cadence_minutes

        h_temp_unit = str(hourly_units.get("temperature_2m", "°C"))
        h_app_unit = str(hourly_units.get("apparent_temperature", h_temp_unit))
        h_wind_unit = str(hourly_units.get("wind_speed_10m", "km/h"))
        h_hum_unit = str(hourly_units.get("relative_humidity_2m", "%"))

        indices = {e.timestamp: e.source_index for e in alignment.entries}

        def metric(key: str, index: int | None, unit: str, maximum: float) -> float | None:
            if index is None or hourly_units.get(key) != unit:
                return None
            value = _safe_series_get(hourly_block.get(key), index)
            if type(value) in (float, int) and 0 <= value <= maximum:
                return float(value)
            return None

        for entry, interval_end in list(
            zip(alignment.entries, alignment.interval_ends, strict=True)
        )[:max_hourly_points]:
            idx = entry.source_index
            try:
                t_c = to_celsius(
                    _safe_series_get(hourly_block.get("temperature_2m"), idx),
                    unit=h_temp_unit,
                    field_name=f"hourly.temperature_2m[{idx}]",
                )
                a_c = to_celsius(
                    _safe_series_get(hourly_block.get("apparent_temperature"), idx),
                    unit=h_app_unit,
                    field_name=f"hourly.apparent_temperature[{idx}]",
                )
                hum = validate_humidity(
                    _safe_series_get(hourly_block.get("relative_humidity_2m"), idx),
                    unit=h_hum_unit,
                    field_name=f"hourly.relative_humidity_2m[{idx}]",
                )
                wnd = to_kmh(
                    _safe_series_get(hourly_block.get("wind_speed_10m"), idx),
                    unit=h_wind_unit,
                    field_name=f"hourly.wind_speed_10m[{idx}]",
                )
            except DataNormalizationError as exc:
                warnings.append(
                    EngineWarning(
                        code="INVALID_HOURLY_WEATHER_VALUE",
                        message=exc.message,
                        severity="warning",
                        field=f"weather.hourly[{idx}]",
                    )
                )
                continue

            wcode = _parse_int_or_none(_safe_series_get(hourly_block.get("weather_code"), idx))
            # Interval aggregates end at the provider timestamp. Never bridge missing hours.
            end_idx = indices.get(entry.timestamp + timedelta(hours=1))
            seconds = metric("sunshine_duration", end_idx, "s", 3600)
            hourly_points.append(
                HourlyWeatherPoint(
                    valid_at=entry.timestamp,
                    interval_end=interval_end,
                    sunshine_minutes=seconds / 60 if seconds is not None else None,
                    cloud_percent=metric("cloud_cover", idx, "%", 100),
                    uv=metric("uv_index", end_idx, "", 100),
                    direct_wm2=metric("direct_radiation", end_idx, "W/m²", 2000),
                    precipitation_percent=metric("precipitation_probability", end_idx, "%", 100),
                    temperature_c=t_c,
                    apparent_temperature_c=a_c,
                    humidity_percent=hum,
                    wind_speed_kmh=wnd,
                    weather_code=wcode,
                    description=wmo_code_description(wcode),
                )
            )

    # 3. Normalize daily weather forecast
    daily_points: list[DailyWeatherPoint] = []
    daily_block = payload.get("daily")
    daily_units = payload.get("daily_units") or {}
    if isinstance(daily_block, dict) and isinstance(daily_block.get("time"), list):
        d_min_unit = str(daily_units.get("temperature_2m_min", "°C"))
        d_max_unit = str(daily_units.get("temperature_2m_max", d_min_unit))
        for idx, raw_date in enumerate(daily_block["time"]):
            date_str = str(raw_date).strip()
            try:
                day_dt = parse_iso_datetime(
                    f"{date_str}T00:00:00", default_tz=location_tz
                ).astimezone(location_tz)
                t_min = to_celsius(
                    _safe_series_get(daily_block.get("temperature_2m_min"), idx),
                    unit=d_min_unit,
                    field_name=f"daily.temperature_2m_min[{idx}]",
                )
                t_max = to_celsius(
                    _safe_series_get(daily_block.get("temperature_2m_max"), idx),
                    unit=d_max_unit,
                    field_name=f"daily.temperature_2m_max[{idx}]",
                )
                app_min = to_celsius(
                    _safe_series_get(daily_block.get("apparent_temperature_min"), idx),
                    unit=d_min_unit,
                    field_name=f"daily.apparent_temperature_min[{idx}]",
                )
                app_max = to_celsius(
                    _safe_series_get(daily_block.get("apparent_temperature_max"), idx),
                    unit=d_max_unit,
                    field_name=f"daily.apparent_temperature_max[{idx}]",
                )
            except DataNormalizationError as exc:
                warnings.append(
                    EngineWarning(
                        code="INVALID_DAILY_WEATHER_ENTRY",
                        message=exc.message,
                        severity="warning",
                        field=f"weather.daily[{idx}]",
                    )
                )
                continue

            wcode = _parse_int_or_none(_safe_series_get(daily_block.get("weather_code"), idx))
            sunrise = _parse_optional_iso(
                _safe_series_get(daily_block.get("sunrise"), idx), tz=location_tz
            )
            sunset = _parse_optional_iso(
                _safe_series_get(daily_block.get("sunset"), idx), tz=location_tz
            )
            daily_points.append(
                DailyWeatherPoint(
                    date=date_str,
                    valid_at=day_dt,
                    temp_min_c=t_min,
                    temp_max_c=t_max,
                    apparent_temp_min_c=app_min,
                    apparent_temp_max_c=app_max,
                    weather_code=wcode,
                    description=wmo_code_description(wcode),
                    sunrise=sunrise,
                    sunset=sunset,
                )
            )

    return NormalizedWeatherBundle(
        current=current_obs,
        hourly=hourly_points,
        daily=daily_points,
        forecast_issue_time=forecast_issue_time,
        cadence_minutes=cadence_minutes,
        warnings=warnings,
    )
