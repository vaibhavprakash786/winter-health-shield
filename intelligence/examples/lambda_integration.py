"""Reference AWS Lambda integration example for Member 3 (Cloud & Backend).

Demonstrates:
1. Warm-start IntelligenceService reuse across invocations
2. Zero AWS credentials or local file writes required
3. Clean exception-to-HTTP-status mapping
4. Optional non-identifying ProfileContext extraction
5. Deterministic advisory ID extraction for SNS deduplication
"""

from __future__ import annotations

import json
from typing import Any

from winter_heart_shield import (
    IntelligenceError,
    IntelligenceService,
    ProfileContext,
    Settings,
    to_frontend_dashboard,
)
from winter_heart_shield.logging_config import configure_logging

configure_logging("INFO")

# Lazily initialized per warm Lambda container; never calls network on import.
_SERVICE: IntelligenceService | None = None


def _get_service() -> IntelligenceService:
    global _SERVICE
    if _SERVICE is None:
        _SERVICE = IntelligenceService(settings=Settings())
    return _SERVICE


def _json_response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """AWS API Gateway HTTP API (v2) compatible Lambda handler example."""
    request_context = event.get("requestContext") or {}
    correlation_id = request_context.get("requestId")
    query_params = event.get("queryStringParameters") or {}

    raw_body = event.get("body")
    body: dict[str, Any] = {}
    if isinstance(raw_body, str) and raw_body.strip():
        try:
            parsed = json.loads(raw_body)
            if isinstance(parsed, dict):
                body = parsed
        except json.JSONDecodeError:
            return _json_response(
                400,
                {"error": {"code": "INVALID_JSON", "message": "Request body must be valid JSON."}},
            )
    elif isinstance(raw_body, dict):
        body = raw_body

    city = body.get("city") or query_params.get("city") or "Patna"
    country_code = body.get("countryCode") or query_params.get("countryCode") or "IN"
    mode = body.get("mode") or query_params.get("mode") or "live"
    scenario = body.get("scenario") or query_params.get("scenario")
    contract_format = query_params.get("format", "canonical")

    # Strip personal identifiers (name/email/phone) via ProfileContext(extra="ignore")
    profile_input = body.get("profile")
    profile = (
        ProfileContext.model_validate(profile_input) if isinstance(profile_input, dict) else None
    )

    service = _get_service()
    try:
        result = service.analyze(
            city=city,
            country_code=country_code,
            profile=profile,
            mode=mode,
            scenario=scenario,
            correlation_id=correlation_id,
        )
    except IntelligenceError as exc:
        err_body = exc.to_error_payload(correlation_id=correlation_id)
        return _json_response(exc.http_status_hint, err_body)
    except ValueError as exc:
        return _json_response(400, {"error": {"code": "INVALID_INPUT", "message": str(exc)}})

    if contract_format == "frontend":
        activity = profile.activity_preference.value if profile else "No preference"
        payload = to_frontend_dashboard(result, activity=activity)
    else:
        payload = result.model_dump(mode="json", by_alias=True)

    return _json_response(200, payload)


if __name__ == "__main__":
    # Local smoke execution simulating an API Gateway POST /advisories call in demo mode
    sample_event = {
        "requestContext": {"requestId": "req-local-001"},
        "body": json.dumps(
            {
                "city": "Patna",
                "countryCode": "IN",
                "mode": "demo",
                "scenario": "eleven_hour_advance_warning",
                "profile": {
                    "age": 72,
                    "conditions": ["High blood pressure"],
                    "activity": "Morning",
                    "name": "Ignored PII Name",
                    "email": "ignored@example.com",
                },
            }
        ),
    }
    response = lambda_handler(sample_event)
    print(f"HTTP {response['statusCode']}")
    parsed_body = json.loads(response["body"])
    print("Primary advisory:", json.dumps(parsed_body["advisories"]["primary"], indent=2))
