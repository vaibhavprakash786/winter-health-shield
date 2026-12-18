"""Unit conversion and numerical validation helpers."""

from __future__ import annotations

import math
from typing import Any

from winter_heart_shield.exceptions import DataNormalizationError, UnsupportedAQIScaleError
from winter_heart_shield.models.air_quality import AQIScale


def parse_finite_float(value: Any, *, field_name: str) -> float | None:
    """Parse an optional finite float. Preserves 0.0 and None; rejects bool/NaN/Inf."""
    if value is None:
        return None
    if isinstance(value, bool):
        raise DataNormalizationError(f"Field '{field_name}' cannot be boolean.")
    try:
        numeric = float(value)
    except (TypeError, ValueError) as exc:
        raise DataNormalizationError(
            f"Field '{field_name}' must be numeric, got {value!r}."
        ) from exc
    if not math.isfinite(numeric):
        raise DataNormalizationError(f"Field '{field_name}' must be finite, got {value!r}.")
    return numeric


def to_celsius(value: Any, *, unit: str = "°C", field_name: str = "temperature") -> float | None:
    """Convert supported temperature units to degrees Celsius."""
    numeric = parse_finite_float(value, field_name=field_name)
    if numeric is None:
        return None
    normalized_unit = unit.strip().lower()
    if normalized_unit in {"°c", "c", "celsius", "degc"}:
        return round(numeric, 2)
    if normalized_unit in {"°f", "f", "fahrenheit", "degf"}:
        return round((numeric - 32.0) * 5.0 / 9.0, 2)
    if normalized_unit in {"k", "kelvin"}:
        return round(numeric - 273.15, 2)
    raise DataNormalizationError(
        f"Unsupported temperature unit '{unit}'.",
        details={"unit": unit, "field": field_name},
    )


def to_kmh(value: Any, *, unit: str = "km/h", field_name: str = "wind_speed") -> float | None:
    """Convert supported wind-speed units to km/h and validate non-negativity."""
    numeric = parse_finite_float(value, field_name=field_name)
    if numeric is None:
        return None
    if numeric < 0:
        raise DataNormalizationError(
            f"Wind speed '{field_name}' cannot be negative ({numeric}).",
            details={"field": field_name, "value": numeric},
        )
    normalized_unit = unit.strip().lower()
    if normalized_unit in {"km/h", "kmh", "kph"}:
        return round(numeric, 2)
    if normalized_unit in {"m/s", "ms", "mps"}:
        return round(numeric * 3.6, 2)
    if normalized_unit in {"mph"}:
        return round(numeric * 1.60934, 2)
    if normalized_unit in {"kn", "kt", "knots"}:
        return round(numeric * 1.852, 2)
    raise DataNormalizationError(
        f"Unsupported wind speed unit '{unit}'.",
        details={"unit": unit, "field": field_name},
    )


def validate_humidity(value: Any, *, unit: str = "%", field_name: str = "humidity") -> float | None:
    """Validate relative humidity percentage in [0, 100]."""
    numeric = parse_finite_float(value, field_name=field_name)
    if numeric is None:
        return None
    if unit.strip().lower() not in {"%", "percent", "percentage"}:
        raise DataNormalizationError(
            f"Unsupported humidity unit '{unit}'.",
            details={"unit": unit, "field": field_name},
        )
    if numeric < 0.0 or numeric > 100.0:
        raise DataNormalizationError(
            f"Relative humidity out of range [0, 100]: {numeric}.",
            details={"field": field_name, "value": numeric},
        )
    return round(numeric, 2)


def validate_pollutant_ugm3(
    value: Any, *, unit: str = "µg/m³", field_name: str = "pollutant"
) -> float | None:
    """Validate non-negative pollutant concentration normalized to ug/m3."""
    numeric = parse_finite_float(value, field_name=field_name)
    if numeric is None:
        return None
    if numeric < 0.0:
        raise DataNormalizationError(
            f"Pollutant concentration '{field_name}' cannot be negative ({numeric}).",
            details={"field": field_name, "value": numeric},
        )
    cleaned_unit = unit.strip().lower().replace("μ", "µ")
    if cleaned_unit in {"µg/m³", "ug/m3", "ug/m^3", "µg/m3"}:
        return round(numeric, 2)
    if cleaned_unit in {"mg/m³", "mg/m3", "mg/m^3"}:
        return round(numeric * 1000.0, 2)
    raise DataNormalizationError(
        f"Unsupported pollutant concentration unit '{unit}' for '{field_name}'.",
        details={"unit": unit, "field": field_name},
    )


def validate_aqi_value(value: Any, *, field_name: str = "aqi") -> int | None:
    """Validate AQI integer in [0, 500]. Preserves 0; None stays None."""
    numeric = parse_finite_float(value, field_name=field_name)
    if numeric is None:
        return None
    rounded = round(numeric)
    if rounded < 0 or rounded > 500:
        raise DataNormalizationError(
            f"AQI value out of valid 0..500 range: {rounded}.",
            details={"field": field_name, "value": rounded},
        )
    return int(rounded)


def parse_aqi_scale(raw_scale: str | None) -> AQIScale:
    """Map known scale strings strictly to AQIScale without silent conversion."""
    if not raw_scale:
        return AQIScale.UNKNOWN
    normalized = raw_scale.strip().lower()
    if normalized in {"us_aqi", "us aqi", "epa_aqi", "us_epa"}:
        return AQIScale.US_AQI
    if normalized in {"india_national_aqi", "india national aqi", "cpcb", "indian_aqi"}:
        return AQIScale.INDIA_NATIONAL_AQI
    raise UnsupportedAQIScaleError(
        f"Unsupported AQI scale '{raw_scale}'.",
        details={"scale": raw_scale},
    )
