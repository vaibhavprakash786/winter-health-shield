"""Validated declarative rule configuration loader."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from pydantic import Field, ValidationError, field_validator

from winter_heart_shield.config import load_raw_rules_json
from winter_heart_shield.exceptions import RuleConfigurationError
from winter_heart_shield.models.advisory import AdvisoryPriority, ComparisonOperator
from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.base import StrictModel, ensure_finite


class RuleDefinition(StrictModel):
    """Single deterministic rule definition loaded from rules.json."""

    rule_id: str = Field(alias="ruleId", min_length=3)
    rule_version: str = Field(alias="ruleVersion", min_length=1)
    name: str
    description: str
    category: Literal["cold", "air_quality", "combined", "data_quality"]
    input_metric: str = Field(alias="inputMetric")
    required_unit: str = Field(alias="requiredUnit")
    supported_aqi_scales: list[AQIScale] = Field(default_factory=list, alias="supportedAqiScales")
    operator: ComparisonOperator
    threshold: float
    secondary_threshold: float | None = Field(default=None, alias="secondaryThreshold")
    lookback_hours: int | None = Field(default=None, alias="lookbackHours", ge=1, le=24)
    min_duration_hours: int = Field(default=1, alias="minDurationHours", ge=0, le=72)
    priority: AdvisoryPriority
    explanation_template: str = Field(alias="explanationTemplate")
    source: str
    source_url: str | None = Field(default=None, alias="sourceUrl")
    is_prototype_assumption: bool = Field(default=False, alias="isPrototypeAssumption")
    enabled: bool = True

    @field_validator("threshold", "secondary_threshold")
    @classmethod
    def _finite_thresholds(cls, value: float | None) -> float | None:
        return ensure_finite(value, "rule threshold")


class RuleSetConfig(StrictModel):
    """Validated collection of deterministic rules indexed by ruleId."""

    schema_version: str = Field(alias="schemaVersion")
    rules: list[RuleDefinition] = Field(min_length=1)

    @field_validator("rules")
    @classmethod
    def _unique_rule_ids(cls, items: list[RuleDefinition]) -> list[RuleDefinition]:
        seen: set[str] = set()
        for rule in items:
            if rule.rule_id in seen:
                raise ValueError(f"Duplicate ruleId '{rule.rule_id}' in rules configuration.")
            seen.add(rule.rule_id)
        return items

    def get(self, rule_id: str) -> RuleDefinition | None:
        """Return an enabled or disabled rule definition by ID."""
        for rule in self.rules:
            if rule.rule_id == rule_id:
                return rule
        return None

    def enabled_rules(self) -> list[RuleDefinition]:
        """Return all enabled rules in declaration order."""
        return [r for r in self.rules if r.enabled]


def load_rules(rules_path: Path | None = None) -> RuleSetConfig:
    """Load and validate rule configuration during initialization."""
    raw = load_raw_rules_json(rules_path=rules_path)
    try:
        return RuleSetConfig.model_validate(raw)
    except ValidationError as exc:
        raise RuleConfigurationError(
            f"Invalid rules configuration: {exc.error_count()} validation error(s).",
            details={"errors": str(exc)},
        ) from exc
