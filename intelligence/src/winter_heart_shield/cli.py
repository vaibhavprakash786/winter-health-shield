"""Local CLI for Winter Heart Shield intelligence verification and demos."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from winter_heart_shield.adapters.frontend_contract import to_frontend_dashboard
from winter_heart_shield.config import Settings
from winter_heart_shield.engine.thresholds import load_rules
from winter_heart_shield.exceptions import IntelligenceError
from winter_heart_shield.logging_config import configure_logging
from winter_heart_shield.models.response import AnalysisResult
from winter_heart_shield.scenarios import SCENARIO_ALIASES, SCENARIO_DESCRIPTIONS
from winter_heart_shield.service import IntelligenceService


def _render_human_summary(result: AnalysisResult) -> str:
    mode_tag = "SIMULATED DEMO" if result.mode.value == "demo" else "LIVE DATA"
    lines: list[str] = [
        f"=== Winter Heart Shield [{mode_tag}] ===",
        f"Location : {result.location.canonical_name} ({result.location.timezone})",
        f"Generated: {result.generated_at.isoformat()}",
        (
            f"Quality  : overall={result.data_quality.overall.value}, "
            f"weather={result.data_quality.weather.value}, "
            f"airQuality={result.data_quality.air_quality.value}, "
            f"forecast={result.data_quality.forecast.value}"
        ),
    ]
    if result.current.weather:
        w = result.current.weather
        lines.append(
            f"Weather  : {w.temperature_c}°C (feels like {w.apparent_temperature_c}°C), "
            f"humidity {w.humidity_percent}%, wind {w.wind_speed_kmh} km/h [{w.description}]"
        )
    else:
        lines.append("Weather  : Unavailable")

    if result.current.air_quality:
        aq = result.current.air_quality
        lines.append(
            f"Air Qual : {aq.aqi} ({aq.scale.value}, {aq.category or 'Unclassified'}), "
            f"PM2.5={aq.pollutants.pm25} ug/m3"
        )
    else:
        lines.append("Air Qual : Unavailable")

    primary = result.advisories.primary
    if primary:
        status_tag = f"{primary.status.value.upper()} / {primary.priority.value.upper()}"
        win_start = primary.window_start.isoformat()
        win_end = primary.window_end.isoformat()
        lines.extend(
            [
                "",
                f"Primary Advisory [{status_tag}]: {primary.title}",
                f"  Rule ID : {primary.rule_id} v{primary.rule_version} (ID: {primary.id})",
                f"  Window  : {win_start} -> {win_end}",
                f"  Lead    : {primary.lead_time_minutes} min ({primary.lead_time_hours} h)",
                f"  Reason  : {primary.reason}",
            ]
        )
    else:
        lines.append("\nPrimary Advisory: Withheld due to insufficient/stale data.")

    if result.advisories.upcoming:
        lines.append(f"Upcoming Windows: {len(result.advisories.upcoming)}")
        for adv in result.advisories.upcoming:
            lines.append(
                f"  - {adv.rule_id}: starts {adv.window_start.isoformat()} "
                f"(lead {adv.lead_time_minutes} min, {adv.priority.value})"
            )

    if result.warnings:
        lines.append("Warnings:")
        for warn in result.warnings:
            lines.append(f"  * [{warn.code}] {warn.message}")

    lines.append(f"\nDisclaimer: {result.disclaimer}")
    return "\n".join(lines)


def _write_output(text: str, output_path: str | None) -> None:
    if output_path:
        Path(output_path).write_text(text + "\n", encoding="utf-8")
    else:
        sys.stdout.write(text + "\n")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="winter-heart-shield",
        description="Winter Heart Shield Environmental Intelligence CLI",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    def add_common_format_args(p: argparse.ArgumentParser) -> None:
        p.add_argument("--pretty", action="store_true", help="Pretty-print JSON output.")
        p.add_argument(
            "--json", action="store_true", dest="as_json", help="Emit JSON output (default)."
        )
        p.add_argument(
            "--human", action="store_true", help="Emit human-readable summary to stdout."
        )
        p.add_argument(
            "--frontend-contract",
            action="store_true",
            help="Map output to Stage-5 DashboardResponse.",
        )
        p.add_argument("--output", help="Optional output file path.")

    live_p = sub.add_parser("live", help="Run live Open-Meteo environmental analysis.")
    live_p.add_argument("--city", default="Patna")
    live_p.add_argument("--country", default="IN")
    live_p.add_argument("--state", default=None)
    live_p.add_argument("--latitude", type=float, default=None)
    live_p.add_argument("--longitude", type=float, default=None)
    live_p.add_argument("--timezone", default=None)
    add_common_format_args(live_p)

    demo_p = sub.add_parser("demo", help="Run an offline deterministic scenario.")
    demo_p.add_argument("--scenario", default="combined_cold_pollution")
    demo_p.add_argument("--city", default="Patna")
    add_common_format_args(demo_p)

    list_p = sub.add_parser("list-scenarios", help="List supported offline scenarios.")
    list_p.add_argument("--pretty", action="store_true")

    val_p = sub.add_parser("validate-config", help="Validate runtime settings and rules.json.")
    val_p.add_argument("--pretty", action="store_true")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    settings = Settings()
    configure_logging(settings.log_level)

    if args.command == "list-scenarios":
        scenarios_payload: dict[str, Any] = {
            "scenarios": SCENARIO_DESCRIPTIONS,
            "frontendAliases": SCENARIO_ALIASES,
        }
        indent = 2 if args.pretty else None
        _write_output(json.dumps(scenarios_payload, indent=indent), None)
        return 0

    if args.command == "validate-config":
        try:
            settings.validate_provider_hosts()
            rules = load_rules()
        except IntelligenceError as exc:
            _write_output(
                json.dumps(exc.to_error_payload(), indent=2 if args.pretty else None),
                None,
            )
            return 2
        validation_payload: dict[str, Any] = {
            "status": "valid",
            "rulesSchemaVersion": rules.schema_version,
            "ruleCount": len(rules.rules),
            "enabledRuleCount": len(rules.enabled_rules()),
        }
        _write_output(
            json.dumps(validation_payload, indent=2 if args.pretty else None),
            None,
        )
        return 0

    try:
        with IntelligenceService(settings=settings) as service:
            if args.command == "live":
                result = service.analyze(
                    city=args.city,
                    country_code=args.country,
                    state=args.state,
                    latitude=args.latitude,
                    longitude=args.longitude,
                    timezone=args.timezone,
                    mode="live",
                )
            else:
                result = service.run_demo(
                    scenario=args.scenario,
                    city=args.city,
                )
    except (IntelligenceError, ValueError) as exc:
        if isinstance(exc, IntelligenceError):
            err_payload: dict[str, Any] = exc.to_error_payload()
        else:
            err_payload = {"error": {"code": "INVALID_INPUT", "message": str(exc)}}
        sys.stderr.write(json.dumps(err_payload) + "\n")
        return 1

    if getattr(args, "human", False):
        _write_output(_render_human_summary(result), args.output)
        return 0

    if getattr(args, "frontend_contract", False):
        data = to_frontend_dashboard(result)
    else:
        data = result.model_dump(mode="json", by_alias=True)

    indent = 2 if getattr(args, "pretty", False) else None
    _write_output(json.dumps(data, indent=indent, ensure_ascii=False), args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
