"""Top-level pure environmental evaluation orchestrator (zero network calls)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from winter_heart_shield.config import Settings
from winter_heart_shield.engine.explanations import build_advisory_copy
from winter_heart_shield.engine.forecast_windows import analyze_forecast_windows
from winter_heart_shield.engine.freshness import evaluate_data_quality
from winter_heart_shield.engine.rules import evaluate_current_conditions
from winter_heart_shield.engine.thresholds import RuleSetConfig
from winter_heart_shield.models.advisory import (
    AdvisoryCollection,
    AdvisoryPriority,
    AdvisoryStatus,
    EnvironmentalAdvisory,
    RuleEvidence,
)
from winter_heart_shield.models.air_quality import AirQualityObservation
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.response import (
    AnalysisResult,
    CurrentConditionsSnapshot,
    DataQualityStatus,
    EngineWarning,
    ExecutionMode,
    ForecastPayload,
    SourceAttribution,
)
from winter_heart_shield.models.weather import WeatherObservation
from winter_heart_shield.utils.identifiers import deterministic_advisory_id


def _build_routine_summary(
    *,
    location: ResolvedLocation,
    location_tz: ZoneInfo,
    now_local: datetime,
    forecast: NormalizedForecast | None,
    is_simulated: bool,
) -> EnvironmentalAdvisory:
    window_start = now_local.replace(minute=0, second=0, microsecond=0)
    if forecast and forecast.weather_hourly:
        last_pt = forecast.weather_hourly[-1]
        window_end = (last_pt.interval_end or last_pt.valid_at).astimezone(location_tz)
        if window_end <= window_start:
            window_end = window_start + timedelta(hours=24)
    else:
        window_end = window_start + timedelta(hours=24)

    title, reason, factors, precautions = build_advisory_copy(
        group="routine",
        priority=AdvisoryPriority.ROUTINE,
        is_active=True,
        cold_spell=False,
        evidence=[],
        window_start=window_start,
        window_end=window_end,
        tz=location_tz,
    )
    duration_min = max(
        60, int((window_end.astimezone(UTC) - window_start.astimezone(UTC)).total_seconds() // 60)
    )
    return EnvironmentalAdvisory(
        id=deterministic_advisory_id(
            location_key=location.location_key,
            rule_id="ROUTINE_AWARENESS_V1",
            rule_version="1.0.0",
            window_start=window_start,
            window_end=window_end,
        ),
        rule_id="ROUTINE_AWARENESS_V1",
        rule_version="1.0.0",
        status=AdvisoryStatus.ACTIVE,
        priority=AdvisoryPriority.ROUTINE,
        title=title,
        reason=reason,
        factors=factors,
        window_start=window_start,
        window_end=window_end,
        duration_minutes=duration_min,
        lead_time_minutes=0,
        lead_time_hours=0.0,
        issued_at=now_local,
        expires_at=window_end,
        cold_spell=False,
        coverage_complete=True,
        precautions=precautions,
        evidence=[],
        personalization_note=None,
        is_simulated=is_simulated,
    )


def evaluate_environment(
    *,
    location: ResolvedLocation,
    weather: WeatherObservation | None,
    air_quality: AirQualityObservation | None,
    forecast: NormalizedForecast | None,
    now: datetime,
    rules: RuleSetConfig,
    settings: Settings,
    sources: list[SourceAttribution],
    warnings: list[EngineWarning] | None = None,
    profile: ProfileContext | None = None,
    mode: ExecutionMode = ExecutionMode.LIVE,
    scenario: str | None = None,
    weather_failed: bool = False,
    air_quality_failed: bool = False,
) -> AnalysisResult:
    """Pure deterministic evaluation of normalized weather, AQI, and forecast inputs."""
    location_tz = ZoneInfo(location.timezone)
    now_local = now.astimezone(location_tz)
    is_simulated = mode == ExecutionMode.DEMO

    quality, quality_warnings = evaluate_data_quality(
        weather=weather,
        air_quality=air_quality,
        forecast=forecast,
        now=now,
        settings=settings,
        weather_failed=weather_failed,
        air_quality_failed=air_quality_failed,
    )

    all_warnings: list[EngineWarning] = [*(warnings or []), *quality_warnings]

    weather_evaluable = quality.weather == DataQualityStatus.FRESH
    aqi_evaluable = quality.air_quality == DataQualityStatus.FRESH
    forecast_evaluable = quality.forecast in {DataQualityStatus.FRESH, DataQualityStatus.PARTIAL}

    current_evidence: list[RuleEvidence] = evaluate_current_conditions(
        weather=weather,
        air_quality=air_quality,
        rules=rules,
        weather_evaluable=weather_evaluable,
        air_quality_evaluable=aqi_evaluable,
    )

    # Record INSUFFICIENT_DATA_V1 evidence whenever any domain is missing/stale/unavailable/invalid
    insuff_rule = rules.get("INSUFFICIENT_DATA_V1")
    if (
        insuff_rule is not None
        and insuff_rule.enabled
        and quality.overall != DataQualityStatus.FRESH
    ):
        current_evidence.append(
            RuleEvidence(
                rule_id=insuff_rule.rule_id,
                rule_version=insuff_rule.rule_version,
                evaluable=True,
                triggered=True,
                metric="data_quality",
                actual_value=quality.overall.value,
                threshold="fresh",
                unit="status",
                timestamp=now_local,
                reason=insuff_rule.explanation_template,
                source="winter_heart_shield.freshness",
            )
        )

    wx_provider_id = weather.provider_id if weather else "open_meteo_forecast"
    aq_provider_id = air_quality.provider_id if air_quality else "open_meteo_air_quality"

    if forecast is not None and forecast_evaluable:
        advisories = analyze_forecast_windows(
            forecast=forecast,
            location=location,
            now=now,
            rules=rules,
            weather_provider_id=wx_provider_id,
            air_quality_provider_id=aq_provider_id,
            profile=profile,
            is_simulated=is_simulated,
            allow_forecast_evaluation=True,
        )
    else:
        advisories = AdvisoryCollection()

    # Only build a Routine summary when overall data quality is FRESH and no triggers fired
    if (
        advisories.primary is None
        and quality.overall == DataQualityStatus.FRESH
        and not any(ev.triggered for ev in current_evidence)
    ):
        routine = _build_routine_summary(
            location=location,
            location_tz=location_tz,
            now_local=now_local,
            forecast=forecast,
            is_simulated=is_simulated,
        )
        advisories = advisories.model_copy(update={"routine_summary": routine, "primary": routine})

    # If air quality uses US_AQI, flag Stage 6 frontend compatibility notice honestly
    compatibility_notices: list[str] = []
    has_us_aqi = (air_quality is not None and str(air_quality.scale) == "US_AQI") or any(
        str(pt.scale) == "US_AQI" for pt in (forecast.air_quality_hourly if forecast else [])
    )
    if has_us_aqi:
        compatibility_notices.append(
            "Air quality uses US_AQI (Open-Meteo CAMS). Frontend Stage 5 category() currently "
            "supports 'India National AQI' only and must be extended for US AQI in Stage 6; "
            "US AQI is never relabeled as India National AQI."
        )

    forecast_payload = (
        ForecastPayload(
            hourly_weather=forecast.weather_hourly,
            daily_weather=forecast.weather_daily,
            hourly_air_quality=forecast.air_quality_hourly,
            daily_air_quality=forecast.air_quality_daily,
            weather_issue_time=forecast.weather_issue_time,
            air_quality_issue_time=forecast.air_quality_issue_time,
        )
        if forecast is not None
        else ForecastPayload()
    )

    return AnalysisResult(
        schema_version="1.0.0",
        mode=mode,
        scenario=scenario,
        location=location,
        generated_at=now_local,
        current=CurrentConditionsSnapshot(weather=weather, air_quality=air_quality),
        forecast=forecast_payload,
        data_quality=quality,
        advisories=advisories,
        current_evidence=current_evidence,
        sources=sources,
        warnings=all_warnings,
        compatibility_notices=compatibility_notices,
    )
