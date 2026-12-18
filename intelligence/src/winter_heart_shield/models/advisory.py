"""Explainable advisory, rule-evidence, and precaution models."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import Field, field_validator

from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.base import StrictModel, ensure_finite


class AdvisoryStatus(StrEnum):
    """Temporal lifecycle state of an environmental advisory."""

    ACTIVE = "active"
    UPCOMING = "upcoming"
    EXPIRED = "expired"
    INSUFFICIENT_DATA = "insufficient_data"


class AdvisoryPriority(StrEnum):
    """Environmental awareness priority (never a medical diagnosis or safety proof)."""

    ROUTINE = "routine"
    CAUTION = "caution"
    ELEVATED = "elevated"


class ComparisonOperator(StrEnum):
    """Supported deterministic rule comparison operators."""

    LT = "lt"
    LTE = "lte"
    GT = "gt"
    GTE = "gte"
    DROP_GTE = "drop_gte"
    COMPOSITE = "composite"
    QUALITY_CHECK = "quality_check"


class RuleEvidence(StrictModel):
    """Structured audit record for one rule evaluation."""

    rule_id: str = Field(alias="ruleId")
    rule_version: str = Field(alias="ruleVersion")
    evaluable: bool
    triggered: bool
    metric: str
    actual_value: float | str | None = Field(default=None, alias="actualValue")
    threshold: float | str | None = None
    unit: str | None = None
    aqi_scale: AQIScale | None = Field(default=None, alias="aqiScale")
    timestamp: datetime | None = None
    reason: str
    source: str

    @field_validator("actual_value", "threshold")
    @classmethod
    def _finite_numeric(cls, value: float | str | None) -> float | str | None:
        if isinstance(value, float):
            return ensure_finite(value, "evidence value")
        return value


class AdvisoryPrecaution(StrictModel):
    """Actionable awareness tip aligned with frontend AdvisoryCard icon set."""

    icon: Literal["clock", "air", "layers", "care", "check"]
    text: str


class EnvironmentalAdvisory(StrictModel):
    """Structured, explainable environmental advisory window."""

    id: str
    rule_id: str = Field(alias="ruleId")
    rule_version: str = Field(alias="ruleVersion")
    status: AdvisoryStatus
    priority: AdvisoryPriority
    title: str
    reason: str
    factors: list[str] = Field(default_factory=list)
    window_start: datetime = Field(alias="windowStart")
    window_end: datetime = Field(alias="windowEnd")
    duration_minutes: int = Field(alias="durationMinutes", ge=0)
    lead_time_minutes: int = Field(alias="leadTimeMinutes", ge=0)
    lead_time_hours: float = Field(alias="leadTimeHours", ge=0.0)
    issued_at: datetime = Field(alias="issuedAt")
    expires_at: datetime = Field(alias="expiresAt")
    cold_spell: bool = Field(default=False, alias="coldSpell")
    coverage_complete: bool = Field(default=True, alias="coverageComplete")
    precautions: list[AdvisoryPrecaution] = Field(default_factory=list)
    evidence: list[RuleEvidence] = Field(default_factory=list)
    personalization_note: str | None = Field(default=None, alias="personalizationNote")
    is_simulated: bool = Field(default=False, alias="isSimulated")

    @field_validator("lead_time_hours")
    @classmethod
    def _finite_lead_hours(cls, value: float) -> float:
        checked = ensure_finite(value, "leadTimeHours")
        assert checked is not None
        return checked


class AdvisoryCollection(StrictModel):
    """Separated active, upcoming, and primary advisory views."""

    active: list[EnvironmentalAdvisory] = Field(default_factory=list)
    upcoming: list[EnvironmentalAdvisory] = Field(default_factory=list)
    primary: EnvironmentalAdvisory | None = None
    routine_summary: EnvironmentalAdvisory | None = Field(default=None, alias="routineSummary")
