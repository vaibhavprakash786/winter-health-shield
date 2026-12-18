"""Targeted unit and integration tests for edge branches across CLI, HTTP, and engine."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
import pytest
import respx

from winter_heart_shield import IntelligenceService
from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.cli import main as cli_main
from winter_heart_shield.config import Settings
from winter_heart_shield.engine.personalization import build_personalization_note
from winter_heart_shield.engine.thresholds import RuleSetConfig
from winter_heart_shield.exceptions import (
    ConfigurationError,
    InvalidProviderResponseError,
    LocationResolutionError,
    ProviderError,
)
from winter_heart_shield.models.advisory import AdvisoryPriority
from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import LocationQuery, ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.response import DataQualityStatus
from winter_heart_shield.normalization.air_quality import normalize_air_quality_payload
from winter_heart_shield.normalization.weather import normalize_weather_payload
from winter_heart_shield.providers.air_quality_provider import OpenMeteoAirQualityProvider
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.providers.geocoding_provider import OpenMeteoGeocodingProvider
from winter_heart_shield.providers.http_client import BoundedHttpClient, _parse_retry_after
from winter_heart_shield.providers.weather_provider import OpenMeteoWeatherProvider
from winter_heart_shield.utils.time_utils import FixedClock


def test_cli_human_frontend_output_file_and_validate_error(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    out_file = tmp_path / "demo.json"
    assert (
        cli_main(
            [
                "demo",
                "--scenario",
                "combined_cold_pollution",
                "--frontend-contract",
                "--output",
                str(out_file),
            ]
        )
        == 0
    )
    saved = json.loads(out_file.read_text(encoding="utf-8"))
    assert saved["advisory"]["level"] == "Elevated environmental concern"

    human_file = tmp_path / "human.txt"
    assert (
        cli_main(
            [
                "demo",
                "--scenario",
                "stale_weather",
                "--human",
                "--output",
                str(human_file),
            ]
        )
        == 0
    )
    human_text = human_file.read_text(encoding="utf-8")
    assert "SIMULATED DEMO" in human_text
    assert "Withheld due to insufficient/stale data" in human_text

    # Invalid host via env causes validate-config to exit 2
    monkeypatch.setenv("WHS_WEATHER_BASE_URL", "https://untrusted.example.com/v1")
    assert cli_main(["validate-config"]) == 2


def test_http_client_retry_after_and_security_guards(default_settings: Settings) -> None:
    assert _parse_retry_after("2.5", max_seconds=5.0) == 2.5
    assert _parse_retry_after("99", max_seconds=5.0) == 5.0
    assert _parse_retry_after("not-a-date", max_seconds=5.0) is None
    assert _parse_retry_after(None, max_seconds=5.0) is None

    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        with pytest.raises(ConfigurationError):
            http.get_json(
                provider="test",
                operation="op",
                url="http://api.open-meteo.com/v1/forecast",
            )
        with pytest.raises(ConfigurationError):
            http.get_json(
                provider="test",
                operation="op",
                url="https://evil.example.com/v1/forecast",
            )


@respx.mock
def test_http_client_non_object_json_and_unexpected_status(
    default_settings: Settings,
    patna_location: ResolvedLocation,
    fixed_clock: FixedClock,
) -> None:
    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        wx = OpenMeteoWeatherProvider(http, default_settings, clock=fixed_clock)

        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(200, json=[1, 2, 3])
        )
        with pytest.raises(InvalidProviderResponseError):
            wx.fetch_weather(patna_location)

        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(200, json={"error": True, "reason": "bad param"})
        )
        with pytest.raises(InvalidProviderResponseError):
            wx.fetch_weather(patna_location)

        respx.get("https://api.open-meteo.com/v1/forecast").mock(return_value=httpx.Response(418))
        with pytest.raises(ProviderError):
            wx.fetch_weather(patna_location)


@respx.mock
def test_geocoding_state_match_and_empty_results(default_settings: Settings) -> None:
    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        geo = OpenMeteoGeocodingProvider(http, default_settings)

        # Numeric city rejected before HTTP call
        with pytest.raises(LocationResolutionError):
            geo.resolve(LocationQuery(city="12345", countryCode="IN"))

        # Empty results
        respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
            return_value=httpx.Response(200, json={"generationtime_ms": 0.1})
        )
        with pytest.raises(LocationResolutionError):
            geo.resolve(LocationQuery(city="AtlantisCity", countryCode="IN"))

        # State filtering selects matching state even when multiple cities exist
        respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
            return_value=httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": 1,
                            "name": "Rampur",
                            "latitude": 28.8,
                            "longitude": 79.0,
                            "country_code": "IN",
                            "country": "India",
                            "admin1": "Uttar Pradesh",
                            "timezone": "Asia/Kolkata",
                            "population": 325000,
                        },
                        {
                            "id": 2,
                            "name": "Rampur",
                            "latitude": 31.4,
                            "longitude": 77.6,
                            "country_code": "IN",
                            "country": "India",
                            "admin1": "Himachal Pradesh",
                            "timezone": "Asia/Kolkata",
                            "population": 290000,
                        },
                    ]
                },
            )
        )
        resolved = geo.resolve(
            LocationQuery(city="Rampur", state="Himachal Pradesh", countryCode="IN")
        )
        assert resolved.state == "Himachal Pradesh"


@respx.mock
def test_weather_and_aqi_cache_hits_and_normalization_edge_cases(
    patna_location: ResolvedLocation,
    fixed_clock: FixedClock,
) -> None:
    settings = Settings(cache_enabled=True, cache_ttl_s=60, http_max_retries=0)
    cache = BoundedTTLCache(max_entries=16, ttl_seconds=60.0)
    wx_payload = {
        "current": {
            "time": "2026-12-18T18:45",
            "temperature_2m": 15.0,
            "apparent_temperature": 14.0,
            "relative_humidity_2m": 60,
            "wind_speed_10m": 5.0,
            "weather_code": 1,
        },
        "hourly": {
            "time": ["2026-12-18T19:00", "2026-12-18T20:00"],
            "temperature_2m": [15.0, float("nan") if False else 14.0],
        },
    }
    aq_payload = {
        "current": {
            "time": "2026-12-18T18:45",
            "aqi": 120,  # unqualified 'aqi' -> UNKNOWN scale
            "pm2_5": 80.0,
        },
        "hourly": {
            "time": ["2026-12-18T19:00", "2026-12-18T20:00"],
            "aqi": [120, 125],
            "pm2_5": [80.0, 82.0],
        },
    }

    with BoundedHttpClient(settings, sleep_fn=lambda _: None) as http:
        wx_p = OpenMeteoWeatherProvider(http, settings, clock=fixed_clock, cache=cache)
        aq_p = OpenMeteoAirQualityProvider(http, settings, clock=fixed_clock, cache=cache)

        wx_route = respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(200, json=wx_payload)
        )
        aq_route = respx.get("https://air-quality-api.open-meteo.com/v1/air-quality").mock(
            return_value=httpx.Response(200, json=aq_payload)
        )

        r1 = wx_p.fetch_weather(patna_location)
        r2 = wx_p.fetch_weather(patna_location)
        assert r1.cache_hit is False
        assert r2.cache_hit is True
        assert wx_route.call_count == 1

        a1 = aq_p.fetch_air_quality(patna_location)
        a2 = aq_p.fetch_air_quality(patna_location)
        assert a1.cache_hit is False
        assert a2.cache_hit is True
        assert aq_route.call_count == 1

    norm_aq = normalize_air_quality_payload(a1, patna_location)
    assert norm_aq.current is not None
    assert norm_aq.current.scale == AQIScale.UNKNOWN

    # Future observation timestamp flagged as INVALID
    future_raw = RawProviderPayload(
        provider_id="test_wx",
        provider_name="Test",
        license="MIT",
        attribution_url="https://example.com",
        observation_type="modeled",
        retrieved_at=fixed_clock.now(),
        payload={
            "current": {
                "time": "2026-12-18T22:00:00+05:30",
                "temperature_2m": 15.0,
            }
        },
    )
    future_norm = normalize_weather_payload(future_raw, patna_location)
    with IntelligenceService(clock=fixed_clock) as svc:
        eval_res = svc.evaluate_conditions(
            location=patna_location,
            weather=future_norm.current,
            air_quality=None,
            forecast=NormalizedForecast(location=patna_location, retrieved_at=fixed_clock.now()),
        )
        assert eval_res.data_quality.weather == DataQualityStatus.INVALID

        fc_only = svc.evaluate_forecast(
            location=patna_location,
            forecast=NormalizedForecast(location=patna_location, retrieved_at=fixed_clock.now()),
        )
        assert fc_only.data_quality.forecast == DataQualityStatus.MISSING


def test_personalization_afternoon_evening_and_no_preference(
    loaded_rules: RuleSetConfig,
) -> None:
    tz = ZoneInfo("Asia/Kolkata")
    start = datetime(2026, 12, 19, 13, 0, tzinfo=tz)
    end = datetime(2026, 12, 19, 16, 0, tzinfo=tz)

    profile = ProfileContext(age=35, conditions=[], activity="Afternoon")
    note = build_personalization_note(
        profile=profile,
        priority=AdvisoryPriority.CAUTION,
        window_start=start,
        window_end=end,
        location_tz=tz,
    )
    assert note is not None and "afternoon" in note.lower()

    # Non-overlapping preference + young adult + no conditions -> None
    profile_none = ProfileContext(age=30, conditions=["No known conditions"], activity="Evening")
    assert (
        build_personalization_note(
            profile=profile_none,
            priority=AdvisoryPriority.CAUTION,
            window_start=start,
            window_end=end,
            location_tz=tz,
        )
        is None
    )
    assert loaded_rules.get("NON_EXISTENT") is None
