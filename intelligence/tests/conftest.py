"""Shared pytest fixtures for Winter Heart Shield intelligence tests."""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from winter_heart_shield.config import Settings
from winter_heart_shield.engine.thresholds import RuleSetConfig, load_rules
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.utils.time_utils import FixedClock

FIXTURES_DIR = Path(__file__).parent / "fixtures"


def load_fixture_json(filename: str) -> dict[str, Any]:
    return json.loads((FIXTURES_DIR / filename).read_text(encoding="utf-8"))  # type: ignore[no-any-return]


@pytest.fixture
def fixture_loader() -> Callable[[str], dict[str, Any]]:
    return load_fixture_json


@pytest.fixture
def fixed_clock() -> FixedClock:
    return FixedClock("2026-12-18T19:00:00+05:30")


@pytest.fixture
def patna_location() -> ResolvedLocation:
    return ResolvedLocation(
        city="Patna",
        state="Bihar",
        countryCode="IN",
        countryName="India",
        latitude=25.59408,
        longitude=85.13563,
        timezone="Asia/Kolkata",
        canonicalName="Patna, Bihar, India",
        providerLocationId="1260086",
        resolutionSource="geocoding_api",
    )


@pytest.fixture
def default_settings() -> Settings:
    return Settings(
        cache_enabled=False,
        http_max_retries=2,
        http_retry_base_delay_s=0.01,
        http_max_retry_after_s=0.05,
    )


@pytest.fixture
def loaded_rules() -> RuleSetConfig:
    return load_rules()
