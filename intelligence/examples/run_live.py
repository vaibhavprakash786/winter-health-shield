"""Live Open-Meteo analysis demonstration script for Patna, Bihar, India."""

from __future__ import annotations

import json

from winter_heart_shield import IntelligenceService


def main() -> None:
    with IntelligenceService() as service:
        result = service.analyze(city="Patna", country_code="IN", mode="live")
        print(json.dumps(result.model_dump(mode="json", by_alias=True), indent=2))


if __name__ == "__main__":
    main()
