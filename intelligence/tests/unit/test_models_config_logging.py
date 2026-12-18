"""Unit tests for models, configuration, caching, exceptions, and PII-safe logging."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import pytest

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.engine.thresholds import load_rules
from winter_heart_shield.exceptions import (
    ConfigurationError,
    ProviderTimeoutError,
    RuleConfigurationError,
)
from winter_heart_shield.logging_config import JsonLogFormatter
from winter_heart_shield.models.location import LocationQuery
from winter_heart_shield.models.profile import ActivityPreference, HealthCondition, ProfileContext


def test_location_query_validation() -> None:
    q = LocationQuery(city="  Patna  ", state="Bihar", countryCode="in")
    assert q.city == "Patna"
    assert q.country_code == "IN"

    unicode_q = LocationQuery(city="नई दिल्ली", countryCode="IN")
    assert unicode_q.city == "नई दिल्ली"

    with pytest.raises(ValueError):
        LocationQuery(city="   ")
    with pytest.raises(ValueError):
        LocationQuery(latitude=25.5)  # missing longitude
    with pytest.raises(ValueError):
        LocationQuery(latitude=95.0, longitude=85.0)
    with pytest.raises(ValueError):
        LocationQuery(city="Patna", countryCode="IND")
    with pytest.raises(ValueError):
        LocationQuery(city="Patna", timezone="Invalid/Zone")


def test_settings_https_and_trusted_hosts() -> None:
    settings = Settings()
    settings.validate_provider_hosts()

    with pytest.raises(ValueError):
        Settings(weather_base_url="http://api.open-meteo.com/v1")

    untrusted = Settings(weather_base_url="https://evil.example.com/v1")
    with pytest.raises(ConfigurationError):
        untrusted.validate_provider_hosts()


def test_rules_config_loading_and_invalid_files(tmp_path: Path) -> None:
    rules = load_rules()
    assert len(rules.rules) >= 10
    assert rules.get("COLD_TEMPERATURE_V1") is not None

    bad_file = tmp_path / "bad_rules.json"
    bad_file.write_text("{not valid json", encoding="utf-8")
    with pytest.raises(RuleConfigurationError):
        load_rules(bad_file)

    dup_file = tmp_path / "dup_rules.json"
    dup_file.write_text(
        json.dumps(
            {
                "schemaVersion": "1.0.0",
                "rules": [
                    {
                        "ruleId": "DUP_1",
                        "ruleVersion": "1.0.0",
                        "name": "A",
                        "description": "A",
                        "category": "cold",
                        "inputMetric": "temperature_c",
                        "requiredUnit": "celsius",
                        "operator": "lte",
                        "threshold": 10.0,
                        "priority": "caution",
                        "explanationTemplate": "{value}",
                        "source": "test",
                    },
                    {
                        "ruleId": "DUP_1",
                        "ruleVersion": "1.0.0",
                        "name": "B",
                        "description": "B",
                        "category": "cold",
                        "inputMetric": "temperature_c",
                        "requiredUnit": "celsius",
                        "operator": "lte",
                        "threshold": 8.0,
                        "priority": "caution",
                        "explanationTemplate": "{value}",
                        "source": "test",
                    },
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(RuleConfigurationError):
        load_rules(dup_file)


def test_bounded_ttl_cache_eviction_and_expiry() -> None:
    now = [100.0]
    cache = BoundedTTLCache(max_entries=2, ttl_seconds=10.0, monotonic_fn=lambda: now[0])
    cache.set("k1", "v1")
    cache.set("k2", "v2")
    assert cache.get("k1") == "v1"  # promotes k1, k2 is LRU
    cache.set("k3", "v3")  # evicts k2
    assert cache.get("k2") is None
    assert cache.get("k1") == "v1"
    assert cache.get("k3") == "v3"

    now[0] += 11.0
    assert cache.get("k1") is None
    assert len(cache) == 0


def test_json_log_formatter_excludes_pii_and_secrets() -> None:
    formatter = JsonLogFormatter()
    record = logging.LogRecord(
        name="winter_heart_shield.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="service.analyze",
        args=(),
        exc_info=None,
    )
    record.event = "analysis_completed"
    record.city = "Patna"
    record.email = "sensitive@example.com"
    record.name_pii = "Secret Person"
    record.api_key = "super-secret-token"

    rendered = formatter.format(record)
    parsed = json.loads(rendered)
    assert parsed["event"] == "analysis_completed"
    assert parsed["city"] == "Patna"
    assert "email" not in parsed
    assert "sensitive@example.com" not in rendered
    assert "super-secret-token" not in rendered


def test_profile_context_strips_pii_and_exception_payload() -> None:
    profile = ProfileContext.model_validate(
        {
            "age": 72,
            "conditions": ["High blood pressure"],
            "activity": "Morning",
            "name": "Meera Fictional",
            "email": "meera@example.com",
            "notifications": {"enabled": True, "consent": True, "email": "caregiver@example.com"},
        }
    )
    assert profile.age == 72
    assert profile.activity_preference == ActivityPreference.MORNING
    assert profile.conditions == [HealthCondition.HIGH_BLOOD_PRESSURE]
    dumped = profile.model_dump(mode="json")
    assert "name" not in dumped
    assert "email" not in dumped

    err = ProviderTimeoutError("Timed out", provider="open_meteo_forecast")
    payload = err.to_error_payload(correlation_id="req-123")
    assert payload["error"]["code"] == "PROVIDER_TIMEOUT"
    assert payload["error"]["retryable"] is True
    assert payload["error"]["httpStatusHint"] == 504
    assert payload["error"]["correlationId"] == "req-123"
