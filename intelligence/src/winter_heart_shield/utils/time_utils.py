"""Deterministic clock, timezone, and ISO-8601 timestamp utilities."""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta
from typing import Protocol
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from winter_heart_shield.exceptions import DataNormalizationError

# Strict ISO-8601 timestamp regex (requires explicit time; offset optional with fallback tz)
_ISO_DATETIME_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$"
)


class Clock(Protocol):
    """Injectable clock interface so evaluation never relies on wall time."""

    def now(self) -> datetime:
        """Return the current timezone-aware UTC datetime."""


class SystemClock:
    """Production clock returning current UTC time."""

    def now(self) -> datetime:
        return datetime.now(UTC)


class FixedClock:
    """Deterministic clock for testing and reproducible offline scenarios."""

    def __init__(self, current_time: datetime | str) -> None:
        if isinstance(current_time, str):
            parsed = parse_iso_datetime(current_time, require_offset=True)
            self._current = parsed.astimezone(UTC)
        else:
            if current_time.tzinfo is None:
                raise ValueError("FixedClock requires a timezone-aware datetime.")
            self._current = current_time.astimezone(UTC)

    def now(self) -> datetime:
        return self._current


def resolve_zoneinfo(tz_name: str) -> ZoneInfo:
    """Validate and resolve an IANA timezone name."""
    cleaned = tz_name.strip()
    if not cleaned:
        raise DataNormalizationError("Timezone name cannot be empty.")
    try:
        return ZoneInfo(cleaned)
    except ZoneInfoNotFoundError as exc:
        raise DataNormalizationError(
            f"Unknown IANA timezone '{tz_name}'.",
            details={"timezone": tz_name},
        ) from exc


def parse_iso_datetime(
    value: str,
    *,
    default_tz: ZoneInfo | None = None,
    require_offset: bool = False,
) -> datetime:
    """Parse an ISO-8601 timestamp string into a timezone-aware datetime."""
    if not isinstance(value, str) or not _ISO_DATETIME_RE.match(value.strip()):
        raise DataNormalizationError(
            f"Invalid ISO-8601 timestamp: {value!r}",
            details={"timestamp": str(value)},
        )

    cleaned = value.strip()
    try:
        parsed = datetime.fromisoformat(cleaned)
    except ValueError as exc:
        raise DataNormalizationError(
            f"Invalid calendar timestamp: {value!r}",
            details={"timestamp": cleaned},
        ) from exc

    if parsed.tzinfo is None:
        if require_offset or default_tz is None:
            raise DataNormalizationError(
                f"Timestamp lacks timezone offset and no location timezone was provided: {value!r}",
                details={"timestamp": cleaned},
            )
        # Disambiguate DST folds deterministically (fold=0); Asia/Kolkata has no DST.
        return parsed.replace(tzinfo=default_tz)
    return parsed


def to_utc(dt: datetime) -> datetime:
    """Convert a timezone-aware datetime to UTC."""
    if dt.tzinfo is None:
        raise DataNormalizationError("Cannot convert naive datetime to UTC.")
    return dt.astimezone(UTC)


def to_timezone(dt: datetime, tz: str | ZoneInfo) -> datetime:
    """Convert a timezone-aware datetime to the target IANA timezone."""
    if dt.tzinfo is None:
        raise DataNormalizationError("Cannot convert naive datetime between timezones.")
    zone = resolve_zoneinfo(tz) if isinstance(tz, str) else tz
    return dt.astimezone(zone)


def format_iso(dt: datetime, tz: str | ZoneInfo | None = None) -> str:
    """Format a timezone-aware datetime as ISO-8601 with explicit offset."""
    if dt.tzinfo is None:
        raise DataNormalizationError("Cannot serialize naive datetime as ISO-8601 with offset.")
    target = to_timezone(dt, tz) if tz is not None else dt
    # Strip sub-second microseconds when zero for clean API output
    if target.microsecond == 0:
        target = target.replace(microsecond=0)
    return target.isoformat()


def add_minutes(dt: datetime, minutes: int) -> datetime:
    """Add minutes safely in UTC and convert back to original timezone."""
    if dt.tzinfo is None:
        raise DataNormalizationError("Naive datetime not supported.")
    shifted_utc = dt.astimezone(UTC) + timedelta(minutes=minutes)
    return shifted_utc.astimezone(dt.tzinfo)
