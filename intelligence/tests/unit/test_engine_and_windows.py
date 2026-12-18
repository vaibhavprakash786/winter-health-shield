"""Unit tests for deterministic rules, freshness, personalization, and forecast windows."""

from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from winter_heart_shield.config import Settings
from winter_heart_shield.engine.evaluator import evaluate_environment
from winter_heart_shield.engine.forecast_windows import analyze_forecast_windows
from winter_heart_shield.engine.personalization import build_personalization_note
from winter_heart_shield.engine.rules import evaluate_air_quality_point, evaluate_weather_point
from winter_heart_shield.engine.thresholds import RuleSetConfig
from winter_heart_shield.models.advisory import AdvisoryPriority, AdvisoryStatus
from winter_heart_shield.models.air_quality import (
    AirQualityObservation,
    AQIScale,
    HourlyAirQualityPoint,
    PollutantConcentrations,
)
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.response import DataQualityStatus, ExecutionMode
from winter_heart_shield.models.weather import HourlyWeatherPoint, WeatherObservation


def test_weather_and_aqi_rule_boundaries(loaded_rules: RuleSetConfig) -> None:
    ts = datetime.fromisoformat("2026-12-19T06:00:00+05:30")

    # 10.0°C triggers COLD_TEMPERATURE_V1; 10.1°C does not
    ev_10 = {
        e.rule_id: e.triggered
        for e in evaluate_weather_point(
            temperature_c=10.0,
            apparent_temperature_c=9.0,
            temp_drop_6h_c=None,
            timestamp=ts,
            rules=loaded_rules,
            source="test",
        )
    }
    assert ev_10["COLD_TEMPERATURE_V1"] is True
    assert ev_10["SEVERE_COLD_TEMPERATURE_V1"] is False

    ev_10_1 = {
        e.rule_id: e.triggered
        for e in evaluate_weather_point(
            temperature_c=10.1,
            apparent_temperature_c=9.0,
            temp_drop_6h_c=None,
            timestamp=ts,
            rules=loaded_rules,
            source="test",
        )
    }
    assert ev_10_1["COLD_TEMPERATURE_V1"] is False

    # 4.0°C triggers SEVERE_COLD_TEMPERATURE_V1
    ev_4 = {
        e.rule_id: e.triggered
        for e in evaluate_weather_point(
            temperature_c=4.0,
            apparent_temperature_c=2.0,
            temp_drop_6h_c=None,
            timestamp=ts,
            rules=loaded_rules,
            source="test",
        )
    }
    assert ev_4["SEVERE_COLD_TEMPERATURE_V1"] is True

    # US AQI 151 only triggers US rules, never India rules
    us_ev = evaluate_air_quality_point(
        aqi=151,
        scale=AQIScale.US_AQI,
        pm25=50.0,
        timestamp=ts,
        rules=loaded_rules,
        source="test",
    )
    us_ids = {e.rule_id: e.triggered for e in us_ev}
    assert us_ids["ELEVATED_AQI_US_V1"] is True
    assert "ELEVATED_AQI_INDIA_V1" not in us_ids

    # India AQI 180 does NOT trigger India Poor (>=201), even though 180 would trigger US AQI!
    in_ev = evaluate_air_quality_point(
        aqi=180,
        scale=AQIScale.INDIA_NATIONAL_AQI,
        pm25=50.0,
        timestamp=ts,
        rules=loaded_rules,
        source="test",
    )
    in_ids = {e.rule_id: e.triggered for e in in_ev}
    assert in_ids["ELEVATED_AQI_INDIA_V1"] is False
    assert "ELEVATED_AQI_US_V1" not in in_ids


def test_forecast_window_merging_transitions_and_gaps(
    patna_location: ResolvedLocation,
    loaded_rules: RuleSetConfig,
) -> None:
    tz = ZoneInfo("Asia/Kolkata")
    now = datetime(2026, 12, 18, 19, 0, tzinfo=tz)

    # 21:00..22:00 cold caution (9°C)
    # 22:00..00:00 combined cold + pollution elevated (9°C + US AQI 180)
    # 00:00..01:00 normal
    # 02:00..03:00 cold (8°C) -> gap at 01:00!
    # 04:00..05:00 cold (8°C) -> gap at 03:00 so MUST NOT merge with 02:00!
    slots = [
        (datetime(2026, 12, 18, 18, 0, tzinfo=tz), 5.0, 50),  # expired [18:00, 19:00) -> excluded
        (datetime(2026, 12, 18, 19, 0, tzinfo=tz), 15.0, 70),  # mild
        (datetime(2026, 12, 18, 20, 0, tzinfo=tz), 15.0, 70),  # mild
        (datetime(2026, 12, 18, 21, 0, tzinfo=tz), 9.0, 70),  # cold caution
        (datetime(2026, 12, 18, 22, 0, tzinfo=tz), 9.0, 180),  # combined elevated
        (
            datetime(2026, 12, 18, 23, 0, tzinfo=tz),
            8.5,
            190,
        ),  # combined elevated (merges with 22:00)
        (datetime(2026, 12, 19, 0, 0, tzinfo=tz), 14.0, 70),  # normal
        (datetime(2026, 12, 19, 2, 0, tzinfo=tz), 8.0, 70),  # separated by missing 01:00
        (datetime(2026, 12, 19, 4, 0, tzinfo=tz), 8.0, 70),  # separated by missing 03:00
    ]

    wx_pts = [
        HourlyWeatherPoint(
            validAt=t,
            intervalEnd=t + timedelta(hours=1),
            temperatureC=temp,
            apparentTemperatureC=temp - 1.0,
        )
        for t, temp, _ in slots
    ]
    aq_pts = [
        HourlyAirQualityPoint(
            validAt=t,
            intervalEnd=t + timedelta(hours=1),
            aqi=aqi,
            scale=AQIScale.US_AQI,
            pollutants=PollutantConcentrations(pm25=30.0),
        )
        for t, _, aqi in slots
    ]

    forecast = NormalizedForecast(
        location=patna_location,
        weatherHourly=wx_pts,
        airQualityHourly=aq_pts,
        retrievedAt=now,
    )
    collection = analyze_forecast_windows(
        forecast=forecast,
        location=patna_location,
        now=now,
        rules=loaded_rules,
        weather_provider_id="test_wx",
        air_quality_provider_id="test_aq",
    )

    assert len(collection.active) == 0
    assert len(collection.upcoming) == 4
    w1, w2, w3, w4 = collection.upcoming
    assert w1.rule_id == "COLD_TEMPERATURE_V1"
    assert w1.duration_minutes == 60
    assert w1.lead_time_minutes == 120

    assert w2.rule_id == "COMBINED_COLD_AQI_V1"
    assert w2.priority == AdvisoryPriority.ELEVATED
    assert w2.duration_minutes == 120
    assert w2.window_start == datetime(2026, 12, 18, 22, 0, tzinfo=tz)
    assert w2.window_end == datetime(2026, 12, 19, 0, 0, tzinfo=tz)

    # Gap kept w3 and w4 separated
    assert w3.window_start == datetime(2026, 12, 19, 2, 0, tzinfo=tz)
    assert w4.window_start == datetime(2026, 12, 19, 4, 0, tzinfo=tz)


def test_exactly_at_start_is_active_and_zero_lead_time(
    patna_location: ResolvedLocation,
    loaded_rules: RuleSetConfig,
) -> None:
    tz = ZoneInfo("Asia/Kolkata")
    now = datetime(2026, 12, 19, 6, 0, tzinfo=tz)
    wx_pts = [
        HourlyWeatherPoint(
            validAt=now + timedelta(hours=i),
            intervalEnd=now + timedelta(hours=i + 1),
            temperatureC=7.0,
            apparentTemperatureC=5.0,
        )
        for i in range(6)
    ]
    forecast = NormalizedForecast(location=patna_location, weatherHourly=wx_pts, retrievedAt=now)
    collection = analyze_forecast_windows(
        forecast=forecast,
        location=patna_location,
        now=now,
        rules=loaded_rules,
        weather_provider_id="wx",
        air_quality_provider_id="aq",
    )
    assert len(collection.active) == 1
    adv = collection.active[0]
    assert adv.status == AdvisoryStatus.ACTIVE
    assert adv.lead_time_minutes == 0
    assert adv.cold_spell is True
    assert adv.priority == AdvisoryPriority.ELEVATED


def test_personalization_never_makes_clinical_claims() -> None:
    tz = ZoneInfo("Asia/Kolkata")
    start = datetime(2026, 12, 19, 6, 0, tzinfo=tz)
    end = datetime(2026, 12, 19, 9, 0, tzinfo=tz)

    assert (
        build_personalization_note(
            profile=None,
            priority=AdvisoryPriority.CAUTION,
            window_start=start,
            window_end=end,
            location_tz=tz,
        )
        is None
    )

    profile = ProfileContext(
        age=72,
        conditions=["Existing heart disease"],
        activity="Morning",
        familyAlertOptIn=True,
    )
    note = build_personalization_note(
        profile=profile,
        priority=AdvisoryPriority.CAUTION,
        window_start=start,
        window_end=end,
        location_tz=tz,
    )
    assert note is not None
    assert "morning" in note.lower()
    assert "clinician" in note.lower()
    assert "heart attack" not in note.lower()
    assert "diagnos" not in note.lower()


def test_stale_or_missing_data_withholds_routine_safety(
    patna_location: ResolvedLocation,
    loaded_rules: RuleSetConfig,
    default_settings: Settings,
) -> None:
    tz = ZoneInfo("Asia/Kolkata")
    now = datetime(2026, 12, 18, 19, 0, tzinfo=tz)
    stale_wx = WeatherObservation(
        temperatureC=18.0,
        observedAt=now - timedelta(hours=3),
        providerId="test_wx",
        retrievedAt=now,
    )
    fresh_aq = AirQualityObservation(
        aqi=40,
        scale=AQIScale.US_AQI,
        observedAt=now - timedelta(minutes=10),
        providerId="test_aq",
        retrievedAt=now,
    )
    result = evaluate_environment(
        location=patna_location,
        weather=stale_wx,
        air_quality=fresh_aq,
        forecast=None,
        now=now,
        rules=loaded_rules,
        settings=default_settings,
        sources=[],
        mode=ExecutionMode.LIVE,
    )
    assert result.data_quality.weather == DataQualityStatus.STALE
    assert result.data_quality.overall != DataQualityStatus.FRESH
    assert result.advisories.routine_summary is None
    assert any(
        ev.rule_id == "INSUFFICIENT_DATA_V1" and ev.triggered for ev in result.current_evidence
    )
