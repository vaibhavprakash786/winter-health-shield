"""Deterministic rule evaluation returning structured RuleEvidence records."""

from __future__ import annotations

from datetime import datetime

from winter_heart_shield.engine.thresholds import RuleDefinition, RuleSetConfig
from winter_heart_shield.models.advisory import RuleEvidence
from winter_heart_shield.models.air_quality import AirQualityObservation, AQIScale
from winter_heart_shield.models.weather import WeatherObservation


def _compare(value: float, operator: str, threshold: float) -> bool:
    if operator == "lt":
        return value < threshold
    if operator == "lte":
        return value <= threshold
    if operator == "gt":
        return value > threshold
    if operator == "gte":
        return value >= threshold
    return False


def evaluate_weather_point(
    *,
    temperature_c: float | None,
    apparent_temperature_c: float | None,
    temp_drop_6h_c: float | None,
    timestamp: datetime | None,
    rules: RuleSetConfig,
    source: str,
) -> list[RuleEvidence]:
    """Evaluate cold-weather rules on a single observation or forecast slot."""
    evidence: list[RuleEvidence] = []

    for rule_id, value in (
        ("SEVERE_COLD_TEMPERATURE_V1", temperature_c),
        ("COLD_TEMPERATURE_V1", temperature_c),
        ("LOW_APPARENT_TEMPERATURE_V1", apparent_temperature_c),
    ):
        rule = rules.get(rule_id)
        if rule is None or not rule.enabled:
            continue
        if value is None:
            evidence.append(
                RuleEvidence(
                    rule_id=rule.rule_id,
                    rule_version=rule.rule_version,
                    evaluable=False,
                    triggered=False,
                    metric=rule.input_metric,
                    actual_value=None,
                    threshold=rule.threshold,
                    unit=rule.required_unit,
                    timestamp=timestamp,
                    reason=f"Cannot evaluate {rule.name}: {rule.input_metric} is missing.",
                    source=source,
                )
            )
            continue

        triggered = _compare(value, rule.operator.value, rule.threshold)
        reason = (
            rule.explanation_template.format(value=round(value, 1), threshold=rule.threshold)
            if triggered
            else f"{rule.name}: {round(value, 1)}°C is above the {rule.threshold}°C threshold."
        )
        evidence.append(
            RuleEvidence(
                rule_id=rule.rule_id,
                rule_version=rule.rule_version,
                evaluable=True,
                triggered=triggered,
                metric=rule.input_metric,
                actual_value=round(value, 2),
                threshold=rule.threshold,
                unit=rule.required_unit,
                timestamp=timestamp,
                reason=reason,
                source=source,
            )
        )

    drop_rule = rules.get("RAPID_TEMPERATURE_DROP_V1")
    if drop_rule is not None and drop_rule.enabled:
        if temp_drop_6h_c is None or temperature_c is None:
            evidence.append(
                RuleEvidence(
                    rule_id=drop_rule.rule_id,
                    rule_version=drop_rule.rule_version,
                    evaluable=False,
                    triggered=False,
                    metric=drop_rule.input_metric,
                    actual_value=None,
                    threshold=drop_rule.threshold,
                    unit=drop_rule.required_unit,
                    timestamp=timestamp,
                    reason="Insufficient 6-hour lookback temperatures to evaluate rapid drop.",
                    source=source,
                )
            )
        else:
            max_end_temp = (
                drop_rule.secondary_threshold if drop_rule.secondary_threshold is not None else 12.0
            )
            triggered = temp_drop_6h_c >= drop_rule.threshold and temperature_c <= max_end_temp
            reason = (
                drop_rule.explanation_template.format(
                    value=round(temp_drop_6h_c, 1), threshold=drop_rule.threshold
                )
                if triggered
                else (
                    f"6-hour temperature change ({round(temp_drop_6h_c, 1)}°C drop, ending at "
                    f"{round(temperature_c, 1)}°C) does not meet rapid cooling criteria."
                )
            )
            evidence.append(
                RuleEvidence(
                    rule_id=drop_rule.rule_id,
                    rule_version=drop_rule.rule_version,
                    evaluable=True,
                    triggered=triggered,
                    metric=drop_rule.input_metric,
                    actual_value=round(temp_drop_6h_c, 2),
                    threshold=drop_rule.threshold,
                    unit=drop_rule.required_unit,
                    timestamp=timestamp,
                    reason=reason,
                    source=source,
                )
            )

    return evidence


def evaluate_air_quality_point(
    *,
    aqi: int | None,
    scale: AQIScale,
    pm25: float | None,
    timestamp: datetime | None,
    rules: RuleSetConfig,
    source: str,
) -> list[RuleEvidence]:
    """Evaluate air-quality rules strictly matching the available AQI scale."""
    evidence: list[RuleEvidence] = []

    aqi_rules: list[RuleDefinition] = [
        r for r in rules.enabled_rules() if r.category == "air_quality" and r.input_metric == "aqi"
    ]

    for rule in aqi_rules:
        if scale not in rule.supported_aqi_scales:
            # Skip cross-scale rules cleanly; record non-evaluability when scale is UNKNOWN
            if scale == AQIScale.UNKNOWN:
                evidence.append(
                    RuleEvidence(
                        rule_id=rule.rule_id,
                        rule_version=rule.rule_version,
                        evaluable=False,
                        triggered=False,
                        metric="aqi",
                        actual_value=aqi,
                        threshold=rule.threshold,
                        unit=rule.required_unit,
                        aqi_scale=scale,
                        timestamp=timestamp,
                        reason=f"Cannot evaluate {rule.rule_id}: AQI scale is unknown.",
                        source=source,
                    )
                )
            continue

        if aqi is None:
            evidence.append(
                RuleEvidence(
                    rule_id=rule.rule_id,
                    rule_version=rule.rule_version,
                    evaluable=False,
                    triggered=False,
                    metric="aqi",
                    actual_value=None,
                    threshold=rule.threshold,
                    unit=rule.required_unit,
                    aqi_scale=scale,
                    timestamp=timestamp,
                    reason=f"Cannot evaluate {rule.name}: AQI value is missing.",
                    source=source,
                )
            )
            continue

        triggered = _compare(float(aqi), rule.operator.value, rule.threshold)
        reason = (
            rule.explanation_template.format(value=aqi, threshold=int(rule.threshold))
            if triggered
            else f"{rule.name}: {scale.value} {aqi} is below {int(rule.threshold)}."
        )
        evidence.append(
            RuleEvidence(
                rule_id=rule.rule_id,
                rule_version=rule.rule_version,
                evaluable=True,
                triggered=triggered,
                metric="aqi",
                actual_value=aqi,
                threshold=int(rule.threshold),
                unit=rule.required_unit,
                aqi_scale=scale,
                timestamp=timestamp,
                reason=reason,
                source=source,
            )
        )

    pm_rule = rules.get("ELEVATED_PM25_V1")
    if pm_rule is not None and pm_rule.enabled:
        if pm25 is None:
            evidence.append(
                RuleEvidence(
                    rule_id=pm_rule.rule_id,
                    rule_version=pm_rule.rule_version,
                    evaluable=False,
                    triggered=False,
                    metric="pm25",
                    actual_value=None,
                    threshold=pm_rule.threshold,
                    unit=pm_rule.required_unit,
                    timestamp=timestamp,
                    reason="Cannot evaluate PM2.5 rule: PM2.5 concentration is missing.",
                    source=source,
                )
            )
        else:
            triggered = _compare(pm25, pm_rule.operator.value, pm_rule.threshold)
            reason = (
                pm_rule.explanation_template.format(
                    value=round(pm25, 1), threshold=pm_rule.threshold
                )
                if triggered
                else f"PM2.5 of {round(pm25, 1)} ug/m3 is below {pm_rule.threshold} ug/m3."
            )
            evidence.append(
                RuleEvidence(
                    rule_id=pm_rule.rule_id,
                    rule_version=pm_rule.rule_version,
                    evaluable=True,
                    triggered=triggered,
                    metric="pm25",
                    actual_value=round(pm25, 2),
                    threshold=pm_rule.threshold,
                    unit=pm_rule.required_unit,
                    timestamp=timestamp,
                    reason=reason,
                    source=source,
                )
            )

    return evidence


def evaluate_current_conditions(
    *,
    weather: WeatherObservation | None,
    air_quality: AirQualityObservation | None,
    rules: RuleSetConfig,
    weather_evaluable: bool = True,
    air_quality_evaluable: bool = True,
) -> list[RuleEvidence]:
    """Evaluate deterministic rules on current environmental conditions."""
    evidence: list[RuleEvidence] = []

    if weather is not None and weather_evaluable:
        evidence.extend(
            evaluate_weather_point(
                temperature_c=weather.temperature_c,
                apparent_temperature_c=weather.apparent_temperature_c,
                temp_drop_6h_c=None,
                timestamp=weather.observed_at,
                rules=rules,
                source=weather.provider_id,
            )
        )
    else:
        for rule_id in (
            "SEVERE_COLD_TEMPERATURE_V1",
            "COLD_TEMPERATURE_V1",
            "LOW_APPARENT_TEMPERATURE_V1",
        ):
            rule = rules.get(rule_id)
            if rule and rule.enabled:
                evidence.append(
                    RuleEvidence(
                        rule_id=rule.rule_id,
                        rule_version=rule.rule_version,
                        evaluable=False,
                        triggered=False,
                        metric=rule.input_metric,
                        actual_value=None,
                        threshold=rule.threshold,
                        unit=rule.required_unit,
                        timestamp=weather.observed_at if weather else None,
                        reason=f"Current {rule.name} not evaluable (weather missing or stale).",
                        source=weather.provider_id if weather else "unavailable",
                    )
                )

    if air_quality is not None and air_quality_evaluable:
        evidence.extend(
            evaluate_air_quality_point(
                aqi=air_quality.aqi,
                scale=air_quality.scale,
                pm25=air_quality.pollutants.pm25,
                timestamp=air_quality.observed_at,
                rules=rules,
                source=air_quality.provider_id,
            )
        )
    else:
        pm_rule = rules.get("ELEVATED_PM25_V1")
        if pm_rule and pm_rule.enabled:
            evidence.append(
                RuleEvidence(
                    rule_id=pm_rule.rule_id,
                    rule_version=pm_rule.rule_version,
                    evaluable=False,
                    triggered=False,
                    metric="pm25",
                    actual_value=None,
                    threshold=pm_rule.threshold,
                    unit=pm_rule.required_unit,
                    timestamp=air_quality.observed_at if air_quality else None,
                    reason="Current air-quality rules not evaluable (AQI missing or stale).",
                    source=air_quality.provider_id if air_quality else "unavailable",
                )
            )

    return evidence
