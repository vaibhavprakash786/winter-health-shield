"""Deterministic identifiers and WMO weather code descriptions."""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime

WMO_WEATHER_DESCRIPTIONS: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


def wmo_code_description(code: int | None) -> str | None:
    """Map WMO 4677 weather interpretation code to human-readable text."""
    if code is None:
        return None
    return WMO_WEATHER_DESCRIPTIONS.get(code, f"Weather code {code}")


def deterministic_advisory_id(
    *,
    location_key: str,
    rule_id: str,
    rule_version: str,
    window_start: datetime,
    window_end: datetime,
) -> str:
    """Generate a stable, PII-free advisory ID for downstream alert deduplication.

    If a forecast revision shifts window_start or window_end, the identifier
    changes intentionally so downstream schedulers can treat the revised window
    as a new bulletin rather than suppressing an updated onset time.
    """
    start_utc = window_start.astimezone(UTC).replace(microsecond=0).isoformat()
    end_utc = window_end.astimezone(UTC).replace(microsecond=0).isoformat()
    canonical = f"{location_key.lower()}|{rule_id}|{rule_version}|{start_utc}|{end_utc}"
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]
    return f"adv_{digest}"
