"""Integration tests for Open-Meteo providers and HTTP error/retry handling via respx."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import httpx
import pytest
import respx

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import (
    InvalidProviderResponseError,
    LocationResolutionError,
    ProviderError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from winter_heart_shield.models.location import LocationQuery, ResolvedLocation
from winter_heart_shield.providers.air_quality_provider import OpenMeteoAirQualityProvider
from winter_heart_shield.providers.geocoding_provider import OpenMeteoGeocodingProvider
from winter_heart_shield.providers.http_client import BoundedHttpClient
from winter_heart_shield.providers.weather_provider import OpenMeteoWeatherProvider
from winter_heart_shield.utils.time_utils import FixedClock


@respx.mock
def test_geocoding_patna_ambiguity_and_country_guard(
    default_settings: Settings,
    fixture_loader: Callable[[str], dict[str, Any]],
) -> None:
    geo_payload = fixture_loader("patna_geocoding_response.json")
    route = respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
        return_value=httpx.Response(200, json=geo_payload)
    )

    cache = BoundedTTLCache(max_entries=16, ttl_seconds=60.0)
    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        provider = OpenMeteoGeocodingProvider(http, default_settings, cache=cache)
        resolved = provider.resolve(LocationQuery(city="Patna", countryCode="IN"))
        assert resolved.city == "Patna"
        assert resolved.state == "Bihar"
        assert resolved.timezone == "Asia/Kolkata"
        assert route.call_count == 1

        # Second call hits cache
        resolved_cached = provider.resolve(LocationQuery(city="Patna", countryCode="IN"))
        assert resolved_cached == resolved
        assert route.call_count == 1

        # Direct coordinate bypass does not call geocoding API
        direct = provider.resolve(
            LocationQuery(city="Patna", latitude=25.59, longitude=85.13, timezone="Asia/Kolkata")
        )
        assert direct.resolution_source == "direct_coordinates"
        assert route.call_count == 1


@respx.mock
def test_geocoding_rejects_wrong_country_and_ambiguous_states(default_settings: Settings) -> None:
    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        provider = OpenMeteoGeocodingProvider(http, default_settings)

        # Wrong country returned by upstream
        respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
            return_value=httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": 1,
                            "name": "Patna",
                            "latitude": 55.3,
                            "longitude": -4.5,
                            "country_code": "GB",
                            "country": "United Kingdom",
                            "admin1": "Scotland",
                            "timezone": "Europe/London",
                            "population": 2000,
                        }
                    ]
                },
            )
        )
        with pytest.raises(LocationResolutionError):
            provider.resolve(LocationQuery(city="Patna", countryCode="IN"))

        # Ambiguous two Indian states of similar size without state qualifier
        respx.get("https://geocoding-api.open-meteo.com/v1/search").mock(
            return_value=httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": 1,
                            "name": "Rampur",
                            "latitude": 28.8,
                            "longitude": 79.0,
                            "country_code": "IN",
                            "country": "India",
                            "admin1": "Uttar Pradesh",
                            "timezone": "Asia/Kolkata",
                            "population": 325000,
                        },
                        {
                            "id": 2,
                            "name": "Rampur",
                            "latitude": 31.4,
                            "longitude": 77.6,
                            "country_code": "IN",
                            "country": "India",
                            "admin1": "Himachal Pradesh",
                            "timezone": "Asia/Kolkata",
                            "population": 290000,
                        },
                    ]
                },
            )
        )
        with pytest.raises(LocationResolutionError, match="Ambiguous"):
            provider.resolve(LocationQuery(city="Rampur", countryCode="IN"))


@respx.mock
def test_http_retry_and_error_classifications(
    default_settings: Settings,
    patna_location: ResolvedLocation,
    fixed_clock: FixedClock,
    fixture_loader: Callable[[str], dict[str, Any]],
) -> None:
    wx_payload = fixture_loader("patna_weather_upcoming_cold.json")

    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        wx_provider = OpenMeteoWeatherProvider(http, default_settings, clock=fixed_clock)

        # Transient 503 then 200 succeeds
        route = respx.get("https://api.open-meteo.com/v1/forecast").mock(
            side_effect=[
                httpx.Response(503),
                httpx.Response(200, json=wx_payload),
            ]
        )
        res = wx_provider.fetch_weather(patna_location)
        assert res.payload["latitude"] == 25.59408
        assert route.call_count == 2

        # Permanent 400 does NOT retry
        calls_before = route.call_count
        route_400 = respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(400)
        )
        with pytest.raises(ProviderError) as exc_info:
            wx_provider.fetch_weather(patna_location)
        assert exc_info.value.retryable is False
        assert route_400.call_count - calls_before == 1

        # 429 exhausts retries -> ProviderRateLimitError
        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(429, headers={"Retry-After": "1"})
        )
        with pytest.raises(ProviderRateLimitError) as rl_exc:
            wx_provider.fetch_weather(patna_location)
        assert rl_exc.value.http_status_hint == 429

        # Timeout exhausts retries -> ProviderTimeoutError
        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            side_effect=httpx.ReadTimeout("read timeout")
        )
        with pytest.raises(ProviderTimeoutError):
            wx_provider.fetch_weather(patna_location)

        # ConnectError exhausts retries -> ProviderUnavailableError
        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            side_effect=httpx.ConnectError("dns fail")
        )
        with pytest.raises(ProviderUnavailableError):
            wx_provider.fetch_weather(patna_location)

        # Invalid JSON -> InvalidProviderResponseError
        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(200, content=b"{not-json")
        )
        with pytest.raises(InvalidProviderResponseError):
            wx_provider.fetch_weather(patna_location)


@respx.mock
def test_provider_schema_validation_rejects_misaligned_and_empty_arrays(
    default_settings: Settings,
    patna_location: ResolvedLocation,
    fixed_clock: FixedClock,
    fixture_loader: Callable[[str], dict[str, Any]],
) -> None:
    with BoundedHttpClient(default_settings, sleep_fn=lambda _: None) as http:
        wx_provider = OpenMeteoWeatherProvider(http, default_settings, clock=fixed_clock)
        aq_provider = OpenMeteoAirQualityProvider(http, default_settings, clock=fixed_clock)

        # Misaligned weather hourly array
        respx.get("https://api.open-meteo.com/v1/forecast").mock(
            return_value=httpx.Response(
                200,
                json={
                    "hourly": {
                        "time": ["2026-12-18T19:00", "2026-12-18T20:00"],
                        "temperature_2m": [15.0],
                    }
                },
            )
        )
        with pytest.raises(InvalidProviderResponseError):
            wx_provider.fetch_weather(patna_location)

        # Empty air quality response
        respx.get("https://air-quality-api.open-meteo.com/v1/air-quality").mock(
            return_value=httpx.Response(200, json={"latitude": 25.5})
        )
        with pytest.raises(InvalidProviderResponseError):
            aq_provider.fetch_air_quality(patna_location)

        # Valid AQI payload
        aq_payload = fixture_loader("patna_aqi_polluted.json")
        respx.get("https://air-quality-api.open-meteo.com/v1/air-quality").mock(
            return_value=httpx.Response(200, json=aq_payload)
        )
        aq_raw = aq_provider.fetch_air_quality(patna_location)
        assert aq_raw.payload["current"]["us_aqi"] == 175
