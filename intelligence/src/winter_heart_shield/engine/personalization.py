"""Optional non-clinical reminder personalization using fictional profile context."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from winter_heart_shield.models.advisory import AdvisoryPriority
from winter_heart_shield.models.profile import (
    ActivityPreference,
    HealthCondition,
    ProfileContext,
)


def _activity_overlaps_window(
    activity: ActivityPreference,
    window_start: datetime,
    window_end: datetime,
    tz: ZoneInfo,
) -> bool:
    if activity == ActivityPreference.NO_PREFERENCE:
        return False

    local_start = window_start.astimezone(tz)
    local_end = window_end.astimezone(tz)
    start_hour = local_start.hour + local_start.minute / 60.0
    end_hour = local_end.hour + local_end.minute / 60.0
    # If window spans >= 12 hours or crosses midnight, treat all daytime bands as overlapping
    if (
        local_end - local_start
    ).total_seconds() >= 12 * 3600 or local_end.date() > local_start.date():
        return True

    ranges = {
        ActivityPreference.MORNING: (5.0, 11.0),
        ActivityPreference.AFTERNOON: (11.0, 17.0),
        ActivityPreference.EVENING: (17.0, 22.0),
    }
    band_start, band_end = ranges[activity]
    return start_hour < band_end and end_hour > band_start


def build_personalization_note(
    *,
    profile: ProfileContext | None,
    priority: AdvisoryPriority,
    window_start: datetime,
    window_end: datetime,
    location_tz: ZoneInfo,
) -> str | None:
    """Tailor general precautionary wording without making any medical claims.

    Returns None when no profile is provided. Never predicts disease, calculates
    clinical risk, recommends medication, or guarantees safety.
    """
    if profile is None or priority == AdvisoryPriority.ROUTINE:
        return None

    notes: list[str] = []

    if _activity_overlaps_window(
        profile.activity_preference, window_start, window_end, location_tz
    ):
        notes.append(
            f"This window overlaps your preferred {profile.activity_preference.value.lower()} "
            "outdoor time; consider shifting outdoor plans to milder hours."
        )

    has_disclosed_context = any(
        c
        not in {
            HealthCondition.NO_KNOWN_CONDITIONS,
            HealthCondition.PREFER_NOT_TO_DISCLOSE,
        }
        for c in profile.conditions
    )
    is_older_adult = profile.age is not None and profile.age >= 60

    if is_older_adult or has_disclosed_context:
        notes.append(
            "Because you selected extra sensitivity context, allow extra warm-up time indoors "
            "and follow your clinician's existing guidance."
        )

    if profile.family_alert_opt_in:
        notes.append("Optional family check-in preference is enabled on your profile.")

    if not notes:
        return None
    return " ".join(notes)
