"""Contract tests for AnalysisResult JSON Schema, frontend adapter, CLI, and Lambda example."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from winter_heart_shield import IntelligenceService, to_frontend_dashboard
from winter_heart_shield.cli import main as cli_main
from winter_heart_shield.models.response import AnalysisResult

EXAMPLES_DIR = Path(__file__).resolve().parents[2] / "examples"


def test_json_schema_and_strict_json_serialization() -> None:
    schema = AnalysisResult.model_json_schema()
    assert schema["title"] == "AnalysisResult"
    assert "advisories" in schema["properties"]
    assert "dataQuality" in schema["properties"]

    with IntelligenceService() as service:
        result = service.run_demo(scenario="eleven_hour_advance_warning")
        dumped_str = json.dumps(result.model_dump(mode="json", by_alias=True), allow_nan=False)
        parsed = json.loads(dumped_str)
        assert parsed["schemaVersion"] == "1.0.0"
        assert parsed["mode"] == "demo"
        assert parsed["advisories"]["upcoming"][0]["leadTimeMinutes"] == 660


def test_frontend_dashboard_adapter_compatibility() -> None:
    allowed_icons = {"clock", "air", "layers", "care", "check"}
    with IntelligenceService() as service:
        result = service.run_demo(scenario="combined_cold_pollution")
        dashboard = to_frontend_dashboard(result, activity="Morning")

    assert dashboard["meta"]["city"] == "Patna"
    assert dashboard["meta"]["freshness"] == "recent"
    assert dashboard["weather"]["temperatureC"] == 15.0
    # Honest US AQI preservation: never relabeled as India National AQI
    assert dashboard["air"]["scale"] == "US AQI"
    assert dashboard["compatibilityNotices"]
    assert dashboard["advisory"]["level"] in {
        "Routine awareness",
        "Environmental caution",
        "Elevated environmental concern",
    }
    assert dashboard["advisory"]["activity"] == "Morning"
    for item in dashboard["advisory"]["precautions"]:
        assert item["icon"] in allowed_icons


def test_cli_commands_and_exit_codes(capsys: object) -> None:
    assert cli_main(["list-scenarios"]) == 0
    assert cli_main(["validate-config"]) == 0
    assert cli_main(["demo", "--scenario", "eleven_hour_advance_warning", "--pretty"]) == 0
    assert cli_main(["demo", "--scenario", "nonexistent_scenario"]) == 1


def test_lambda_integration_example_handler() -> None:
    sys.path.insert(0, str(EXAMPLES_DIR))
    try:
        import lambda_integration  # type: ignore[import-not-found]

        resp = lambda_integration.lambda_handler(
            {
                "requestContext": {"requestId": "req-test-1"},
                "body": json.dumps(
                    {
                        "city": "Patna",
                        "mode": "demo",
                        "scenario": "eleven_hour_advance_warning",
                        "profile": {
                            "age": 72,
                            "conditions": ["High blood pressure"],
                            "activity": "Morning",
                        },
                    }
                ),
            }
        )
        assert resp["statusCode"] == 200
        body = json.loads(resp["body"])
        assert body["advisories"]["primary"]["leadTimeMinutes"] == 660

        bad_resp = lambda_integration.lambda_handler({"body": "{bad"})
        assert bad_resp["statusCode"] == 400

        timeout_resp = lambda_integration.lambda_handler(
            {"body": json.dumps({"mode": "demo", "scenario": "provider_timeout"})}
        )
        assert timeout_resp["statusCode"] == 504
    finally:
        sys.path.remove(str(EXAMPLES_DIR))
