"""Human-readable environmental explanations and frontend-aligned precautions."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo

from winter_heart_shield.models.advisory import (
    AdvisoryPrecaution,
    AdvisoryPriority,
    RuleEvidence,
)

PrecautionIcon = Literal["clock", "air", "layers", "care", "check"]

# Precaution icon keys strictly match frontend/src/components/dashboard/AdvisoryCard.tsx
_PRECAUTION_TEXT: dict[PrecautionIcon, str] = {
    "layers": "If you go out in the cold, wear warm layers, gloves and a hat.",
    "clock": "Consider postponing early outdoor plans during unusual cold.",
    "air": "When air quality is poor, consider reducing strenuous outdoor activity.",
    "care": "Follow the guidance your clinician has given you.",
    "check": "Check local weather and air quality before heading out.",
}


def format_local_window(start: datetime, end: datetime, tz: ZoneInfo) -> str:
    """Format start/end timestamps in local location timezone."""
    s = start.astimezone(tz)
    e = end.astimezone(tz)
    if s.date() == e.date():
        return f"{s.strftime('%d %b %Y, %H:%M')}–{e.strftime('%H:%M')} ({tz.key})"
    return f"{s.strftime('%d %b %H:%M')}–{e.strftime('%d %b %H:%M')} ({tz.key})"


def build_advisory_copy(
    *,
    group: str,
    priority: AdvisoryPriority,
    is_active: bool,
    cold_spell: bool,
    evidence: list[RuleEvidence],
    window_start: datetime,
    window_end: datetime,
    tz: ZoneInfo,
) -> tuple[str, str, list[str], list[AdvisoryPrecaution]]:
    """Build deterministic title, plain-language reason, factors, and precautions."""
    triggered = [ev for ev in evidence if ev.triggered]
    min_temp = min(
        (
            float(ev.actual_value)
            for ev in triggered
            if ev.metric in {"temperature_c", "apparent_temperature_c"}
            and isinstance(ev.actual_value, int | float)
        ),
        default=None,
    )
    max_aqi_ev = max(
        (ev for ev in triggered if ev.metric == "aqi" and isinstance(ev.actual_value, int | float)),
        key=lambda e: float(e.actual_value or 0),
        default=None,
    )
    max_pm25 = max(
        (
            float(ev.actual_value)
            for ev in triggered
            if ev.metric == "pm25" and isinstance(ev.actual_value, int | float)
        ),
        default=None,
    )

    factors: list[str] = []
    precaution_keys: list[PrecautionIcon] = []
    timing_label = "Active now" if is_active else "Upcoming window"
    window_str = format_local_window(window_start, window_end, tz)

    if group == "combined":
        title = (
            "Cold conditions and elevated air pollution active"
            if is_active
            else "Cold conditions and elevated air pollution ahead"
        )
        parts: list[str] = []
        if min_temp is not None:
            parts.append(f"temperatures reaching {min_temp:.1f}°C")
            factors.append("Cold temperatures")
        if max_aqi_ev is not None:
            scale_label = (
                "US AQI" if str(max_aqi_ev.aqi_scale) == "US_AQI" else "India National AQI"
            )
            parts.append(f"{scale_label} up to {int(float(max_aqi_ev.actual_value or 0))}")
            factors.append("Elevated air pollution")
        elif max_pm25 is not None:
            parts.append(f"PM2.5 up to {max_pm25:.1f} ug/m3")
            factors.append("Elevated PM2.5")
        if cold_spell:
            factors.append("Extended cold period")
        detail = " and ".join(parts) if parts else "cold and poor air quality conditions"
        reason = f"{timing_label} ({window_str}): forecast shows {detail}."
        precaution_keys = ["clock", "air", "layers", "care"]
    elif group == "cold":
        if cold_spell:
            title = "Extended cold spell active" if is_active else "Extended cold spell ahead"
            factors.append("Persistent cold")
        elif priority == AdvisoryPriority.ELEVATED:
            title = (
                "Unusually cold conditions active"
                if is_active
                else "Unusually cold conditions ahead"
            )
            factors.append("Low temperatures")
        else:
            title = "Cold weather advisory active" if is_active else "Cold weather window ahead"
            factors.append("Cool temperatures")

        if any(ev.rule_id == "RAPID_TEMPERATURE_DROP_V1" for ev in triggered):
            factors.append("Rapid temperature drop")
        if any(ev.rule_id == "LOW_APPARENT_TEMPERATURE_V1" for ev in triggered):
            factors.append("Wind chill")

        temp_note = (
            f"temperatures as low as {min_temp:.1f}°C"
            if min_temp is not None
            else "cold temperatures"
        )
        reason = f"{timing_label} ({window_str}): forecast indicates {temp_note}."
        precaution_keys = ["layers", "clock", "care"]
    elif group == "air_quality":
        title = (
            "Elevated air pollution active" if is_active else "Elevated air pollution window ahead"
        )
        if max_aqi_ev is not None:
            scale_label = (
                "US AQI" if str(max_aqi_ev.aqi_scale) == "US_AQI" else "India National AQI"
            )
            factors.append(f"Elevated {scale_label}")
            reason = (
                f"{timing_label} ({window_str}): {scale_label} forecast reaches "
                f"{int(float(max_aqi_ev.actual_value or 0))}."
            )
        elif max_pm25 is not None:
            factors.append("Elevated PM2.5")
            reason = (
                f"{timing_label} ({window_str}): PM2.5 concentration reaches {max_pm25:.1f} ug/m3."
            )
        else:
            factors.append("Elevated air pollution")
            reason = f"{timing_label} ({window_str}): elevated air pollution forecast."
        precaution_keys = ["air", "check", "care"]
    else:
        title = "Routine environmental conditions"
        factors = ["No active weather or AQI triggers"]
        reason = (
            f"Evaluated forecast window ({window_str}) remains within routine environmental "
            "thresholds. Check local updates before outdoor plans."
        )
        precaution_keys = ["check", "care"]

    # Deduplicate factors preserving order
    unique_factors = list(dict.fromkeys(factors))
    precautions = [
        AdvisoryPrecaution(icon=key, text=_PRECAUTION_TEXT[key]) for key in precaution_keys
    ]
    return title, reason, unique_factors, precautions
