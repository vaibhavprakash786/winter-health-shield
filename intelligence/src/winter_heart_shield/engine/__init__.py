"""Deterministic environmental advisory engine."""

from winter_heart_shield.engine.evaluator import evaluate_environment
from winter_heart_shield.engine.forecast_windows import analyze_forecast_windows
from winter_heart_shield.engine.freshness import evaluate_data_quality
from winter_heart_shield.engine.personalization import build_personalization_note
from winter_heart_shield.engine.rules import (
    evaluate_air_quality_point,
    evaluate_current_conditions,
    evaluate_weather_point,
)
from winter_heart_shield.engine.thresholds import RuleDefinition, RuleSetConfig, load_rules

__all__ = [
    "RuleDefinition",
    "RuleSetConfig",
    "analyze_forecast_windows",
    "build_personalization_note",
    "evaluate_air_quality_point",
    "evaluate_current_conditions",
    "evaluate_data_quality",
    "evaluate_environment",
    "evaluate_weather_point",
    "load_rules",
]
