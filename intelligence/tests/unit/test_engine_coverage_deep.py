"""Deep behavioral tests for deterministic engine branches, explanations, and adapters."""

from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from winter_heart_shield.adapters.frontend_contract import to_frontend_dashboard
from winter_heart_shield.config import Settings
from winter_heart_shield.engine.evaluator import evaluate_environment
from winter_heart_shield.engine.explanations import build_advisory_copy
from winter_heart_shield.engine.rules import (
    evaluate_air_quality_point,
    evaluate_current_conditions,
    evaluate_weather_point,
)
from winter_heart_shield.engine.thresholds import RuleSetConfig
from winter_heart_shield.models.advisory import AdvisoryPriority, RuleEvidence
from winter_heart_shield.models.air_quality import (
    AirQualityObservation,
    AQIScale,
    PollutantConcentrations,
)
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.response import DataQualityStatus, ExecutionMode
from winter_heart_shield.models.weather import (
    DailyWeatherPoint,
    HourlyWeatherPoint,
    WeatherObservation,
)


def test_rules_missing_metrics_and_pm25_only_fallback(loaded_rules: RuleSetConfig) -> None:
    ts = datetime(2026, 12, 19, 6, 0, tzinfo=ZoneInfo("Asia/Kolkata"))

    # Missing temperatures yield unevaluable evidence, never triggered
    wx_ev = evaluate_weather_point(
        temperature_c=None,
        apparent_temperature_c=None,
        temp_drop_6h_c=None,
        timestamp=ts,
        rules=loaded_rules,
        source="test_wx",
    )
    assert all(not ev.evaluable and not ev.triggered for ev in wx_ev)

    # Rapid drop triggered
    drop_ev = evaluate_weather_point(
        temperature_c=11.0,
        apparent_temperature_c=10.0,
        temp_drop_6h_c=7.5,
        timestamp=ts,
        rules=loaded_rules,
        source="test_wx",
    )
    assert any(ev.rule_id == "RAPID_TEMPERATURE_DROP_V1" and ev.triggered for ev in drop_ev)

    # Unknown scale AQI + missing PM2.5 + valid PM2.5 fallback
    aq_missing = evaluate_air_quality_point(
        aqi=None,
        scale=AQIScale.US_AQI,
        pm25=None,
        timestamp=ts,
        rules=loaded_rules,
        source="test_aq",
    )
    assert all(not ev.evaluable for ev in aq_missing)

    aq_unknown_scale = evaluate_air_quality_point(
        aqi=180,
        scale=AQIScale.UNKNOWN,
        pm25=80.0,
        timestamp=ts,
        rules=loaded_rules,
        source="test_aq",
    )
    assert any(ev.rule_id == "ELEVATED_PM25_V1" and ev.triggered for ev in aq_unknown_scale)
    assert any(ev.metric == "aqi" and not ev.evaluable for ev in aq_unknown_scale)

    # Non-evaluable current conditions
    curr_non_eval = evaluate_current_conditions(
        weather=None,
        air_quality=None,
        rules=loaded_rules,
        weather_evaluable=False,
        air_quality_evaluable=False,
    )
    assert len(curr_non_eval) >= 3
    assert all(not ev.evaluable for ev in curr_non_eval)


def test_explanations_all_groups_and_multi_day_windows() -> None:
    tz = ZoneInfo("Asia/Kolkata")
    start = datetime(2026, 12, 18, 22, 0, tzinfo=tz)
    end = datetime(2026, 12, 19, 8, 0, tzinfo=tz)

    pm_ev = [
        RuleEvidence(
            rule_id="ELEVATED_PM25_V1",
            rule_version="1.0.0",
            evaluable=True,
            triggered=True,
            metric="pm25",
            actual_value=95.0,
            threshold=75.0,
            unit="ug/m3",
            timestamp=start,
            reason="PM2.5 elevated",
            source="test",
        )
    ]
    title, reason, factors, _ = build_advisory_copy(
        group="air_quality",
        priority=AdvisoryPriority.CAUTION,
        is_active=True,
        cold_spell=False,
        evidence=pm_ev,
        window_start=start,
        window_end=end,
        tz=tz,
    )
    assert "active" in title.lower()
    assert "PM2.5" in reason
    assert "Elevated PM2.5" in factors

    # Combined with PM2.5 only (no AQI index)
    combo_title, combo_reason, combo_factors, _ = build_advisory_copy(
        group="combined",
        priority=AdvisoryPriority.ELEVATED,
        is_active=False,
        cold_spell=True,
        evidence=pm_ev,
        window_start=start,
        window_end=end,
        tz=tz,
    )
    assert "ahead" in combo_title.lower()
    assert "PM2.5" in combo_reason
    assert "Extended cold period" in combo_factors

    # Cold severe + wind chill + rapid drop
    cold_ev = [
        RuleEvidence(
            rule_id="SEVERE_COLD_TEMPERATURE_V1",
            rule_version="1.0.0",
            evaluable=True,
            triggered=True,
            metric="temperature_c",
            actual_value=3.5,
            threshold=4.0,
            unit="celsius",
            timestamp=start,
            reason="cold",
            source="test",
        ),
        RuleEvidence(
            rule_id="LOW_APPARENT_TEMPERATURE_V1",
            rule_version="1.0.0",
            evaluable=True,
            triggered=True,
            metric="apparent_temperature_c",
            actual_value=1.0,
            threshold=6.0,
            unit="celsius",
            timestamp=start,
            reason="wind chill",
            source="test",
        ),
        RuleEvidence(
            rule_id="RAPID_TEMPERATURE_DROP_V1",
            rule_version="1.0.0",
            evaluable=True,
            triggered=True,
            metric="temperature_drop_6h_c",
            actual_value=7.0,
            threshold=6.0,
            unit="celsius",
            timestamp=start,
            reason="drop",
            source="test",
        ),
    ]
    c_title, _, c_factors, _ = build_advisory_copy(
        group="cold",
        priority=AdvisoryPriority.ELEVATED,
        is_active=False,
        cold_spell=False,
        evidence=cold_ev,
        window_start=start,
        window_end=end,
        tz=tz,
    )
    assert "Unusually cold" in c_title
    assert "Rapid temperature drop" in c_factors
    assert "Wind chill" in c_factors


def test_freshness_missing_timestamp_stale_issue_time_and_india_frontend_adapter(
    patna_location: ResolvedLocation,
    loaded_rules: RuleSetConfig,
    default_settings: Settings,
) -> None:
    tz = ZoneInfo("Asia/Kolkata")
    now = datetime(2026, 12, 18, 19, 0, tzinfo=tz)

    # Weather missing observedAt -> INVALID, Forecast issue time stale -> STALE
    wx_no_ts = WeatherObservation(
        temperature_c=16.0,
        observed_at=None,
        provider_id="wx",
        retrieved_at=now,
    )
    aq_india = AirQualityObservation(
        aqi=220,
        scale=AQIScale.INDIA_NATIONAL_AQI,
        category="Poor",
        pollutants=PollutantConcentrations(pm25=98.0),
        observed_at=now - timedelta(minutes=10),
        provider_id="cpcb_fixture",
        retrieved_at=now,
    )
    stale_issue = now - timedelta(hours=5)
    forecast = NormalizedForecast(
        location=patna_location,
        weather_hourly=[
            HourlyWeatherPoint(
                valid_at=now + timedelta(hours=1),
                interval_end=now + timedelta(hours=2),
                temperature_c=16.0,
            )
        ],
        weather_daily=[
            DailyWeatherPoint(
                date="2026-12-19",
                valid_at=datetime(2026, 12, 19, 0, 0, tzinfo=tz),
                temp_min_c=12.0,
                temp_max_c=22.0,
                description="Clear",
            )
        ],
        weather_issue_time=stale_issue,
        retrieved_at=now,
    )

    res = evaluate_environment(
        location=patna_location,
        weather=wx_no_ts,
        air_quality=aq_india,
        forecast=forecast,
        now=now,
        rules=loaded_rules,
        settings=default_settings,
        sources=[],
        mode=ExecutionMode.DEMO,
    )
    assert res.data_quality.weather == DataQualityStatus.INVALID
    assert res.data_quality.forecast == DataQualityStatus.STALE

    dash = to_frontend_dashboard(res)
    assert dash["meta"]["freshness"] == "stale"
    assert dash["air"]["scale"] == "India National AQI"
    assert dash["forecast"][0]["lowC"] == 12.0
