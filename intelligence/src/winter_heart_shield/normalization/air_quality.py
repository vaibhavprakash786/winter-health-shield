"""Normalize raw air-quality payloads preserving exact AQI scale and missing values."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from winter_heart_shield.exceptions import DataNormalizationError, UnsupportedAQIScaleError
from winter_heart_shield.models.air_quality import (
    AirQualityObservation,
    AQIScale,
    DailyAirQualitySummary,
    HourlyAirQualityPoint,
    PollutantConcentrations,
    classify_aqi,
)
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.response import EngineWarning
from winter_heart_shield.normalization.timestamps import align_time_series
from winter_heart_shield.normalization.units import (
    parse_aqi_scale,
    validate_aqi_value,
    validate_pollutant_ugm3,
)
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.utils.time_utils import parse_iso_datetime, resolve_zoneinfo


@dataclass(frozen=True, slots=True)
class NormalizedAirQualityBundle:
    """Normalized air-quality observation, hourly series, derived daily summary, and warnings."""

    current: AirQualityObservation | None
    hourly: list[HourlyAirQualityPoint]
    daily: list[DailyAirQualitySummary]
    forecast_issue_time: datetime | None
    cadence_minutes: int | None
    warnings: list[EngineWarning]


def _safe_series_get(series: Any, index: int) -> Any:
    if not isinstance(series, list) or index >= len(series):
        return None
    return series[index]


def _detect_aqi_field_and_scale(
    block: dict[str, Any],
    *,
    explicit_scale: str | None = None,
) -> tuple[str | None, AQIScale]:
    """Identify the AQI field and scale without ever mislabeling US AQI as Indian AQI."""
    if explicit_scale:
        scale = parse_aqi_scale(explicit_scale)
        if "india_aqi" in block:
            return "india_aqi", scale
        if "us_aqi" in block:
            return "us_aqi", scale
        if "aqi" in block:
            return "aqi", scale
        return None, scale

    if "us_aqi" in block:
        return "us_aqi", AQIScale.US_AQI
    if "india_aqi" in block:
        return "india_aqi", AQIScale.INDIA_NATIONAL_AQI
    if "aqi" in block:
        # Unqualified 'aqi' without explicit scale must stay UNKNOWN rather than guessing India/US
        return "aqi", AQIScale.UNKNOWN
    return None, AQIScale.UNKNOWN


def _extract_pollutants_from_dict(
    block: dict[str, Any],
    units: dict[str, Any],
    *,
    index: int | None = None,
) -> PollutantConcentrations:
    def get_val(key: str) -> Any:
        val = block.get(key)
        return _safe_series_get(val, index) if index is not None else val

    return PollutantConcentrations(
        pm25=validate_pollutant_ugm3(
            get_val("pm2_5"), unit=str(units.get("pm2_5", "µg/m³")), field_name="pm2_5"
        ),
        pm10=validate_pollutant_ugm3(
            get_val("pm10"), unit=str(units.get("pm10", "µg/m³")), field_name="pm10"
        ),
        carbon_monoxide=validate_pollutant_ugm3(
            get_val("carbon_monoxide"),
            unit=str(units.get("carbon_monoxide", "µg/m³")),
            field_name="carbon_monoxide",
        ),
        nitrogen_dioxide=validate_pollutant_ugm3(
            get_val("nitrogen_dioxide"),
            unit=str(units.get("nitrogen_dioxide", "µg/m³")),
            field_name="nitrogen_dioxide",
        ),
        sulphur_dioxide=validate_pollutant_ugm3(
            get_val("sulphur_dioxide"),
            unit=str(units.get("sulphur_dioxide", "µg/m³")),
            field_name="sulphur_dioxide",
        ),
        ozone=validate_pollutant_ugm3(
            get_val("ozone"), unit=str(units.get("ozone", "µg/m³")), field_name="ozone"
        ),
    )


def _derive_daily_summaries(
    hourly: list[HourlyAirQualityPoint],
    *,
    location_tz: ZoneInfo,
    min_complete_samples: int = 16,
) -> list[DailyAirQualitySummary]:
    """Derive daily peak AQI and mean PM2.5 summaries from hourly data.

    Clearly flagged as derived (isDerived=True, aggregationMethod='hourly_max'),
    never claiming to be an official regulatory 24-hour AQI bulletin.
    """
    by_day: dict[str, list[HourlyAirQualityPoint]] = defaultdict(list)
    for point in hourly:
        local_day = point.valid_at.astimezone(location_tz).strftime("%Y-%m-%d")
        by_day[local_day].append(point)

    summaries: list[DailyAirQualitySummary] = []
    for day_str in sorted(by_day):
        points = by_day[day_str]
        aqi_values = [p.aqi for p in points if p.aqi is not None]
        pm25_values = [p.pollutants.pm25 for p in points if p.pollutants.pm25 is not None]
        scales = {p.scale for p in points if p.aqi is not None and p.scale != AQIScale.UNKNOWN}
        scale = next(iter(scales)) if len(scales) == 1 else AQIScale.UNKNOWN
        max_aqi = max(aqi_values) if aqi_values else None
        mean_pm25 = round(sum(pm25_values) / len(pm25_values), 2) if pm25_values else None
        day_midnight = parse_iso_datetime(f"{day_str}T00:00:00", default_tz=location_tz).astimezone(
            location_tz
        )
        summaries.append(
            DailyAirQualitySummary(
                date=day_str,
                valid_at=day_midnight,
                max_aqi=max_aqi,
                mean_pm25=mean_pm25,
                scale=scale,
                category=classify_aqi(max_aqi, scale),
                is_derived=True,
                aggregation_method="hourly_max",
                sample_count=len(aqi_values),
                expected_samples=24,
                is_complete=len(aqi_values) >= min_complete_samples,
            )
        )
    return summaries


def normalize_air_quality_payload(
    raw: RawProviderPayload,
    location: ResolvedLocation,
    *,
    max_hourly_points: int = 120,
) -> NormalizedAirQualityBundle:
    """Convert raw Open-Meteo or fixture air-quality JSON into strict internal models."""
    payload = raw.payload
    location_tz = resolve_zoneinfo(location.timezone)
    warnings: list[EngineWarning] = []
    explicit_scale = payload.get("aqi_scale")
    scale_override = str(explicit_scale) if explicit_scale is not None else None

    forecast_issue_time: datetime | None = None
    if isinstance(payload.get("forecast_issue_time"), str):
        try:
            forecast_issue_time = parse_iso_datetime(
                payload["forecast_issue_time"], default_tz=location_tz
            ).astimezone(location_tz)
        except DataNormalizationError:
            forecast_issue_time = None

    # 1. Normalize current air quality
    current_obs: AirQualityObservation | None = None
    current_block = payload.get("current")
    current_units = payload.get("current_units") or {}
    if isinstance(current_block, dict):
        obs_time: datetime | None = None
        if isinstance(current_block.get("time"), str):
            try:
                obs_time = parse_iso_datetime(
                    current_block["time"], default_tz=location_tz
                ).astimezone(location_tz)
            except DataNormalizationError as exc:
                warnings.append(
                    EngineWarning(
                        code="INVALID_AQI_TIMESTAMP",
                        message=exc.message,
                        severity="warning",
                        field="airQuality.current.time",
                    )
                )

        try:
            aqi_key, scale = _detect_aqi_field_and_scale(
                current_block, explicit_scale=scale_override
            )
            aqi_val = validate_aqi_value(current_block.get(aqi_key)) if aqi_key else None
            pollutants = _extract_pollutants_from_dict(current_block, current_units)
        except (DataNormalizationError, UnsupportedAQIScaleError) as exc:
            warnings.append(
                EngineWarning(
                    code=exc.error_code,
                    message=exc.message,
                    severity="warning",
                    field="airQuality.current",
                )
            )
            aqi_val = None
            scale = AQIScale.UNKNOWN
            pollutants = PollutantConcentrations()

        if aqi_val is not None or any(
            getattr(pollutants, f) is not None
            for f in (
                "pm25",
                "pm10",
                "carbon_monoxide",
                "nitrogen_dioxide",
                "sulphur_dioxide",
                "ozone",
            )
        ):
            current_obs = AirQualityObservation(
                aqi=aqi_val,
                scale=scale,
                category=classify_aqi(aqi_val, scale),
                pollutants=pollutants,
                observed_at=obs_time,
                observation_type=raw.observation_type,
                provider_id=raw.provider_id,
                domain=raw.domain,
                retrieved_at=raw.retrieved_at,
            )

    # 2. Normalize hourly air quality forecast
    hourly_points: list[HourlyAirQualityPoint] = []
    cadence_minutes: int | None = 60
    hourly_block = payload.get("hourly")
    hourly_units = payload.get("hourly_units") or {}
    if isinstance(hourly_block, dict) and isinstance(hourly_block.get("time"), list):
        times = [str(t) for t in hourly_block["time"]]
        alignment = align_time_series(
            times,
            location_tz=location_tz,
            expected_cadence_minutes=60,
            series_name="airQuality.hourly",
        )
        warnings.extend(alignment.warnings)
        cadence_minutes = alignment.detected_cadence_minutes

        try:
            aqi_key, hourly_scale = _detect_aqi_field_and_scale(
                hourly_block, explicit_scale=scale_override
            )
        except UnsupportedAQIScaleError as exc:
            warnings.append(
                EngineWarning(
                    code=exc.error_code,
                    message=exc.message,
                    severity="warning",
                    field="airQuality.hourly",
                )
            )
            aqi_key, hourly_scale = None, AQIScale.UNKNOWN

        for entry, interval_end in list(
            zip(alignment.entries, alignment.interval_ends, strict=True)
        )[:max_hourly_points]:
            idx = entry.source_index
            try:
                aqi_val = (
                    validate_aqi_value(_safe_series_get(hourly_block.get(aqi_key), idx))
                    if aqi_key
                    else None
                )
                pollutants = _extract_pollutants_from_dict(hourly_block, hourly_units, index=idx)
            except DataNormalizationError as exc:
                warnings.append(
                    EngineWarning(
                        code="INVALID_HOURLY_AQI_VALUE",
                        message=exc.message,
                        severity="warning",
                        field=f"airQuality.hourly[{idx}]",
                    )
                )
                continue

            hourly_points.append(
                HourlyAirQualityPoint(
                    valid_at=entry.timestamp,
                    interval_end=interval_end,
                    aqi=aqi_val,
                    scale=hourly_scale,
                    category=classify_aqi(aqi_val, hourly_scale),
                    pollutants=pollutants,
                )
            )

    daily_summaries = _derive_daily_summaries(hourly_points, location_tz=location_tz)
    return NormalizedAirQualityBundle(
        current=current_obs,
        hourly=hourly_points,
        daily=daily_summaries,
        forecast_issue_time=forecast_issue_time,
        cadence_minutes=cadence_minutes,
        warnings=warnings,
    )
