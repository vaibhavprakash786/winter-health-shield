"""Time-series validation, sorting, duplicate removal, and gap detection."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from winter_heart_shield.exceptions import DataNormalizationError
from winter_heart_shield.models.response import EngineWarning
from winter_heart_shield.utils.time_utils import parse_iso_datetime


@dataclass(frozen=True, slots=True)
class IndexedTimestamp:
    """Original array index paired with normalized timezone-aware datetime."""

    source_index: int
    timestamp: datetime


@dataclass(frozen=True, slots=True)
class TimeSeriesAlignment:
    """Normalized chronological timeline plus interval/gap metadata."""

    entries: list[IndexedTimestamp]
    interval_ends: list[datetime | None]
    detected_cadence_minutes: int | None
    has_gaps: bool
    warnings: list[EngineWarning]


def align_time_series(
    raw_times: list[str],
    *,
    location_tz: ZoneInfo,
    expected_cadence_minutes: int = 60,
    series_name: str = "hourly",
) -> TimeSeriesAlignment:
    """Parse, sort, deduplicate, and compute half-open [start, end) intervals."""
    warnings: list[EngineWarning] = []
    seen_utc: set[datetime] = set()
    parsed_items: list[IndexedTimestamp] = []
    was_out_of_order = False
    prev_utc: datetime | None = None

    for idx, raw in enumerate(raw_times):
        try:
            dt = parse_iso_datetime(raw, default_tz=location_tz)
        except DataNormalizationError:
            warnings.append(
                EngineWarning(
                    code="INVALID_FORECAST_TIMESTAMP",
                    message=f"Dropped {series_name} entry at index {idx} due to invalid timestamp.",
                    severity="warning",
                    field=f"{series_name}.time[{idx}]",
                )
            )
            continue

        local_dt = dt.astimezone(location_tz)
        utc_dt = dt.astimezone(UTC)
        if utc_dt in seen_utc:
            warnings.append(
                EngineWarning(
                    code="DUPLICATE_FORECAST_TIMESTAMP",
                    message=f"Skipped duplicate {series_name} timestamp {local_dt.isoformat()}.",
                    severity="warning",
                    field=f"{series_name}.time",
                )
            )
            continue
        seen_utc.add(utc_dt)

        if prev_utc is not None and utc_dt < prev_utc:
            was_out_of_order = True
        prev_utc = utc_dt
        parsed_items.append(IndexedTimestamp(source_index=idx, timestamp=local_dt))

    if was_out_of_order:
        parsed_items.sort(key=lambda item: item.timestamp.astimezone(UTC))
        warnings.append(
            EngineWarning(
                code="OUT_OF_ORDER_FORECAST",
                message=f"Sorted out-of-order timestamps in {series_name} series.",
                severity="warning",
                field=f"{series_name}.time",
            )
        )

    expected_delta = timedelta(minutes=expected_cadence_minutes)
    deltas: list[timedelta] = []
    has_gaps = False

    for i in range(len(parsed_items) - 1):
        delta = parsed_items[i + 1].timestamp.astimezone(UTC) - parsed_items[
            i
        ].timestamp.astimezone(UTC)
        deltas.append(delta)
        if delta != expected_delta:
            has_gaps = True

    if has_gaps:
        warnings.append(
            EngineWarning(
                code="FORECAST_TIME_GAP",
                message=(
                    f"Detected irregular spacing or missing intervals in {series_name} forecast; "
                    "advisory windows will not merge across gaps."
                ),
                severity="warning",
                field=f"{series_name}.time",
            )
        )

    # Determine interval ends strictly from consecutive slots when cadence matches.
    uniform_cadence = bool(deltas) and all(d == expected_delta for d in deltas)
    interval_ends: list[datetime | None] = []
    for i, item in enumerate(parsed_items):
        if i < len(parsed_items) - 1:
            next_ts = parsed_items[i + 1].timestamp
            delta = next_ts.astimezone(UTC) - item.timestamp.astimezone(UTC)
            if delta == expected_delta:
                interval_ends.append(next_ts)
            else:
                # Close slot preceding a gap at expected cadence without bridging the gap
                interval_ends.append(
                    (item.timestamp.astimezone(UTC) + expected_delta).astimezone(location_tz)
                )
        else:
            # Final slot: apply documented provider cadence only if series cadence is consistent
            if len(parsed_items) == 1 or uniform_cadence or not has_gaps:
                interval_ends.append(
                    (item.timestamp.astimezone(UTC) + expected_delta).astimezone(location_tz)
                )
            else:
                interval_ends.append(None)

    return TimeSeriesAlignment(
        entries=parsed_items,
        interval_ends=interval_ends,
        detected_cadence_minutes=expected_cadence_minutes
        if (uniform_cadence or len(parsed_items) <= 1)
        else None,
        has_gaps=has_gaps,
        warnings=warnings,
    )
