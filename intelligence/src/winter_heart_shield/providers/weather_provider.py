"""Open-Meteo Weather Forecast API adapter."""

from __future__ import annotations

from typing import Any

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import InvalidProviderResponseError
from winter_heart_shield.logging_config import get_logger
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.providers.http_client import BoundedHttpClient
from winter_heart_shield.utils.time_utils import Clock, SystemClock


def _validate_time_series_block(
    block: Any,
    *,
    block_name: str,
    provider_id: str,
    required_series: tuple[str, ...],
) -> None:
    if not isinstance(block, dict):
        raise InvalidProviderResponseError(
            f"Weather response missing '{block_name}' object.",
            provider=provider_id,
        )
    times = block.get("time")
    if not isinstance(times, list) or not times:
        raise InvalidProviderResponseError(
            f"Weather response '{block_name}.time' must be a non-empty array.",
            provider=provider_id,
        )
    expected_len = len(times)
    for key in required_series:
        if key not in block:
            raise InvalidProviderResponseError(
                f"Weather response '{block_name}' missing required series '{key}'.",
                provider=provider_id,
            )
        series = block[key]
        if not isinstance(series, list) or len(series) != expected_len:
            raise InvalidProviderResponseError(
                f"Weather response '{block_name}.{key}' length mismatch with time axis.",
                provider=provider_id,
            )


class OpenMeteoWeatherProvider:
    """Fetches current, hourly, and daily weather forecasts from Open-Meteo."""

    provider_id = "open_meteo_forecast"
    provider_name = "Open-Meteo Weather Forecast API"
    license_name = "CC BY 4.0 (non-commercial)"
    attribution_url = "https://open-meteo.com/en/docs"

    def __init__(
        self,
        http_client: BoundedHttpClient,
        settings: Settings | None = None,
        *,
        clock: Clock | None = None,
        cache: BoundedTTLCache | None = None,
    ) -> None:
        self._http = http_client
        self._settings = settings or Settings()
        self._clock = clock or SystemClock()
        self._cache = cache
        self._logger = get_logger("winter_heart_shield.weather_provider")

    def fetch_weather(
        self,
        location: ResolvedLocation,
        *,
        correlation_id: str | None = None,
    ) -> RawProviderPayload:
        """Fetch raw weather observation and forecast JSON from Open-Meteo."""
        cache_key = (
            f"wx|{location.location_key}|{location.timezone}|{self._settings.weather_forecast_days}"
        )
        if self._cache is not None:
            cached = self._cache.get(cache_key)
            if isinstance(cached, dict):
                self._logger.info(
                    "weather.cache_hit",
                    extra={
                        "event": "weather_cache_hit",
                        "provider": self.provider_id,
                        "cacheStatus": "hit",
                        "city": location.city,
                        "countryCode": location.country_code,
                        "correlationId": correlation_id,
                    },
                )
                return RawProviderPayload(
                    provider_id=self.provider_id,
                    provider_name=self.provider_name,
                    license=self.license_name,
                    attribution_url=self.attribution_url,
                    observation_type="modeled",
                    payload=cached,
                    retrieved_at=self._clock.now(),
                    cache_hit=True,
                )

        params: dict[str, Any] = {
            "latitude": location.latitude,
            "longitude": location.longitude,
            "current": (
                "temperature_2m,apparent_temperature,relative_humidity_2m,"
                "wind_speed_10m,weather_code"
            ),
            "hourly": (
                "temperature_2m,apparent_temperature,relative_humidity_2m,"
                "wind_speed_10m,weather_code,cloud_cover,uv_index,"
                "sunshine_duration,direct_radiation,precipitation_probability"
            ),
            "daily": (
                "temperature_2m_min,temperature_2m_max,apparent_temperature_min,"
                "apparent_temperature_max,weather_code,sunrise,sunset"
            ),
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "timezone": location.timezone,
            "forecast_days": self._settings.weather_forecast_days,
        }

        url = f"{self._settings.weather_base_url}/forecast"
        payload = self._http.get_json(
            provider=self.provider_id,
            operation="fetch_weather",
            url=url,
            params=params,
            correlation_id=correlation_id,
        )
        retrieved_at = self._clock.now()
        self._validate_payload(payload)

        if self._cache is not None:
            self._cache.set(cache_key, payload)

        return RawProviderPayload(
            provider_id=self.provider_id,
            provider_name=self.provider_name,
            license=self.license_name,
            attribution_url=self.attribution_url,
            observation_type="modeled",
            payload=payload,
            retrieved_at=retrieved_at,
            cache_hit=False,
        )

    def _validate_payload(self, payload: dict[str, Any]) -> None:
        if payload.get("error") is True:
            reason = str(payload.get("reason") or "Unknown provider error")
            raise InvalidProviderResponseError(
                f"Open-Meteo Weather returned error payload: {reason}",
                provider=self.provider_id,
            )

        current = payload.get("current")
        if current is not None and not isinstance(current, dict):
            raise InvalidProviderResponseError(
                "Weather 'current' block must be an object when present.",
                provider=self.provider_id,
            )

        has_hourly = "hourly" in payload and payload["hourly"] is not None
        has_daily = "daily" in payload and payload["daily"] is not None
        if current is None and not has_hourly and not has_daily:
            raise InvalidProviderResponseError(
                "Weather response contained neither current, hourly, nor daily sections.",
                provider=self.provider_id,
            )

        if has_hourly:
            _validate_time_series_block(
                payload["hourly"],
                block_name="hourly",
                provider_id=self.provider_id,
                required_series=("temperature_2m",),
            )

        if has_daily:
            _validate_time_series_block(
                payload["daily"],
                block_name="daily",
                provider_id=self.provider_id,
                required_series=("temperature_2m_min", "temperature_2m_max"),
            )
