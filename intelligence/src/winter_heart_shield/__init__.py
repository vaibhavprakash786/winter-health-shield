"""Winter Heart Shield environmental intelligence package."""

from winter_heart_shield.adapters.frontend_contract import to_frontend_dashboard
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import (
    ConfigurationError,
    DataNormalizationError,
    InsufficientDataError,
    IntelligenceError,
    InvalidProviderResponseError,
    LocationResolutionError,
    ProviderError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RuleConfigurationError,
    UnsupportedAQIScaleError,
)
from winter_heart_shield.models import (
    ActivityPreference,
    AdvisoryCollection,
    AdvisoryPriority,
    AdvisoryStatus,
    AnalysisResult,
    AQIScale,
    DataQualityStatus,
    ExecutionMode,
    HealthCondition,
    LocationQuery,
    ProfileContext,
    ResolvedLocation,
)
from winter_heart_shield.service import IntelligenceService
from winter_heart_shield.utils.time_utils import Clock, FixedClock, SystemClock

__version__ = "1.0.0"

__all__ = [
    "AQIScale",
    "ActivityPreference",
    "AdvisoryCollection",
    "AdvisoryPriority",
    "AdvisoryStatus",
    "AnalysisResult",
    "Clock",
    "ConfigurationError",
    "DataNormalizationError",
    "DataQualityStatus",
    "ExecutionMode",
    "FixedClock",
    "HealthCondition",
    "InsufficientDataError",
    "IntelligenceError",
    "IntelligenceService",
    "InvalidProviderResponseError",
    "LocationQuery",
    "LocationResolutionError",
    "ProfileContext",
    "ProviderError",
    "ProviderRateLimitError",
    "ProviderTimeoutError",
    "ProviderUnavailableError",
    "ResolvedLocation",
    "RuleConfigurationError",
    "Settings",
    "SystemClock",
    "UnsupportedAQIScaleError",
    "__version__",
    "to_frontend_dashboard",
]
