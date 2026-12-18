"""Deterministic offline scenario builders running through the live pipeline."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from winter_heart_shield.exceptions import (
    InvalidProviderResponseError,
    ProviderRateLimitError,
    ProviderTimeoutError,
)
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.providers.base import RawProviderPayload

DEFAULT_DEMO_CLOCK = "2026-12-18T19:00:00+05:30"

SCENARIO_ALIASES: dict[str, str] = {
    "routine": "normal",
    "cold": "upcoming_cold",
    "pollution": "high_pollution",
    "combined": "combined_cold_pollution",
    "missing": "missing_weather",
    "stale": "stale_weather",
    "failed": "provider_timeout",
}

SCENARIO_DESCRIPTIONS: dict[str, str] = {
    "normal": "Mild winter conditions in Patna with normal US AQI (no triggers).",
    "upcoming_cold": "Mild evening followed by an upcoming cold spell tomorrow morning.",
    "high_pollution": "Normal winter temperatures with elevated US AQI ahead.",
    "combined_cold_pollution": "Upcoming cold spell coinciding with elevated air pollution.",
    "currently_active_cold": "Cold spell currently active at evaluation time and continuing ahead.",
    "rapid_temperature_drop": "Sharp >=6°C drop within 6 hours reaching cool winter temperatures.",
    "multiple_forecast_windows": (
        "Two separated upcoming cold windows with mild daytime hours between."
    ),
    "missing_weather": "Weather data missing while air-quality data remains available.",
    "missing_aqi": "Weather data available while air-quality data is missing (partial coverage).",
    "stale_weather": "Outdated weather observation (>1 hour old) with fresh air quality.",
    "stale_aqi": "Fresh weather with outdated air-quality observation (>90 minutes old).",
    "expired_forecast": "Only elapsed forecast intervals exist relative to clock.",
    "partial_forecast": "Forecast missing intermediate hours (gap prevents bridging windows).",
    "provider_timeout": "Simulates upstream ProviderTimeoutError without fabricating conditions.",
    "provider_rate_limited": "Simulates upstream ProviderRateLimitError (HTTP 429).",
    "invalid_provider_response": (
        "Simulates malformed upstream payload (InvalidProviderResponseError)."
    ),
    "no_forecast": "Current observations exist, but hourly/daily forecast arrays are absent.",
    "eleven_hour_advance_warning": (
        "Patna 19:00 IST anchor detecting a 06:00 IST cold window next day (11h / 660 min)."
    ),
}


@dataclass(frozen=True, slots=True)
class DemoScenarioBundle:
    """Raw provider payloads (or simulated failure) for deterministic demo execution."""

    canonical_name: str
    clock: datetime
    location: ResolvedLocation
    weather_raw: RawProviderPayload | None
    air_quality_raw: RawProviderPayload | None
    simulated_error: Exception | None = None


def resolve_scenario_name(name: str) -> str:
    """Map frontend aliases or canonical scenario names to canonical key."""
    key = name.strip().lower().replace("-", "_")
    canonical = SCENARIO_ALIASES.get(key, key)
    if canonical not in SCENARIO_DESCRIPTIONS:
        supported = ", ".join(sorted(SCENARIO_DESCRIPTIONS))
        raise ValueError(f"Unknown demo scenario '{name}'. Supported: {supported}")
    return canonical


def patna_demo_location(city: str = "Patna") -> ResolvedLocation:
    """Return canonical Patna, Bihar, India coordinates without network geocoding."""
    return ResolvedLocation(
        city=city,
        state="Bihar",
        country_code="IN",
        country_name="India",
        latitude=25.59408,
        longitude=85.13563,
        timezone="Asia/Kolkata",
        canonical_name=f"{city}, Bihar, India",
        provider_location_id="1260086",
        resolution_source="demo_fixture",
    )


def _build_weather_raw(
    *,
    clock: datetime,
    observed_at: datetime,
    current_temp: float,
    current_apparent: float,
    current_humidity: float,
    current_wind: float,
    current_code: int,
    hourly_times: list[datetime],
    hourly_temps: list[float],
    hourly_apparents: list[float] | None = None,
    hourly_codes: list[int] | None = None,
    include_daily: bool = True,
) -> RawProviderPayload:
    apparents = hourly_apparents or [round(t - 1.5, 1) for t in hourly_temps]
    codes = hourly_codes or [45 if t <= 9.0 else 2 for t in hourly_temps]

    hourly_block: dict[str, Any] = {
        "time": [t.isoformat() for t in hourly_times],
        "temperature_2m": hourly_temps,
        "apparent_temperature": apparents,
        "relative_humidity_2m": [78 if t <= 9.0 else 60 for t in hourly_temps],
        "wind_speed_10m": [11.0 if t <= 9.0 else 6.0 for t in hourly_temps],
        "weather_code": codes,
    }

    daily_block: dict[str, Any] | None = None
    if include_daily and hourly_times:
        by_day: dict[str, list[float]] = {}
        for ts, temp in zip(hourly_times, hourly_temps, strict=True):
            day_key = ts.strftime("%Y-%m-%d")
            by_day.setdefault(day_key, []).append(temp)
        days = sorted(by_day)
        daily_block = {
            "time": days,
            "temperature_2m_min": [min(by_day[d]) for d in days],
            "temperature_2m_max": [max(by_day[d]) for d in days],
            "apparent_temperature_min": [round(min(by_day[d]) - 1.5, 1) for d in days],
            "apparent_temperature_max": [round(max(by_day[d]) - 0.5, 1) for d in days],
            "weather_code": [45 if min(by_day[d]) <= 9.0 else 2 for d in days],
            "sunrise": [f"{d}T06:28:00+05:30" for d in days],
            "sunset": [f"{d}T17:04:00+05:30" for d in days],
        }

    payload: dict[str, Any] = {
        "latitude": 25.59408,
        "longitude": 85.13563,
        "timezone": "Asia/Kolkata",
        "forecast_issue_time": clock.isoformat(),
        "current_units": {
            "temperature_2m": "°C",
            "apparent_temperature": "°C",
            "relative_humidity_2m": "%",
            "wind_speed_10m": "km/h",
        },
        "current": {
            "time": observed_at.isoformat(),
            "temperature_2m": current_temp,
            "apparent_temperature": current_apparent,
            "relative_humidity_2m": current_humidity,
            "wind_speed_10m": current_wind,
            "weather_code": current_code,
        },
        "hourly_units": {
            "temperature_2m": "°C",
            "apparent_temperature": "°C",
            "relative_humidity_2m": "%",
            "wind_speed_10m": "km/h",
        },
        "hourly": hourly_block,
    }
    if daily_block is not None:
        payload["daily_units"] = {
            "temperature_2m_min": "°C",
            "temperature_2m_max": "°C",
        }
        payload["daily"] = daily_block

    return RawProviderPayload(
        provider_id="open_meteo_forecast_demo",
        provider_name="Open-Meteo Weather Forecast API (Demo Fixture)",
        license="CC BY 4.0 (non-commercial)",
        attribution_url="https://open-meteo.com/en/docs",
        observation_type="simulated",
        payload=payload,
        retrieved_at=clock,
    )


def _build_air_quality_raw(
    *,
    clock: datetime,
    observed_at: datetime,
    current_aqi: int,
    current_pm25: float | None,
    hourly_times: list[datetime],
    hourly_aqis: list[int],
    hourly_pm25: list[float | None] | None = None,
) -> RawProviderPayload:
    pm25_series = hourly_pm25 or [round(a * 0.45, 1) for a in hourly_aqis]
    payload: dict[str, Any] = {
        "latitude": 25.59408,
        "longitude": 85.13563,
        "timezone": "Asia/Kolkata",
        "forecast_issue_time": clock.isoformat(),
        "current_units": {
            "us_aqi": "USAQI",
            "pm2_5": "µg/m³",
            "pm10": "µg/m³",
        },
        "current": {
            "time": observed_at.isoformat(),
            "us_aqi": current_aqi,
            "pm2_5": current_pm25,
            "pm10": round(current_pm25 * 1.6, 1) if current_pm25 is not None else None,
        },
        "hourly_units": {
            "us_aqi": "USAQI",
            "pm2_5": "µg/m³",
            "pm10": "µg/m³",
        },
        "hourly": {
            "time": [t.isoformat() for t in hourly_times],
            "us_aqi": hourly_aqis,
            "pm2_5": pm25_series,
            "pm10": [round(p * 1.6, 1) if p is not None else None for p in pm25_series],
        },
    }
    return RawProviderPayload(
        provider_id="open_meteo_air_quality_demo",
        provider_name="Open-Meteo Air Quality API (Demo Fixture)",
        license="CC BY 4.0 (non-commercial)",
        attribution_url="https://open-meteo.com/en/docs/air-quality-api",
        observation_type="simulated",
        payload=payload,
        retrieved_at=clock,
        domain="cams_global_simulated",
    )


def build_demo_scenario(
    scenario_name: str,
    *,
    city: str = "Patna",
    clock_override: datetime | None = None,
) -> DemoScenarioBundle:
    """Construct raw provider fixtures for any supported offline scenario."""
    canonical = resolve_scenario_name(scenario_name)
    tz = ZoneInfo("Asia/Kolkata")
    clock = (
        clock_override.astimezone(tz)
        if clock_override is not None
        else datetime.fromisoformat(DEFAULT_DEMO_CLOCK).astimezone(tz)
    )
    location = patna_demo_location(city=city)

    if canonical == "provider_timeout":
        return DemoScenarioBundle(
            canonical_name=canonical,
            clock=clock,
            location=location,
            weather_raw=None,
            air_quality_raw=None,
            simulated_error=ProviderTimeoutError(
                "Simulated upstream timeout while contacting Open-Meteo.",
                provider="open_meteo_forecast",
            ),
        )
    if canonical == "provider_rate_limited":
        return DemoScenarioBundle(
            canonical_name=canonical,
            clock=clock,
            location=location,
            weather_raw=None,
            air_quality_raw=None,
            simulated_error=ProviderRateLimitError(
                "Simulated HTTP 429 rate limit from Open-Meteo.",
                provider="open_meteo_forecast",
                retry_after_s=30.0,
            ),
        )
    if canonical == "invalid_provider_response":
        return DemoScenarioBundle(
            canonical_name=canonical,
            clock=clock,
            location=location,
            weather_raw=None,
            air_quality_raw=None,
            simulated_error=InvalidProviderResponseError(
                "Simulated malformed JSON payload from upstream provider.",
                provider="open_meteo_forecast",
                status_code=200,
            ),
        )

    base_hour = clock.replace(minute=0, second=0, microsecond=0)
    obs_recent = clock - timedelta(minutes=15)
    # 48 hourly slots starting at current hour (19:00 IST -> +47h)
    hours_48 = [base_hour + timedelta(hours=i) for i in range(48)]

    # Default mild series (16°C..22°C, US AQI 65..85)
    mild_temps = [round(17.0 - 2.0 * ((h.hour % 24) in {3, 4, 5, 6, 7}), 1) for h in hours_48]
    clear_aqis = [72 for _ in hours_48]

    if canonical == "normal":
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=17.0,
            current_apparent=16.5,
            current_humidity=58.0,
            current_wind=6.5,
            current_code=1,
            hourly_times=hours_48,
            hourly_temps=mild_temps,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=70,
            current_pm25=21.0,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical in {"upcoming_cold", "eleven_hour_advance_warning"}:
        # 19:00 -> 06:00 next day is index 11 (11 hours = 660 minutes lead time)
        temps = [16.0 if i < 11 else (7.5 if i <= 14 else 15.0) for i in range(48)]
        # Keep apparent temp aligned above cold threshold before index 11
        apparents = [15.5 if i < 11 else (5.5 if i <= 14 else 14.5) for i in range(48)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=16.5,
            current_apparent=16.0,
            current_humidity=64.0,
            current_wind=7.0,
            current_code=2,
            hourly_times=hours_48,
            hourly_temps=temps,
            hourly_apparents=apparents,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=68,
            current_pm25=19.5,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "high_pollution":
        aqis = [95 if i < 4 else (188 if i <= 10 else 88) for i in range(48)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=16.0,
            current_apparent=15.5,
            current_humidity=62.0,
            current_wind=5.0,
            current_code=2,
            hourly_times=hours_48,
            hourly_temps=mild_temps,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=125,
            current_pm25=45.0,
            hourly_times=hours_48,
            hourly_aqis=aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "combined_cold_pollution":
        temps = [14.5 if i < 11 else (4.0 if i <= 16 else 14.0) for i in range(48)]
        apparents = [13.5 if i < 11 else (2.0 if i <= 16 else 13.0) for i in range(48)]
        aqis = [110 if i < 11 else (215 if i <= 16 else 95) for i in range(48)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=15.0,
            current_apparent=14.0,
            current_humidity=78.0,
            current_wind=12.0,
            current_code=45,
            hourly_times=hours_48,
            hourly_temps=temps,
            hourly_apparents=apparents,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=168,
            current_pm25=86.0,
            hourly_times=hours_48,
            hourly_aqis=aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "currently_active_cold":
        # Starts 1 hour before clock and lasts 4 more hours
        active_hours = [base_hour - timedelta(hours=1) + timedelta(hours=i) for i in range(48)]
        temps = [6.5 if i < 5 else 15.0 for i in range(48)]
        apparents = [4.5 if i < 5 else 14.5 for i in range(48)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=6.5,
            current_apparent=4.5,
            current_humidity=84.0,
            current_wind=14.0,
            current_code=45,
            hourly_times=active_hours,
            hourly_temps=temps,
            hourly_apparents=apparents,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=78,
            current_pm25=24.0,
            hourly_times=active_hours,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "rapid_temperature_drop":
        # Drops from 19°C to 11.5°C within 3 hours (7.5°C drop >= 6°C, ending <= 12°C)
        temps = [19.0, 18.0, 15.0, 11.5, 11.0, 11.5, *[15.0 for _ in range(42)]]
        apparents = [18.5, 17.5, 14.5, 10.5, 10.0, 10.5, *[14.5 for _ in range(42)]]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=19.0,
            current_apparent=18.5,
            current_humidity=55.0,
            current_wind=10.0,
            current_code=2,
            hourly_times=hours_48,
            hourly_temps=temps,
            hourly_apparents=apparents,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=62,
            current_pm25=18.0,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "multiple_forecast_windows":
        temps = [16.0 for _ in range(48)]
        apparents = [15.0 for _ in range(48)]
        for idx in (11, 12, 13):  # Tomorrow morning window 1
            temps[idx] = 8.0
            apparents[idx] = 6.5
        for idx in (35, 36, 37):  # Day after morning window 2
            temps[idx] = 7.0
            apparents[idx] = 5.5
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=16.0,
            current_apparent=15.0,
            current_humidity=65.0,
            current_wind=7.0,
            current_code=2,
            hourly_times=hours_48,
            hourly_temps=temps,
            hourly_apparents=apparents,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=75,
            current_pm25=22.0,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "missing_weather":
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=172,
            current_pm25=89.0,
            hourly_times=hours_48,
            hourly_aqis=[172 if i < 12 else 90 for i in range(48)],
        )
        return DemoScenarioBundle(canonical, clock, location, None, aq)

    if canonical == "missing_aqi":
        temps = [15.0 if i < 11 else (7.5 if i <= 14 else 15.0) for i in range(48)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=15.0,
            current_apparent=14.0,
            current_humidity=66.0,
            current_wind=8.0,
            current_code=2,
            hourly_times=hours_48,
            hourly_temps=temps,
            hourly_apparents=[t - 1.0 for t in temps],
        )
        return DemoScenarioBundle(canonical, clock, location, wx, None)

    if canonical == "stale_weather":
        stale_obs = clock - timedelta(hours=3)
        wx = _build_weather_raw(
            clock=clock,
            observed_at=stale_obs,
            current_temp=17.0,
            current_apparent=16.5,
            current_humidity=60.0,
            current_wind=5.0,
            current_code=1,
            hourly_times=hours_48,
            hourly_temps=mild_temps,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=72,
            current_pm25=20.0,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "stale_aqi":
        stale_obs = clock - timedelta(hours=4)
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=17.0,
            current_apparent=16.5,
            current_humidity=60.0,
            current_wind=5.0,
            current_code=1,
            hourly_times=hours_48,
            hourly_temps=mild_temps,
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=stale_obs,
            current_aqi=80,
            current_pm25=25.0,
            hourly_times=hours_48,
            hourly_aqis=clear_aqis,
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "expired_forecast":
        past_hours = [base_hour - timedelta(hours=12 - i) for i in range(10)]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=16.0,
            current_apparent=15.0,
            current_humidity=60.0,
            current_wind=6.0,
            current_code=1,
            hourly_times=past_hours,
            hourly_temps=[5.0 for _ in past_hours],
            hourly_apparents=[3.0 for _ in past_hours],
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=70,
            current_pm25=20.0,
            hourly_times=past_hours,
            hourly_aqis=[190 for _ in past_hours],
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    if canonical == "partial_forecast":
        # Missing hour at index 12 (07:00 IST) splits 06:00 and 08:00 cold slots into two windows
        gapped_hours = [base_hour + timedelta(hours=i) for i in range(24) if i != 12]
        temps = [
            7.5 if h in {base_hour + timedelta(hours=11), base_hour + timedelta(hours=13)} else 16.0
            for h in gapped_hours
        ]
        wx = _build_weather_raw(
            clock=clock,
            observed_at=obs_recent,
            current_temp=16.0,
            current_apparent=15.0,
            current_humidity=65.0,
            current_wind=7.0,
            current_code=2,
            hourly_times=gapped_hours,
            hourly_temps=temps,
            hourly_apparents=[t - 1.0 for t in temps],
        )
        aq = _build_air_quality_raw(
            clock=clock,
            observed_at=obs_recent,
            current_aqi=75,
            current_pm25=21.0,
            hourly_times=gapped_hours,
            hourly_aqis=[75 for _ in gapped_hours],
        )
        return DemoScenarioBundle(canonical, clock, location, wx, aq)

    # no_forecast
    wx = _build_weather_raw(
        clock=clock,
        observed_at=obs_recent,
        current_temp=16.0,
        current_apparent=15.0,
        current_humidity=60.0,
        current_wind=6.0,
        current_code=1,
        hourly_times=[],
        hourly_temps=[],
        include_daily=False,
    )
    wx.payload.pop("hourly", None)
    aq = _build_air_quality_raw(
        clock=clock,
        observed_at=obs_recent,
        current_aqi=70,
        current_pm25=20.0,
        hourly_times=[],
        hourly_aqis=[],
    )
    aq.payload.pop("hourly", None)
    return DemoScenarioBundle(canonical, clock, location, wx, aq)
