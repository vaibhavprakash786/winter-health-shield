"""Forecast window analysis and advance-advisory generation algorithm."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from winter_heart_shield.engine.explanations import build_advisory_copy
from winter_heart_shield.engine.personalization import build_personalization_note
from winter_heart_shield.engine.rules import (
    evaluate_air_quality_point,
    evaluate_weather_point,
)
from winter_heart_shield.engine.thresholds import RuleSetConfig
from winter_heart_shield.models.advisory import (
    AdvisoryCollection,
    AdvisoryPriority,
    AdvisoryStatus,
    EnvironmentalAdvisory,
    RuleEvidence,
)
from winter_heart_shield.models.air_quality import HourlyAirQualityPoint
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.weather import HourlyWeatherPoint
from winter_heart_shield.utils.identifiers import deterministic_advisory_id

_PRIORITY_RANK: dict[AdvisoryPriority, int] = {
    AdvisoryPriority.ROUTINE: 0,
    AdvisoryPriority.CAUTION: 1,
    AdvisoryPriority.ELEVATED: 2,
}


@dataclass(slots=True)
class _SlotEvaluation:
    start: datetime
    end: datetime
    coverage_complete: bool
    group: str | None  # "cold", "air_quality", "combined", or None
    priority: AdvisoryPriority
    primary_rule_id: str | None
    primary_rule_version: str | None
    has_cold: bool
    has_aqi: bool
    evidence: list[RuleEvidence]


def _compute_6h_temp_drop(
    weather_points: list[HourlyWeatherPoint],
    index: int,
    *,
    lookback_hours: int = 6,
) -> float | None:
    """Compute max temperature drop within (t - lookback_hours, t) using exact UTC times."""
    current = weather_points[index]
    if current.temperature_c is None:
        return None
    curr_utc = current.valid_at.astimezone(UTC)
    window_floor = curr_utc - timedelta(hours=lookback_hours)

    earlier_temps: list[float] = []
    for j in range(index - 1, -1, -1):
        prev = weather_points[j]
        prev_utc = prev.valid_at.astimezone(UTC)
        if prev_utc < window_floor:
            break
        if prev_utc < curr_utc and prev.temperature_c is not None:
            earlier_temps.append(prev.temperature_c)

    if not earlier_temps:
        return None
    drop = max(earlier_temps) - current.temperature_c
    return round(max(0.0, drop), 2)


def _classify_slot(
    *,
    wx_evidence: list[RuleEvidence],
    aq_evidence: list[RuleEvidence],
    rules: RuleSetConfig,
    timestamp: datetime,
) -> tuple[str | None, AdvisoryPriority, str | None, str | None, bool, bool, list[RuleEvidence]]:
    combined_ev = [*wx_evidence, *aq_evidence]
    cold_triggered = [ev for ev in wx_evidence if ev.triggered]
    aq_triggered = [ev for ev in aq_evidence if ev.triggered]

    has_cold = bool(cold_triggered)
    has_aqi = bool(aq_triggered)

    if has_cold and has_aqi:
        combo_rule = rules.get("COMBINED_COLD_AQI_V1")
        if combo_rule and combo_rule.enabled:
            combo_ev = RuleEvidence(
                rule_id=combo_rule.rule_id,
                rule_version=combo_rule.rule_version,
                evaluable=True,
                triggered=True,
                metric=combo_rule.input_metric,
                actual_value=1,
                threshold=1,
                unit=combo_rule.required_unit,
                timestamp=timestamp,
                reason=combo_rule.explanation_template,
                source=combo_rule.source,
            )
            combined_ev.append(combo_ev)
            return (
                "combined",
                combo_rule.priority,
                combo_rule.rule_id,
                combo_rule.rule_version,
                True,
                True,
                combined_ev,
            )

    if has_cold:
        best_rule = None
        best_rank = -1
        for ev in cold_triggered:
            rule_def = rules.get(ev.rule_id)
            if rule_def is not None:
                rank = _PRIORITY_RANK[rule_def.priority]
                if rank > best_rank:
                    best_rank = rank
                    best_rule = rule_def
        assert best_rule is not None
        return (
            "cold",
            best_rule.priority,
            best_rule.rule_id,
            best_rule.rule_version,
            True,
            False,
            combined_ev,
        )

    if has_aqi:
        best_rule = None
        best_rank = -1
        for ev in aq_triggered:
            rule_def = rules.get(ev.rule_id)
            if rule_def is not None:
                rank = _PRIORITY_RANK[rule_def.priority]
                if rank > best_rank:
                    best_rank = rank
                    best_rule = rule_def
        assert best_rule is not None
        return (
            "air_quality",
            best_rule.priority,
            best_rule.rule_id,
            best_rule.rule_version,
            False,
            True,
            combined_ev,
        )

    return None, AdvisoryPriority.ROUTINE, None, None, False, False, combined_ev


def _build_advisory_from_run(
    run: list[_SlotEvaluation],
    *,
    location: ResolvedLocation,
    location_tz: ZoneInfo,
    now_utc: datetime,
    issued_at: datetime,
    profile: ProfileContext | None,
    cold_spell_rule_enabled: bool,
    cold_spell_min_hours: int,
    is_simulated: bool,
) -> EnvironmentalAdvisory:
    first = run[0]
    last = run[-1]
    assert first.group is not None
    assert first.primary_rule_id is not None
    assert first.primary_rule_version is not None

    window_start = first.start.astimezone(location_tz)
    window_end = last.end.astimezone(location_tz)
    start_utc = window_start.astimezone(UTC)
    end_utc = window_end.astimezone(UTC)

    duration_minutes = max(0, int((end_utc - start_utc).total_seconds() // 60))
    is_active = start_utc <= now_utc < end_utc
    status = AdvisoryStatus.ACTIVE if is_active else AdvisoryStatus.UPCOMING
    lead_minutes = 0 if is_active else max(0, int((start_utc - now_utc).total_seconds() // 60))
    lead_hours = round(lead_minutes / 60.0, 2)

    all_evidence: list[RuleEvidence] = []
    for slot in run:
        all_evidence.extend(ev for ev in slot.evidence if ev.triggered)

    cold_spell = (
        cold_spell_rule_enabled
        and all(s.has_cold for s in run)
        and duration_minutes >= cold_spell_min_hours * 60
    )

    priority = first.priority
    if cold_spell and _PRIORITY_RANK[AdvisoryPriority.ELEVATED] > _PRIORITY_RANK[priority]:
        priority = AdvisoryPriority.ELEVATED

    coverage_complete = all(s.coverage_complete for s in run)
    title, reason, factors, precautions = build_advisory_copy(
        group=first.group,
        priority=priority,
        is_active=is_active,
        cold_spell=cold_spell,
        evidence=all_evidence,
        window_start=window_start,
        window_end=window_end,
        tz=location_tz,
    )
    personalization_note = build_personalization_note(
        profile=profile,
        priority=priority,
        window_start=window_start,
        window_end=window_end,
        location_tz=location_tz,
    )

    adv_id = deterministic_advisory_id(
        location_key=location.location_key,
        rule_id=first.primary_rule_id,
        rule_version=first.primary_rule_version,
        window_start=window_start,
        window_end=window_end,
    )

    return EnvironmentalAdvisory(
        id=adv_id,
        rule_id=first.primary_rule_id,
        rule_version=first.primary_rule_version,
        status=status,
        priority=priority,
        title=title,
        reason=reason,
        factors=factors,
        window_start=window_start,
        window_end=window_end,
        duration_minutes=duration_minutes,
        lead_time_minutes=lead_minutes,
        lead_time_hours=lead_hours,
        issued_at=issued_at.astimezone(location_tz),
        expires_at=window_end,
        cold_spell=cold_spell,
        coverage_complete=coverage_complete,
        precautions=precautions,
        evidence=all_evidence,
        personalization_note=personalization_note,
        is_simulated=is_simulated,
    )


def analyze_forecast_windows(
    *,
    forecast: NormalizedForecast,
    location: ResolvedLocation,
    now: datetime,
    rules: RuleSetConfig,
    weather_provider_id: str,
    air_quality_provider_id: str,
    profile: ProfileContext | None = None,
    is_simulated: bool = False,
    allow_forecast_evaluation: bool = True,
) -> AdvisoryCollection:
    """Scan hourly forecasts, merge contiguous compatible triggers, and split active/upcoming."""
    if not allow_forecast_evaluation:
        return AdvisoryCollection()

    location_tz = ZoneInfo(location.timezone)
    now_utc = now.astimezone(UTC)
    issued_at = now.astimezone(location_tz)

    # Index weather and air quality points chronologically by UTC instant
    wx_sorted = sorted(forecast.weather_hourly, key=lambda p: p.valid_at.astimezone(UTC))
    aq_sorted = sorted(forecast.air_quality_hourly, key=lambda p: p.valid_at.astimezone(UTC))

    wx_by_utc: dict[datetime, tuple[int, HourlyWeatherPoint]] = {
        pt.valid_at.astimezone(UTC): (idx, pt) for idx, pt in enumerate(wx_sorted)
    }
    aq_by_utc: dict[datetime, HourlyAirQualityPoint] = {
        pt.valid_at.astimezone(UTC): pt for pt in aq_sorted
    }

    all_instants = sorted(set(wx_by_utc.keys()) | set(aq_by_utc.keys()))
    if not all_instants:
        return AdvisoryCollection()

    persistent_rule = rules.get("PERSISTENT_COLD_SPELL_V1")
    cold_spell_enabled = bool(persistent_rule and persistent_rule.enabled)
    cold_spell_min_hours = persistent_rule.min_duration_hours if persistent_rule else 6

    slot_evaluations: list[_SlotEvaluation] = []
    for instant_utc in all_instants:
        wx_pair = wx_by_utc.get(instant_utc)
        aq_pt = aq_by_utc.get(instant_utc)

        wx_idx, wx_pt = wx_pair if wx_pair is not None else (-1, None)
        start_local = instant_utc.astimezone(location_tz)

        wx_end = wx_pt.interval_end.astimezone(UTC) if (wx_pt and wx_pt.interval_end) else None
        aq_end = aq_pt.interval_end.astimezone(UTC) if (aq_pt and aq_pt.interval_end) else None

        if wx_end is not None and aq_end is not None:
            end_utc = min(wx_end, aq_end)
            coverage_complete = True
        elif wx_end is not None or aq_end is not None:
            resolved_end = wx_end if wx_end is not None else aq_end
            assert resolved_end is not None
            end_utc = resolved_end
            coverage_complete = True
        else:
            # Final slot after irregular gap without reliable cadence end
            end_utc = instant_utc + timedelta(minutes=60)
            coverage_complete = False

        # Exclude expired intervals strictly: [start, end)
        if end_utc <= now_utc:
            continue

        wx_ev: list[RuleEvidence] = []
        if wx_pt is not None:
            drop_6h = _compute_6h_temp_drop(wx_sorted, wx_idx, lookback_hours=6)
            wx_ev = evaluate_weather_point(
                temperature_c=wx_pt.temperature_c,
                apparent_temperature_c=wx_pt.apparent_temperature_c,
                temp_drop_6h_c=drop_6h,
                timestamp=start_local,
                rules=rules,
                source=weather_provider_id,
            )

        aq_ev: list[RuleEvidence] = []
        if aq_pt is not None:
            aq_ev = evaluate_air_quality_point(
                aqi=aq_pt.aqi,
                scale=aq_pt.scale,
                pm25=aq_pt.pollutants.pm25,
                timestamp=start_local,
                rules=rules,
                source=air_quality_provider_id,
            )

        group, priority, rule_id, rule_ver, has_cold, has_aqi, evidence = _classify_slot(
            wx_evidence=wx_ev,
            aq_evidence=aq_ev,
            rules=rules,
            timestamp=start_local,
        )
        slot_evaluations.append(
            _SlotEvaluation(
                start=start_local,
                end=end_utc.astimezone(location_tz),
                coverage_complete=coverage_complete,
                group=group,
                priority=priority,
                primary_rule_id=rule_id,
                primary_rule_version=rule_ver,
                has_cold=has_cold,
                has_aqi=has_aqi,
                evidence=evidence,
            )
        )

    # Merge strictly contiguous half-open intervals [start, end) with matching (group, priority)
    merged_runs: list[list[_SlotEvaluation]] = []
    current_run: list[_SlotEvaluation] = []

    for slot in slot_evaluations:
        if slot.group is None:
            if current_run:
                merged_runs.append(current_run)
                current_run = []
            continue

        if not current_run:
            current_run = [slot]
            continue

        prev = current_run[-1]
        is_contiguous = prev.end.astimezone(UTC) == slot.start.astimezone(UTC)
        is_compatible = (prev.group == slot.group) and (prev.priority == slot.priority)
        if is_contiguous and is_compatible:
            current_run.append(slot)
        else:
            merged_runs.append(current_run)
            current_run = [slot]

    if current_run:
        merged_runs.append(current_run)

    # Detect persistent cold runs across contiguous cold slots (even across priority changes)
    cold_run_spans: list[tuple[datetime, datetime]] = []
    cold_streak_start: datetime | None = None
    cold_streak_end: datetime | None = None
    for slot in slot_evaluations:
        if slot.has_cold:
            if cold_streak_start is None:
                cold_streak_start = slot.start.astimezone(UTC)
                cold_streak_end = slot.end.astimezone(UTC)
            elif cold_streak_end == slot.start.astimezone(UTC):
                cold_streak_end = slot.end.astimezone(UTC)
            else:
                if (
                    cold_streak_start is not None
                    and cold_streak_end is not None
                    and (cold_streak_end - cold_streak_start).total_seconds()
                    >= cold_spell_min_hours * 3600
                ):
                    cold_run_spans.append((cold_streak_start, cold_streak_end))
                cold_streak_start = slot.start.astimezone(UTC)
                cold_streak_end = slot.end.astimezone(UTC)
        else:
            if (
                cold_streak_start is not None
                and cold_streak_end is not None
                and (cold_streak_end - cold_streak_start).total_seconds()
                >= cold_spell_min_hours * 3600
            ):
                cold_run_spans.append((cold_streak_start, cold_streak_end))
            cold_streak_start = None
            cold_streak_end = None

    if (
        cold_streak_start is not None
        and cold_streak_end is not None
        and (cold_streak_end - cold_streak_start).total_seconds() >= cold_spell_min_hours * 3600
    ):
        cold_run_spans.append((cold_streak_start, cold_streak_end))

    active: list[EnvironmentalAdvisory] = []
    upcoming: list[EnvironmentalAdvisory] = []

    for run in merged_runs:
        adv = _build_advisory_from_run(
            run,
            location=location,
            location_tz=location_tz,
            now_utc=now_utc,
            issued_at=issued_at,
            profile=profile,
            cold_spell_rule_enabled=cold_spell_enabled,
            cold_spell_min_hours=cold_spell_min_hours,
            is_simulated=is_simulated,
        )
        # Apply multi-priority cold spell flag if window sits inside a >=6h contiguous cold streak
        adv_start_utc = adv.window_start.astimezone(UTC)
        adv_end_utc = adv.window_end.astimezone(UTC)
        in_persistent_cold = any(
            span_start <= adv_start_utc and adv_end_utc <= span_end
            for span_start, span_end in cold_run_spans
        )
        if (
            cold_spell_enabled
            and all(s.has_cold for s in run)
            and in_persistent_cold
            and not adv.cold_spell
        ):
            adv = adv.model_copy(update={"cold_spell": True})

        if adv.status == AdvisoryStatus.ACTIVE:
            active.append(adv)
        elif adv.status == AdvisoryStatus.UPCOMING:
            upcoming.append(adv)

    # Select primary advisory deterministically: active elevated > active caution > upcoming
    all_candidates = [*active, *upcoming]
    primary: EnvironmentalAdvisory | None = None
    if all_candidates:
        primary = min(
            all_candidates,
            key=lambda a: (
                0 if a.status == AdvisoryStatus.ACTIVE else 1,
                -_PRIORITY_RANK[a.priority],
                a.lead_time_minutes,
                a.window_start.astimezone(UTC),
            ),
        )

    return AdvisoryCollection(
        active=active,
        upcoming=upcoming,
        primary=primary,
        routine_summary=None,
    )
