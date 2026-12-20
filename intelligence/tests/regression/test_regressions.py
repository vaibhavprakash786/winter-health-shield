"""End-to-end and regression tests enforcing safety, honesty, and determinism invariants."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import httpx
import pytest
import respx

from winter_heart_shield import IntelligenceService
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import ProviderRateLimitError, ProviderTimeoutError
from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.response import DataQualityStatus, ExecutionMode
from winter_heart_shield.normalization.air_quality import normalize_air_quality_payload
from winter_heart_shield.normalization.weather import normalize_weather_payload
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.scenarios import SCENARIO_ALIASES, SCENARIO_DESCRIPTIONS
from winter_heart_shield.utils.time_utils import FixedClock


def test_eleven_hour_advance_warning_exact_regression() -> None:
    with IntelligenceService() as service:
        result = service.run_demo(scenario="eleven_hour_advance_warning", city="Patna")

    assert result.mode == ExecutionMode.DEMO
    assert result.generated_at.isoformat() == "2026-12-18T19:00:00+05:30"
    assert len(result.advisories.upcoming) == 1
    adv = result.advisories.upcoming[0]
    assert adv.window_start.isoformat() == "2026-12-19T06:00:00+05:30"
    assert adv.lead_time_minutes == 660
    assert adv.lead_time_hours == 11.0
    assert adv.rule_id == "COLD_TEMPERATURE_V1"


def test_zero_temperature_and_zero_aqi_preserved(
    patna_location: ResolvedLocation,
    fixed_clock: FixedClock,
) -> None:
    now = fixed_clock.now()
    wx_raw = RawProviderPayload(
        provider_id="test_wx",
        provider_name="Test Weather",
        license="MIT",
        attribution_url="https://example.com",
        observation_type="modeled",
        retrieved_at=now,
        payload={
            "current": {
                "time": "2026-12-18T18:45:00+05:30",
                "temperature_2m": 0.0,
                "apparent_temperature": 0.0,
                "relative_humidity_2m": 80,
                "wind_speed_10m": 0.0,
            }
        },
    )
    aq_raw = RawProviderPayload(
        provider_id="test_aq",
        provider_name="Test AQ",
        license="MIT",
        attribution_url="https://example.com",
        observation_type="modeled",
        retrieved_at=now,
        payload={
            "current": {
                "time": "2026-12-18T18:45:00+05:30",
                "us_aqi": 0,
                "pm2_5": None,  # missing must stay None, never 0
            }
        },
    )
    wx = normalize_weather_payload(wx_raw, patna_location)
    aq = normalize_air_quality_payload(aq_raw, patna_location)
    assert wx.current is not None and wx.current.temperature_c == 0.0
    assert wx.current.wind_speed_kmh == 0.0
    assert aq.current is not None and aq.current.aqi == 0
    assert aq.current.pollutants.pm25 is None


def test_all_18_scenarios_and_frontend_aliases_work() -> None:
    error_scenarios = {
        "provider_timeout": ProviderTimeoutError,
        "provider_rate_limited": ProviderRateLimitError,
        "invalid_provider_response": Exception,
    }
    with IntelligenceService() as service:
        for scenario_name in SCENARIO_DESCRIPTIONS:
            if scenario_name in error_scenarios:
                with pytest.raises(error_scenarios[scenario_name]):
                    service.run_demo(scenario=scenario_name)
                continue
            result = service.run_demo(scenario=scenario_name)
            assert result.mode == ExecutionMode.DEMO
            assert result.scenario == scenario_name
            if result.current.air_quality is not None:
                assert result.current.air_quality.scale == AQIScale.US_AQI

        for alias in SCENARIO_ALIASES:
            if alias == "failed":
                with pytest.raises(ProviderTimeoutError):
                    service.run_demo(scenario=alias)
            else:
                res = service.run_demo(scenario=alias)
                assert res.mode == ExecutionMode.DEMO


def test_missing_hours_never_bridge_windows_and_expired_excluded() -> None:
    with IntelligenceService() as service:
        partial = service.run_demo(scenario="partial_forecast")
        # 06:00 and 08:00 separated by missing 07:00 -> 2 distinct upcoming windows
        assert len(partial.advisories.upcoming) == 2

        expired = service.run_demo(scenario="expired_forecast")
        assert expired.data_quality.forecast == DataQualityStatus.STALE
        assert expired.advisories.active == []
        assert expired.advisories.upcoming == []
        assert expired.advisories.routine_summary is None


def test_determinism_and_no_profile_leakage() -> None:
    p1 = ProfileContext(age=75, conditions=["Existing heart disease"], activity="Morning")
    with IntelligenceService() as service:
        r1 = service.run_demo(scenario="upcoming_cold", profile=p1)
        r2 = service.run_demo(scenario="upcoming_cold", profile=None)
        r3 = service.run_demo(scenario="upcoming_cold", profile=p1)

    assert r1.advisories.upcoming[0].personalization_note is not None
    assert r2.advisories.upcoming[0].personalization_note is None
    assert (
        r1.advisories.upcoming[0].id == r2.advisories.upcoming[0].id == r3.advisories.upcoming[0].id
    )
    assert r1.advisories.upcoming[0].model_dump(mode="json") == r3.advisories.upcoming[
        0
    ].model_dump(mode="json")


@respx.mock
def test_live_e2e_partial_aqi_failure_and_never_falls_back_to_demo(
    default_settings: Settings,
    fixture_loader: Callable[[str], dict[str, Any]],
) -> None:
    geo_json = fixture_loader("patna_geocoding_response.json")
    wx_json = fixture_loader("patna_weather_upcoming_cold.json")

    respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
        return_value=httpx.Response(200, json=geo_json)
    )
    respx.get("https://api.open-meteo.com/v1/forecast").mock(
        return_value=httpx.Response(200, json=wx_json)
    )
    # AQI fails with 503
    respx.get("https://air-quality-api.open-meteo.com/v1/air-quality").mock(
        return_value=httpx.Response(503)
    )

    clock = FixedClock("2026-12-18T19:00:00+05:30")
    with IntelligenceService(settings=default_settings, clock=clock) as service:
        result = service.analyze(city="Patna", country_code="IN", mode="live")

    assert result.mode == ExecutionMode.LIVE
    assert result.data_quality.weather == DataQualityStatus.FRESH
    assert result.data_quality.air_quality == DataQualityStatus.UNAVAILABLE
    assert result.current.air_quality is None
    assert len(result.advisories.upcoming) == 1
    assert result.advisories.upcoming[0].lead_time_minutes == 660

    # If BOTH providers fail in live mode, it raises ProviderError (never falls back to demo)
    respx.get("https://api.open-meteo.com/v1/forecast").mock(
        side_effect=httpx.ReadTimeout("timeout")
    )
    with (
        IntelligenceService(settings=default_settings, clock=clock) as service,
        pytest.raises(ProviderTimeoutError),
    ):
        service.analyze(city="Patna", country_code="IN", mode="live")
