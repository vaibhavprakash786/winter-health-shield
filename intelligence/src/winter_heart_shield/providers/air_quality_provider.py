"""Open-Meteo Air Quality API adapter preserving US_AQI scale provenance."""

from __future__ import annotations

import math
from typing import Any

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import InvalidProviderResponseError
from winter_heart_shield.logging_config import get_logger
from winter_heart_shield.models.location import ResolvedLocation
from winter_heart_shield.providers.base import RawProviderPayload
from winter_heart_shield.providers.http_client import BoundedHttpClient
from winter_heart_shield.utils.time_utils import Clock, SystemClock


class OpenMeteoAirQualityProvider:
    """Fetches current and hourly air-quality forecasts (US AQI + pollutants) from Open-Meteo."""

    provider_id = "open_meteo_air_quality"
    provider_name = "Open-Meteo Air Quality API (CAMS)"
    license_name = "CC BY 4.0 (non-commercial)"
    attribution_url = "https://open-meteo.com/en/docs/air-quality-api"

    def __init__(
        self,
        http_client: BoundedHttpClient,
        settings: Settings | None = None,
        *,
        clock: Clock | None = None,
        cache: BoundedTTLCache | None = None,
        domain: str = "auto",
    ) -> None:
        self._http = http_client
        self._settings = settings or Settings()
        self._clock = clock or SystemClock()
        self._cache = cache
        self._domain = domain
        self._logger = get_logger("winter_heart_shield.air_quality_provider")

    def fetch_air_quality(
        self,
        location: ResolvedLocation,
        *,
        correlation_id: str | None = None,
    ) -> RawProviderPayload:
        """Fetch raw air-quality JSON from Open-Meteo Air Quality API."""
        forecast_days = max(1, min(5, math.ceil(self._settings.air_quality_forecast_hours / 24)))
        cache_key = f"aq|{location.location_key}|{location.timezone}|{self._domain}|{forecast_days}"

        if self._cache is not None:
            cached = self._cache.get(cache_key)
            if isinstance(cached, dict):
                self._logger.info(
                    "air_quality.cache_hit",
                    extra={
                        "event": "air_quality_cache_hit",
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
                    domain=self._domain,
                    cache_hit=True,
                )

        variables = "us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone"
        params: dict[str, Any] = {
            "latitude": location.latitude,
            "longitude": location.longitude,
            "current": variables,
            "hourly": variables,
            "domain": self._domain,
            "timezone": location.timezone,
            "forecast_days": forecast_days,
        }

        url = f"{self._settings.air_quality_base_url}/air-quality"
        payload = self._http.get_json(
            provider=self.provider_id,
            operation="fetch_air_quality",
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
            domain=self._domain,
            cache_hit=False,
        )

    def _validate_payload(self, payload: dict[str, Any]) -> None:
        if payload.get("error") is True:
            reason = str(payload.get("reason") or "Unknown provider error")
            raise InvalidProviderResponseError(
                f"Open-Meteo Air Quality returned error payload: {reason}",
                provider=self.provider_id,
            )

        current = payload.get("current")
        hourly = payload.get("hourly")
        if current is None and hourly is None:
            raise InvalidProviderResponseError(
                "Air quality response contained neither current nor hourly data.",
                provider=self.provider_id,
            )

        if hourly is not None:
            if not isinstance(hourly, dict):
                raise InvalidProviderResponseError(
                    "Air quality 'hourly' block must be an object.",
                    provider=self.provider_id,
                )
            times = hourly.get("time")
            if not isinstance(times, list) or not times:
                raise InvalidProviderResponseError(
                    "Air quality 'hourly.time' must be a non-empty array.",
                    provider=provider_id_fallback(self.provider_id),
                )
            expected_len = len(times)
            for key in (
                "us_aqi",
                "pm2_5",
                "pm10",
                "carbon_monoxide",
                "nitrogen_dioxide",
                "sulphur_dioxide",
                "ozone",
            ):
                if key in hourly and hourly[key] is not None:
                    series = hourly[key]
                    if not isinstance(series, list) or len(series) != expected_len:
                        raise InvalidProviderResponseError(
                            f"Air quality 'hourly.{key}' length mismatch with time axis.",
                            provider=self.provider_id,
                        )


def provider_id_fallback(provider_id: str) -> str:
    return provider_id
