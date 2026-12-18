"""Optional non-identifying profile context for reminder tailoring."""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, field_validator


class HealthCondition(StrEnum):
    """Matches the optional context checkboxes from frontend/src/api/demo.ts."""

    HIGH_BLOOD_PRESSURE = "High blood pressure"
    DIABETES = "Diabetes"
    EXISTING_HEART_DISEASE = "Existing heart disease"
    PREVIOUS_HEART_ATTACK = "Previous heart attack"
    NO_KNOWN_CONDITIONS = "No known conditions"
    PREFER_NOT_TO_DISCLOSE = "Prefer not to disclose"


class ActivityPreference(StrEnum):
    """Matches ProfilePage outdoor time preference options."""

    NO_PREFERENCE = "No preference"
    MORNING = "Morning"
    AFTERNOON = "Afternoon"
    EVENING = "Evening"


class ProfileContext(BaseModel):
    """Non-identifying optional context used solely to tailor reminder wording.

    Intentionally ignores name, email, phone, and notification contacts if passed
    by a caller so personal identifiers never enter the intelligence engine.
    """

    model_config = ConfigDict(
        populate_by_name=True,
        extra="ignore",
    )

    age: int | None = Field(default=None, ge=1, le=120)
    conditions: list[HealthCondition] = Field(default_factory=list)
    activity_preference: ActivityPreference = Field(
        default=ActivityPreference.NO_PREFERENCE,
        alias="activity",
    )
    family_alert_opt_in: bool | None = Field(default=None, alias="familyAlertOptIn")

    @field_validator("conditions", mode="before")
    @classmethod
    def _coerce_conditions(cls, value: list[str] | None) -> list[str]:
        if value is None:
            return []
        return list(value)
