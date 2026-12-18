"""Opt-in live smoke tests against real Open-Meteo endpoints."""

from __future__ import annotations

import pytest

from winter_heart_shield import IntelligenceService
from winter_heart_shield.models.air_quality import AQIScale
from winter_heart_shield.models.response import ExecutionMode


@pytest.mark.live
def test_live_patna_open_meteo_smoke() -> None:
    with IntelligenceService() as service:
        result = service.analyze(city="Patna", country_code="IN", mode="live")

    assert result.mode == ExecutionMode.LIVE
    assert result.location.city == "Patna"
    assert result.location.timezone == "Asia/Kolkata"
    assert result.current.weather is not None
    assert result.current.weather.temperature_c is not None
    assert len(result.forecast.hourly_weather) >= 24
    if result.current.air_quality is not None:
        assert result.current.air_quality.scale == AQIScale.US_AQI
