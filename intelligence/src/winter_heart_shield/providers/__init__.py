"""Environmental data providers."""

from winter_heart_shield.providers.air_quality_provider import OpenMeteoAirQualityProvider
from winter_heart_shield.providers.base import (
    AirQualityProvider,
    GeocodingProvider,
    RawProviderPayload,
    WeatherProvider,
)
from winter_heart_shield.providers.geocoding_provider import OpenMeteoGeocodingProvider
from winter_heart_shield.providers.http_client import BoundedHttpClient
from winter_heart_shield.providers.weather_provider import OpenMeteoWeatherProvider

__all__ = [
    "AirQualityProvider",
    "BoundedHttpClient",
    "GeocodingProvider",
    "OpenMeteoAirQualityProvider",
    "OpenMeteoGeocodingProvider",
    "OpenMeteoWeatherProvider",
    "RawProviderPayload",
    "WeatherProvider",
]
