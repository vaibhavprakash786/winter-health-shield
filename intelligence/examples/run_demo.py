"""Offline deterministic demo runner script."""

from __future__ import annotations

import json

from winter_heart_shield import IntelligenceService, ProfileContext


def main() -> None:
    profile = ProfileContext(
        age=72,
        conditions=["Existing heart disease"],
        activity="Morning",
    )
    with IntelligenceService() as service:
        for scenario in (
            "normal",
            "upcoming_cold",
            "high_pollution",
            "combined_cold_pollution",
            "eleven_hour_advance_warning",
        ):
            result = service.run_demo(scenario=scenario, city="Patna", profile=profile)
            primary = result.advisories.primary
            print(f"\n--- Scenario: {scenario} ---")
            print(
                json.dumps(
                    {
                        "mode": result.mode.value,
                        "quality": result.data_quality.overall.value,
                        "primaryAdvisory": primary.model_dump(mode="json", by_alias=True)
                        if primary
                        else None,
                    },
                    indent=2,
                )
            )


if __name__ == "__main__":
    main()
