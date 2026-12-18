"""Public synchronous IntelligenceService orchestrating live and demo flows."""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.engine.evaluator import evaluate_environment
from winter_heart_shield.engine.thresholds import RuleSetConfig, load_rules
from winter_heart_shield.exceptions import ProviderError
from winter_heart_shield.logging_config import get_logger
from winter_heart_shield.models.air_quality import AirQualityObservation
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import LocationQuery, ResolvedLocation
from winter_heart_shield.models.profile import ProfileContext
from winter_heart_shield.models.response import (
    AnalysisResult,
    EngineWarning,
    ExecutionMode,
    SourceAttribution,
)
from winter_heart_shield.models.weather import WeatherObservation
from winter_heart_shield.normalization.air_quality import (
    NormalizedAirQualityBundle,
    normalize_air_quality_payload,
)
from winter_heart_shield.normalization.weather import (
    NormalizedWeatherBundle,
    normalize_weather_payload,
)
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
from winter_heart_shield.scenarios import build_demo_scenario
from winter_heart_shield.utils.time_utils import Clock, FixedClock, SystemClock


def _coerce_profile(profile: ProfileContext | dict[str, Any] | None) -> ProfileContext | None:
    if profile is None:
        return None
    if isinstance(profile, ProfileContext):
        return profile
    return ProfileContext.model_validate(profile)


class IntelligenceService:
    """Thread-safe, Lambda-friendly entry point for Winter Heart Shield intelligence."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        clock: Clock | None = None,
        rules: RuleSetConfig | None = None,
        http_client: BoundedHttpClient | None = None,
        cache: BoundedTTLCache | None = None,
        geocoding_provider: GeocodingProvider | None = None,
        weather_provider: WeatherProvider | None = None,
        air_quality_provider: AirQualityProvider | None = None,
    ) -> None:
        self.settings = settings or Settings()
        self.settings.validate_provider_hosts()
        self.clock = clock or SystemClock()
        self.rules = rules or load_rules()
        self._logger = get_logger("winter_heart_shield.service")

        if cache is not None:
            self._cache: BoundedTTLCache | None = cache
        elif self.settings.cache_enabled:
            self._cache = BoundedTTLCache(
                max_entries=self.settings.cache_max_entries,
                ttl_seconds=float(self.settings.cache_ttl_s),
            )
        else:
            self._cache = None

        self._owns_http = http_client is None
        self._http = http_client or BoundedHttpClient(self.settings)

        self._geocoder: GeocodingProvider = geocoding_provider or OpenMeteoGeocodingProvider(
            self._http, self.settings, cache=self._cache
        )
        self._weather_provider: WeatherProvider = weather_provider or OpenMeteoWeatherProvider(
            self._http, self.settings, clock=self.clock, cache=self._cache
        )
        self._air_quality_provider: AirQualityProvider = (
            air_quality_provider
            or OpenMeteoAirQualityProvider(
                self._http, self.settings, clock=self.clock, cache=self._cache
            )
        )

    def close(self) -> None:
        """Close owned HTTP transport resources."""
        if self._owns_http:
            self._http.close()

    def __enter__(self) -> IntelligenceService:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def resolve_location(
        self,
        *,
        city: str | None = None,
        country_code: str | None = "IN",
        state: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        timezone: str | None = None,
        correlation_id: str | None = None,
    ) -> ResolvedLocation:
        """Resolve city or direct coordinates into a validated ResolvedLocation."""
        query = LocationQuery(
            city=city,
            country_code=country_code,
            state=state,
            latitude=latitude,
            longitude=longitude,
            timezone=timezone,
        )
        return self._geocoder.resolve(query, correlation_id=correlation_id)

    def fetch_conditions(
        self,
        location: ResolvedLocation,
        *,
        correlation_id: str | None = None,
    ) -> tuple[
        NormalizedWeatherBundle | None,
        NormalizedAirQualityBundle | None,
        list[SourceAttribution],
        list[EngineWarning],
        bool,
        bool,
    ]:
        """Fetch and normalize weather and AQI concurrently with partial-failure resilience."""
        wx_raw: RawProviderPayload | None = None
        aq_raw: RawProviderPayload | None = None
        wx_error: ProviderError | None = None
        aq_error: ProviderError | None = None

        def _get_wx() -> RawProviderPayload:
            return self._weather_provider.fetch_weather(location, correlation_id=correlation_id)

        def _get_aq() -> RawProviderPayload:
            return self._air_quality_provider.fetch_air_quality(
                location, correlation_id=correlation_id
            )

        with ThreadPoolExecutor(max_workers=2, thread_name_prefix="whs-fetch") as pool:
            wx_future = pool.submit(_get_wx)
            aq_future = pool.submit(_get_aq)
            try:
                wx_raw = wx_future.result()
            except ProviderError as exc:
                wx_error = exc
            try:
                aq_raw = aq_future.result()
            except ProviderError as exc:
                aq_error = exc

        if wx_raw is None and aq_raw is None:
            # All upstream environmental providers failed; never fabricate live data
            assert wx_error is not None
            raise wx_error

        return self._normalize_raw_pair(
            location=location,
            wx_raw=wx_raw,
            aq_raw=aq_raw,
            wx_error=wx_error,
            aq_error=aq_error,
        )

    def _normalize_raw_pair(
        self,
        *,
        location: ResolvedLocation,
        wx_raw: RawProviderPayload | None,
        aq_raw: RawProviderPayload | None,
        wx_error: ProviderError | None = None,
        aq_error: ProviderError | None = None,
    ) -> tuple[
        NormalizedWeatherBundle | None,
        NormalizedAirQualityBundle | None,
        list[SourceAttribution],
        list[EngineWarning],
        bool,
        bool,
    ]:
        warnings: list[EngineWarning] = []
        sources: list[SourceAttribution] = []

        wx_bundle: NormalizedWeatherBundle | None = None
        aq_bundle: NormalizedAirQualityBundle | None = None

        if wx_raw is not None:
            wx_bundle = normalize_weather_payload(
                wx_raw,
                location,
                max_hourly_points=self.settings.hourly_forecast_hours,
            )
            warnings.extend(wx_bundle.warnings)
            sources.append(
                SourceAttribution(
                    provider_id=wx_raw.provider_id,
                    name=wx_raw.provider_name,
                    license=wx_raw.license,
                    attribution_url=wx_raw.attribution_url,
                    observation_type=wx_raw.observation_type,
                    retrieved_at=wx_raw.retrieved_at,
                    observation_time=wx_bundle.current.observed_at if wx_bundle.current else None,
                    forecast_issue_time=wx_bundle.forecast_issue_time,
                )
            )
        elif wx_error is not None:
            warnings.append(
                EngineWarning(
                    code=wx_error.error_code,
                    message=f"Weather unavailable ({wx_error.message}); evaluating AQI only.",
                    severity="error",
                    field="weather",
                )
            )

        if aq_raw is not None:
            aq_bundle = normalize_air_quality_payload(
                aq_raw,
                location,
                max_hourly_points=self.settings.air_quality_forecast_hours,
            )
            warnings.extend(aq_bundle.warnings)
            sources.append(
                SourceAttribution(
                    provider_id=aq_raw.provider_id,
                    name=aq_raw.provider_name,
                    license=aq_raw.license,
                    attribution_url=aq_raw.attribution_url,
                    observation_type=aq_raw.observation_type,
                    domain=aq_raw.domain,
                    retrieved_at=aq_raw.retrieved_at,
                    observation_time=aq_bundle.current.observed_at if aq_bundle.current else None,
                    forecast_issue_time=aq_bundle.forecast_issue_time,
                )
            )
        elif aq_error is not None:
            warnings.append(
                EngineWarning(
                    code=aq_error.error_code,
                    message=f"AQI unavailable ({aq_error.message}); evaluating weather only.",
                    severity="error",
                    field="airQuality",
                )
            )

        return (
            wx_bundle,
            aq_bundle,
            sources,
            warnings,
            wx_error is not None,
            aq_error is not None,
        )

    def evaluate_conditions(
        self,
        *,
        location: ResolvedLocation,
        weather: WeatherObservation | None,
        air_quality: AirQualityObservation | None,
        forecast: NormalizedForecast | None,
        profile: ProfileContext | dict[str, Any] | None = None,
        mode: ExecutionMode = ExecutionMode.LIVE,
        sources: list[SourceAttribution] | None = None,
        warnings: list[EngineWarning] | None = None,
        scenario: str | None = None,
        now: datetime | None = None,
    ) -> AnalysisResult:
        """Purely evaluate already-fetched normalized conditions and forecast."""
        eval_now = now or self.clock.now()
        coerced_profile = _coerce_profile(profile)
        return evaluate_environment(
            location=location,
            weather=weather,
            air_quality=air_quality,
            forecast=forecast,
            now=eval_now,
            rules=self.rules,
            settings=self.settings,
            sources=sources or [],
            warnings=warnings,
            profile=coerced_profile,
            mode=mode,
            scenario=scenario,
        )

    def evaluate_forecast(
        self,
        *,
        location: ResolvedLocation,
        forecast: NormalizedForecast,
        profile: ProfileContext | dict[str, Any] | None = None,
        mode: ExecutionMode = ExecutionMode.LIVE,
        now: datetime | None = None,
    ) -> AnalysisResult:
        """Evaluate an already-fetched forecast without current observation payloads."""
        return self.evaluate_conditions(
            location=location,
            weather=None,
            air_quality=None,
            forecast=forecast,
            profile=profile,
            mode=mode,
            now=now,
        )

    def run_demo(
        self,
        *,
        scenario: str = "combined_cold_pollution",
        city: str = "Patna",
        profile: ProfileContext | dict[str, Any] | None = None,
        clock: datetime | None = None,
        correlation_id: str | None = None,
    ) -> AnalysisResult:
        """Execute an offline deterministic scenario through the full pipeline."""
        start_ns = time.perf_counter_ns()
        bundle = build_demo_scenario(scenario, city=city, clock_override=clock)
        if bundle.simulated_error is not None:
            raise bundle.simulated_error

        wx_bundle, aq_bundle, sources, warnings, _, _ = self._normalize_raw_pair(
            location=bundle.location,
            wx_raw=bundle.weather_raw,
            aq_raw=bundle.air_quality_raw,
        )
        forecast = NormalizedForecast(
            location=bundle.location,
            weather_hourly=wx_bundle.hourly if wx_bundle else [],
            weather_daily=wx_bundle.daily if wx_bundle else [],
            air_quality_hourly=aq_bundle.hourly if aq_bundle else [],
            air_quality_daily=aq_bundle.daily if aq_bundle else [],
            weather_issue_time=wx_bundle.forecast_issue_time if wx_bundle else None,
            air_quality_issue_time=aq_bundle.forecast_issue_time if aq_bundle else None,
            weather_cadence_minutes=wx_bundle.cadence_minutes if wx_bundle else 60,
            air_quality_cadence_minutes=aq_bundle.cadence_minutes if aq_bundle else 60,
            retrieved_at=bundle.clock,
        )
        coerced_profile = _coerce_profile(profile)
        result = evaluate_environment(
            location=bundle.location,
            weather=wx_bundle.current if wx_bundle else None,
            air_quality=aq_bundle.current if aq_bundle else None,
            forecast=forecast,
            now=FixedClock(bundle.clock).now(),
            rules=self.rules,
            settings=self.settings,
            sources=sources,
            warnings=warnings,
            profile=coerced_profile,
            mode=ExecutionMode.DEMO,
            scenario=bundle.canonical_name,
        )
        duration_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 2)
        self._logger.info(
            "service.run_demo",
            extra={
                "event": "analysis_completed",
                "mode": "demo",
                "scenario": bundle.canonical_name,
                "city": bundle.location.city,
                "countryCode": bundle.location.country_code,
                "freshness": result.data_quality.overall.value,
                "ruleEvaluationCount": len(result.current_evidence),
                "advisoryCount": len(result.advisories.active) + len(result.advisories.upcoming),
                "durationMs": duration_ms,
                "correlationId": correlation_id,
            },
        )
        return result

    def analyze(
        self,
        *,
        city: str | None = "Patna",
        country_code: str | None = "IN",
        state: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        timezone: str | None = None,
        profile: ProfileContext | dict[str, Any] | None = None,
        mode: ExecutionMode | str = ExecutionMode.LIVE,
        scenario: str | None = None,
        correlation_id: str | None = None,
    ) -> AnalysisResult:
        """Complete end-to-end live or demo analysis returning a strict AnalysisResult."""
        exec_mode = ExecutionMode(mode) if isinstance(mode, str) else mode
        if exec_mode == ExecutionMode.DEMO:
            return self.run_demo(
                scenario=scenario or "combined_cold_pollution",
                city=city or "Patna",
                profile=profile,
                correlation_id=correlation_id,
            )

        start_ns = time.perf_counter_ns()
        location = self.resolve_location(
            city=city,
            country_code=country_code,
            state=state,
            latitude=latitude,
            longitude=longitude,
            timezone=timezone,
            correlation_id=correlation_id,
        )
        wx_bundle, aq_bundle, sources, warnings, wx_failed, aq_failed = self.fetch_conditions(
            location, correlation_id=correlation_id
        )
        now = self.clock.now()
        forecast = NormalizedForecast(
            location=location,
            weather_hourly=wx_bundle.hourly if wx_bundle else [],
            weather_daily=wx_bundle.daily if wx_bundle else [],
            air_quality_hourly=aq_bundle.hourly if aq_bundle else [],
            air_quality_daily=aq_bundle.daily if aq_bundle else [],
            weather_issue_time=wx_bundle.forecast_issue_time if wx_bundle else None,
            air_quality_issue_time=aq_bundle.forecast_issue_time if aq_bundle else None,
            weather_cadence_minutes=wx_bundle.cadence_minutes if wx_bundle else 60,
            air_quality_cadence_minutes=aq_bundle.cadence_minutes if aq_bundle else 60,
            retrieved_at=now,
        )
        coerced_profile = _coerce_profile(profile)
        result = evaluate_environment(
            location=location,
            weather=wx_bundle.current if wx_bundle else None,
            air_quality=aq_bundle.current if aq_bundle else None,
            forecast=forecast,
            now=now,
            rules=self.rules,
            settings=self.settings,
            sources=sources,
            warnings=warnings,
            profile=coerced_profile,
            mode=ExecutionMode.LIVE,
            scenario=None,
            weather_failed=wx_failed,
            air_quality_failed=aq_failed,
        )
        duration_ms = round((time.perf_counter_ns() - start_ns) / 1_000_000, 2)
        self._logger.info(
            "service.analyze",
            extra={
                "event": "analysis_completed",
                "mode": "live",
                "city": location.city,
                "countryCode": location.country_code,
                "freshness": result.data_quality.overall.value,
                "ruleEvaluationCount": len(result.current_evidence),
                "advisoryCount": len(result.advisories.active) + len(result.advisories.upcoming),
                "durationMs": duration_ms,
                "correlationId": correlation_id,
            },
        )
        return result
