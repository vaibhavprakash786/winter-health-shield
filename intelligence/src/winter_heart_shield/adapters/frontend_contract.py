"""Adapter translating canonical AnalysisResult to frontend/src/api/dashboard.ts."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from winter_heart_shield.models.advisory import AdvisoryPriority
from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.response import AnalysisResult, DataQualityStatus
from winter_heart_shield.utils.time_utils import format_iso

_PRIORITY_TO_FRONTEND_LEVEL: dict[AdvisoryPriority, str] = {
    AdvisoryPriority.ROUTINE: "Routine awareness",
    AdvisoryPriority.CAUTION: "Environmental caution",
    AdvisoryPriority.ELEVATED: "Elevated environmental concern",
}

_SCALE_TO_FRONTEND_LABEL: dict[AQIScale, str] = {
    AQIScale.INDIA_NATIONAL_AQI: "India National AQI",
    AQIScale.US_AQI: "US AQI",
    AQIScale.UNKNOWN: "Unknown AQI Scale",
}


def _map_freshness(status: DataQualityStatus) -> str:
    if status == DataQualityStatus.FRESH:
        return "recent"
    if status == DataQualityStatus.STALE:
        return "stale"
    return "missing"


def to_frontend_dashboard(
    result: AnalysisResult,
    *,
    activity: str = "No preference",
) -> dict[str, Any]:
    """Convert AnalysisResult into a Stage-5-compatible DashboardResponse dict.

    Preserves AQI scale honesty: US_AQI is emitted as 'US AQI' and never
    relabeled as 'India National AQI'.
    """
    tz = ZoneInfo(result.location.timezone)
    source_names = ", ".join(dict.fromkeys(s.name for s in result.sources)) or "Winter Heart Shield"
    if result.mode.value == "demo":
        source_names = f"{source_names} (simulated)"

    # Stage 5 EnvironmentalPanel requires overall recent freshness when all domains are fresh
    overall_freshness = _map_freshness(result.data_quality.overall)
    if (
        result.data_quality.weather == DataQualityStatus.STALE
        or result.data_quality.air_quality == DataQualityStatus.STALE
        or result.data_quality.forecast == DataQualityStatus.STALE
    ):
        overall_freshness = "stale"

    payload: dict[str, Any] = {
        "meta": {
            "source": source_names,
            "city": result.location.city,
            "clock": format_iso(result.generated_at, tz),
            "freshness": overall_freshness,
        }
    }

    wx = result.current.weather
    if wx is not None and wx.temperature_c is not None and wx.observed_at is not None:
        payload["weather"] = {
            "temperatureC": wx.temperature_c,
            "observedAt": format_iso(wx.observed_at, tz),
            "feelsLike": (
                wx.apparent_temperature_c
                if wx.apparent_temperature_c is not None
                else wx.temperature_c
            ),
            "description": wx.description or "Conditions observed",
            "wind": wx.wind_speed_kmh if wx.wind_speed_kmh is not None else 0.0,
            "humidity": wx.humidity_percent if wx.humidity_percent is not None else 0.0,
        }

    aq = result.current.air_quality
    if aq is not None and aq.aqi is not None and aq.observed_at is not None:
        air_dict: dict[str, Any] = {
            "aqi": aq.aqi,
            "scale": _SCALE_TO_FRONTEND_LABEL[aq.scale],
            "observedAt": format_iso(aq.observed_at, tz),
        }
        if aq.pollutants.pm25 is not None:
            air_dict["pm25"] = aq.pollutants.pm25
        payload["air"] = air_dict

    # Group hourly weather by local calendar date for ForecastExplorer
    hourly_by_date: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for pt in result.forecast.hourly_weather:
        if pt.temperature_c is None:
            continue
        local_dt = pt.valid_at.astimezone(tz)
        entry: dict[str, Any] = {
            "at": format_iso(local_dt, tz),
            "temperatureC": pt.temperature_c,
        }
        if pt.apparent_temperature_c is not None:
            entry["feelsLike"] = pt.apparent_temperature_c
        hourly_by_date[local_dt.strftime("%Y-%m-%d")].append(entry)

    daily_aq_by_date = {d.date: d for d in result.forecast.daily_air_quality}
    forecast_entries: list[dict[str, Any]] = []
    for day in result.forecast.daily_weather:
        if day.temp_min_c is None:
            continue
        midnight_dt = datetime.fromisoformat(f"{day.date}T00:00:00").replace(tzinfo=tz)
        day_obj: dict[str, Any] = {
            "at": format_iso(midnight_dt, tz),
            "date": midnight_dt.strftime("%d %b").lstrip("0"),
            "lowC": day.temp_min_c,
        }
        if day.temp_max_c is not None:
            day_obj["highC"] = day.temp_max_c
        if day.description is not None:
            day_obj["description"] = day.description
        if day.date in hourly_by_date:
            day_obj["hourly"] = hourly_by_date[day.date]
        aq_day = daily_aq_by_date.get(day.date)
        if aq_day is not None and aq_day.max_aqi is not None:
            aq_entry: dict[str, Any] = {
                "aqi": aq_day.max_aqi,
                "scale": _SCALE_TO_FRONTEND_LABEL[aq_day.scale],
            }
            if aq_day.mean_pm25 is not None:
                aq_entry["pm25"] = aq_day.mean_pm25
            day_obj["air"] = aq_entry
        forecast_entries.append(day_obj)

    if forecast_entries:
        payload["forecast"] = forecast_entries

    if result.forecast.weather_issue_time is not None:
        payload["forecastIssued"] = format_iso(result.forecast.weather_issue_time, tz)

    primary = result.advisories.primary
    if primary is not None:
        payload["coldSpell"] = primary.cold_spell
        payload["advisory"] = {
            "id": primary.id,
            "level": _PRIORITY_TO_FRONTEND_LEVEL[primary.priority],
            "title": primary.title,
            "explanation": primary.reason,
            "issued": format_iso(primary.issued_at, tz),
            "start": format_iso(primary.window_start, tz),
            "end": format_iso(primary.window_end, tz),
            "factors": primary.factors,
            "activity": activity,
            "precautions": [{"icon": p.icon, "text": p.text} for p in primary.precautions],
        }

    if result.compatibility_notices:
        payload["compatibilityNotices"] = list(result.compatibility_notices)

    return payload
