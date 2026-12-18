"""Unit tests for unit conversions, AQI scales, timestamp parsing, and alignment."""

from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from winter_heart_shield.exceptions import DataNormalizationError, UnsupportedAQIScaleError
from winter_heart_shield.models.air_quality import AQIScale, classify_aqi
from winter_heart_shield.normalization.timestamps import align_time_series
from winter_heart_shield.normalization.units import (
    parse_aqi_scale,
    parse_finite_float,
    to_celsius,
    to_kmh,
    validate_aqi_value,
    validate_humidity,
    validate_pollutant_ugm3,
)
from winter_heart_shield.utils.identifiers import deterministic_advisory_id, wmo_code_description
from winter_heart_shield.utils.time_utils import (
    FixedClock,
    add_minutes,
    format_iso,
    parse_iso_datetime,
    resolve_zoneinfo,
    to_timezone,
    to_utc,
)


def test_temperature_conversions_and_zero_preservation() -> None:
    assert to_celsius(0) == 0.0
    assert to_celsius(0.0, unit="celsius") == 0.0
    assert to_celsius(32.0, unit="fahrenheit") == 0.0
    assert to_celsius(273.15, unit="K") == 0.0
    assert to_celsius(None) is None

    with pytest.raises(DataNormalizationError):
        to_celsius(float("nan"))
    with pytest.raises(DataNormalizationError):
        to_celsius(float("inf"))
    with pytest.raises(DataNormalizationError):
        to_celsius(True)
    with pytest.raises(DataNormalizationError):
        to_celsius(20, unit="rankine")


def test_wind_humidity_and_pollutants() -> None:
    assert to_kmh(0.0) == 0.0
    assert to_kmh(10.0, unit="m/s") == 36.0
    assert to_kmh(10.0, unit="mph") == 16.09
    assert to_kmh(10.0, unit="knots") == 18.52
    assert to_kmh(None) is None
    with pytest.raises(DataNormalizationError):
        to_kmh(-1.0)
    with pytest.raises(DataNormalizationError):
        to_kmh(5.0, unit="furlongs/fortnight")

    assert validate_humidity(0) == 0.0
    assert validate_humidity(100) == 100.0
    assert validate_humidity(None) is None
    with pytest.raises(DataNormalizationError):
        validate_humidity(105)
    with pytest.raises(DataNormalizationError):
        validate_humidity(-2)
    with pytest.raises(DataNormalizationError):
        validate_humidity(50, unit="ratio")

    assert validate_pollutant_ugm3(None) is None
    assert validate_pollutant_ugm3(0.0) == 0.0
    assert validate_pollutant_ugm3(1.5, unit="mg/m3") == 1500.0
    with pytest.raises(DataNormalizationError):
        validate_pollutant_ugm3(-0.1)
    with pytest.raises(DataNormalizationError):
        validate_pollutant_ugm3(10.0, unit="ppm")


def test_aqi_validation_and_scale_isolation() -> None:
    assert validate_aqi_value(0) == 0
    assert validate_aqi_value(None) is None
    assert validate_aqi_value(180.4) == 180
    with pytest.raises(DataNormalizationError):
        validate_aqi_value(-1)
    with pytest.raises(DataNormalizationError):
        validate_aqi_value(501)
    with pytest.raises(DataNormalizationError):
        parse_finite_float("abc", field_name="aqi")

    assert parse_aqi_scale("us_aqi") == AQIScale.US_AQI
    assert parse_aqi_scale("India National AQI") == AQIScale.INDIA_NATIONAL_AQI
    assert parse_aqi_scale(None) == AQIScale.UNKNOWN
    with pytest.raises(UnsupportedAQIScaleError):
        parse_aqi_scale("EAQI")

    assert classify_aqi(180, AQIScale.US_AQI) == "Unhealthy"
    assert classify_aqi(180, AQIScale.INDIA_NATIONAL_AQI) == "Moderately Polluted"
    assert classify_aqi(180, AQIScale.UNKNOWN) is None


def test_timestamps_and_calendar_boundaries() -> None:
    ist = resolve_zoneinfo("Asia/Kolkata")
    dt_utc = parse_iso_datetime("2026-12-18T13:30:00Z")
    assert dt_utc.tzinfo == UTC
    dt_ist = to_timezone(dt_utc, ist)
    assert format_iso(dt_ist) == "2026-12-18T19:00:00+05:30"
    assert to_utc(dt_ist) == dt_utc

    # Midnight, month, year, and leap-year transitions
    nye = parse_iso_datetime("2026-12-31T23:30:00+05:30")
    assert format_iso(add_minutes(nye, 60)) == "2027-01-01T00:30:00+05:30"

    leap = parse_iso_datetime("2024-02-29T23:30:00+05:30")
    assert format_iso(add_minutes(leap, 60)) == "2024-03-01T00:30:00+05:30"

    # Naive timestamp requires explicit default_tz
    with pytest.raises(DataNormalizationError):
        parse_iso_datetime("2026-12-18T19:00", require_offset=True)
    local = parse_iso_datetime("2026-12-18T19:00", default_tz=ist)
    assert format_iso(local) == "2026-12-18T19:00:00+05:30"

    with pytest.raises(DataNormalizationError):
        resolve_zoneinfo("Mars/Olympus_Mons")

    clock = FixedClock("2026-12-18T19:00:00+05:30")
    assert clock.now() == datetime(2026, 12, 18, 13, 30, tzinfo=UTC)


def test_time_series_alignment_duplicates_sorting_and_gaps() -> None:
    ist = ZoneInfo("Asia/Kolkata")
    aligned = align_time_series(
        [
            "2026-12-18T21:00",
            "2026-12-18T19:00",
            "2026-12-18T19:00",  # duplicate
            "2026-12-18T23:00",  # gap (22:00 missing)
            "not-a-timestamp",
        ],
        location_tz=ist,
    )
    assert [e.timestamp.hour for e in aligned.entries] == [19, 21, 23]
    assert aligned.has_gaps is True
    codes = {w.code for w in aligned.warnings}
    assert {
        "INVALID_FORECAST_TIMESTAMP",
        "DUPLICATE_FORECAST_TIMESTAMP",
        "OUT_OF_ORDER_FORECAST",
        "FORECAST_TIME_GAP",
    } <= codes
    # Final slot after irregular gap has incomplete interval_end=None
    assert aligned.interval_ends[-1] is None


def test_deterministic_advisory_id_and_wmo() -> None:
    start = parse_iso_datetime("2026-12-19T06:00:00+05:30")
    end = parse_iso_datetime("2026-12-19T09:00:00+05:30")
    id1 = deterministic_advisory_id(
        location_key="patna|in|25.594,85.136",
        rule_id="COLD_TEMPERATURE_V1",
        rule_version="1.0.0",
        window_start=start,
        window_end=end,
    )
    id2 = deterministic_advisory_id(
        location_key="patna|in|25.594,85.136",
        rule_id="COLD_TEMPERATURE_V1",
        rule_version="1.0.0",
        window_start=to_utc(start),
        window_end=to_utc(end),
    )
    id_shifted = deterministic_advisory_id(
        location_key="patna|in|25.594,85.136",
        rule_id="COLD_TEMPERATURE_V1",
        rule_version="1.0.0",
        window_start=add_minutes(start, 60),
        window_end=end,
    )
    assert id1 == id2
    assert id1 != id_shifted
    assert id1.startswith("adv_")
    assert wmo_code_description(45) == "Fog"
    assert wmo_code_description(None) is None
