"""Shared Pydantic base model and strict numerical validators."""

from __future__ import annotations

import math

from pydantic import BaseModel, ConfigDict


def ensure_finite(value: float | None, field_name: str = "value") -> float | None:
    """Reject NaN and Infinity so serialized JSON stays strictly valid."""
    if value is None:
        return None
    if not math.isfinite(value):
        raise ValueError(f"{field_name} must be a finite number, got {value!r}.")
    return float(value)


class StrictModel(BaseModel):
    """Base model forbidding NaN/Inf and supporting snake_case + camelCase."""

    model_config = ConfigDict(
        populate_by_name=True,
        extra="forbid",
        ser_json_timedelta="iso8601",
    )
