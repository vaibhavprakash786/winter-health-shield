"""Freshness and data-quality evaluation policies."""

from __future__ import annotations

from datetime import UTC, datetime

from winter_heart_shield.config import Settings
from winter_heart_shield.models.air_quality import AirQualityObservation
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.response import (
    DataQualityStatus,
    DataQualitySummary,
    EngineWarning,
)
from winter_heart_shield.models.weather import WeatherObservation


def _evaluate_observation_freshness(
    *,
    observed_at: datetime | None,
    has_values: bool,
    now_utc: datetime,
    max_age_s: int,
    max_future_skew_s: int,
    label: str,
    warnings: list[EngineWarning],
) -> tuple[DataQualityStatus, int | None]:
    if not has_values:
        return DataQualityStatus.MISSING, None
    if observed_at is None:
        warnings.append(
            EngineWarning(
                code=f"{label.upper()}_MISSING_TIMESTAMP",
                message=f"{label} observation lacks a valid timestamp.",
                severity="warning",
                field=label,
            )
        )
        return DataQualityStatus.INVALID, None

    age_s = int((now_utc - observed_at.astimezone(UTC)).total_seconds())
    if age_s < -max_future_skew_s:
        warnings.append(
            EngineWarning(
                code=f"{label.upper()}_FUTURE_TIMESTAMP",
                message=(
                    f"{label} observation timestamp {observed_at.isoformat()} is unexpectedly "
                    "in the future relative to evaluation clock."
                ),
                severity="warning",
                field=f"{label}.observedAt",
            )
        )
        return DataQualityStatus.INVALID, age_s

    bounded_age = max(0, age_s)
    if bounded_age > max_age_s:
        warnings.append(
            EngineWarning(
                code=f"{label.upper()}_STALE",
                message=(
                    f"{label} observation is stale ({bounded_age}s old; max allowed {max_age_s}s)."
                ),
                severity="warning",
                field=f"{label}.observedAt",
            )
        )
        return DataQualityStatus.STALE, bounded_age

    return DataQualityStatus.FRESH, bounded_age


def evaluate_data_quality(
    *,
    weather: WeatherObservation | None,
    air_quality: AirQualityObservation | None,
    forecast: NormalizedForecast | None,
    now: datetime,
    settings: Settings,
    weather_failed: bool = False,
    air_quality_failed: bool = False,
) -> tuple[DataQualitySummary, list[EngineWarning]]:
    """Classify weather, air quality, forecast, and overall quality honestly."""
    now_utc = now.astimezone(UTC)
    warnings: list[EngineWarning] = []
    details: list[str] = []

    if weather_failed:
        weather_status = DataQualityStatus.UNAVAILABLE
        weather_age: int | None = None
        details.append("Weather provider unavailable.")
    elif weather is None:
        weather_status = DataQualityStatus.MISSING
        weather_age = None
        details.append("Weather observation missing.")
    else:
        has_wx_values = any(
            v is not None
            for v in (
                weather.temperature_c,
                weather.apparent_temperature_c,
                weather.humidity_percent,
                weather.wind_speed_kmh,
            )
        )
        weather_status, weather_age = _evaluate_observation_freshness(
            observed_at=weather.observed_at,
            has_values=has_wx_values,
            now_utc=now_utc,
            max_age_s=settings.weather_freshness_max_age_s,
            max_future_skew_s=settings.max_future_observation_skew_s,
            label="weather",
            warnings=warnings,
        )

    if air_quality_failed:
        aq_status = DataQualityStatus.UNAVAILABLE
        aq_age: int | None = None
        details.append("Air-quality provider unavailable.")
    elif air_quality is None:
        aq_status = DataQualityStatus.MISSING
        aq_age = None
        details.append("Air-quality observation missing.")
    else:
        has_aq_values = air_quality.aqi is not None or air_quality.pollutants.pm25 is not None
        aq_status, aq_age = _evaluate_observation_freshness(
            observed_at=air_quality.observed_at,
            has_values=has_aq_values,
            now_utc=now_utc,
            max_age_s=settings.air_quality_freshness_max_age_s,
            max_future_skew_s=settings.max_future_observation_skew_s,
            label="airQuality",
            warnings=warnings,
        )

    # Forecast quality evaluation
    forecast_status = DataQualityStatus.MISSING
    if forecast is not None:
        wx_slots = forecast.weather_hourly
        aq_slots = forecast.air_quality_hourly
        has_future_wx = any(
            (pt.interval_end or pt.valid_at).astimezone(UTC) > now_utc for pt in wx_slots
        )
        has_future_aq = any(
            (pt.interval_end or pt.valid_at).astimezone(UTC) > now_utc for pt in aq_slots
        )

        # Check explicit forecast issue time freshness if provided
        issue_stale = False
        for issue_label, issue_dt in (
            ("weather", forecast.weather_issue_time),
            ("airQuality", forecast.air_quality_issue_time),
        ):
            if issue_dt is not None:
                issue_age = (now_utc - issue_dt.astimezone(UTC)).total_seconds()
                if issue_age > settings.forecast_freshness_max_age_s:
                    issue_stale = True
                    warnings.append(
                        EngineWarning(
                            code="FORECAST_ISSUE_STALE",
                            message=(
                                f"{issue_label} forecast issue time is stale "
                                f"({int(issue_age)}s old)."
                            ),
                            severity="warning",
                            field="forecast",
                        )
                    )

        if not wx_slots and not aq_slots:
            forecast_status = DataQualityStatus.MISSING
            details.append("No hourly forecast slots available.")
        elif issue_stale or (not has_future_wx and not has_future_aq):
            forecast_status = DataQualityStatus.STALE
            details.append("Forecast horizon has expired or issue time is stale.")
            warnings.append(
                EngineWarning(
                    code="FORECAST_EXPIRED_OR_STALE",
                    message="Forecast contains no future intervals relative to current clock.",
                    severity="warning",
                    field="forecast",
                )
            )
        elif has_future_wx and has_future_aq:
            forecast_status = DataQualityStatus.FRESH
        else:
            forecast_status = DataQualityStatus.PARTIAL
            details.append("Forecast covers only one environmental domain (partial coverage).")
    else:
        details.append("Forecast missing.")

    statuses = {weather_status, aq_status, forecast_status}
    if statuses == {DataQualityStatus.FRESH}:
        overall = DataQualityStatus.FRESH
    elif DataQualityStatus.INVALID in statuses:
        overall = DataQualityStatus.INVALID
    elif statuses <= {DataQualityStatus.MISSING, DataQualityStatus.UNAVAILABLE}:
        overall = (
            DataQualityStatus.UNAVAILABLE
            if DataQualityStatus.UNAVAILABLE in statuses
            else DataQualityStatus.MISSING
        )
    elif DataQualityStatus.STALE in statuses and DataQualityStatus.FRESH not in statuses:
        overall = DataQualityStatus.STALE
    else:
        overall = DataQualityStatus.PARTIAL

    summary = DataQualitySummary(
        weather=weather_status,
        air_quality=aq_status,
        forecast=forecast_status,
        overall=overall,
        weather_age_seconds=weather_age,
        air_quality_age_seconds=aq_age,
        details=details,
    )
    return summary, warnings
