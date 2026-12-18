"""Public domain and response models for Winter Heart Shield."""

from winter_heart_shield.models.advisory import (
    AdvisoryCollection,
    AdvisoryPrecaution,
    AdvisoryPriority,
    AdvisoryStatus,
    ComparisonOperator,
    EnvironmentalAdvisory,
    RuleEvidence,
)
from winter_heart_shield.models.air_quality import (
    AirQualityObservation,
    AQIScale,
    DailyAirQualitySummary,
    HourlyAirQualityPoint,
    PollutantConcentrations,
    classify_aqi,
)
from winter_heart_shield.models.forecast import NormalizedForecast
from winter_heart_shield.models.location import LocationQuery, ResolvedLocation
from winter_heart_shield.models.profile import (
    ActivityPreference,
    HealthCondition,
    ProfileContext,
)
from winter_heart_shield.models.response import (
    AnalysisResult,
    CurrentConditionsSnapshot,
    DataQualityStatus,
    DataQualitySummary,
    EngineWarning,
    ExecutionMode,
    ForecastPayload,
    SourceAttribution,
)
from winter_heart_shield.models.weather import (
    DailyWeatherPoint,
    HourlyWeatherPoint,
    WeatherObservation,
    WeatherUnits,
)

__all__ = [
    "AQIScale",
    "ActivityPreference",
    "AdvisoryCollection",
    "AdvisoryPrecaution",
    "AdvisoryPriority",
    "AdvisoryStatus",
    "AirQualityObservation",
    "AnalysisResult",
    "ComparisonOperator",
    "CurrentConditionsSnapshot",
    "DailyAirQualitySummary",
    "DailyWeatherPoint",
    "DataQualityStatus",
    "DataQualitySummary",
    "EngineWarning",
    "EnvironmentalAdvisory",
    "ExecutionMode",
    "ForecastPayload",
    "HealthCondition",
    "HourlyAirQualityPoint",
    "HourlyWeatherPoint",
    "LocationQuery",
    "NormalizedForecast",
    "PollutantConcentrations",
    "ProfileContext",
    "ResolvedLocation",
    "RuleEvidence",
    "SourceAttribution",
    "WeatherObservation",
    "WeatherUnits",
    "classify_aqi",
]
