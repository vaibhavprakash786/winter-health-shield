# API Contract — `winter_heart_shield`

## 1. Public Python Interface

```python
from winter_heart_shield import (
    IntelligenceService,
    ProfileContext,
    Settings,
    to_frontend_dashboard,
)

service = IntelligenceService(settings=Settings())

# End-to-end live analysis (Patna, India)
result = service.analyze(city="Patna", country_code="IN", profile=None)
payload = result.model_dump(mode="json", by_alias=True)

# Deterministic offline demo
demo = service.run_demo(scenario="eleven_hour_advance_warning", city="Patna")

# Optional Stage-5 DashboardResponse mapping
dashboard_dict = to_frontend_dashboard(result, activity="Morning")
```

### Additional Public Methods on `IntelligenceService`

- `resolve_location(city=..., country_code="IN", state=None, latitude=None, longitude=None, timezone=None)` -> `ResolvedLocation`
- `fetch_conditions(location)` -> `(weather_bundle, air_quality_bundle, sources, warnings, wx_failed, aq_failed)`
- `evaluate_conditions(location=..., weather=..., air_quality=..., forecast=..., profile=None, mode=...)` -> `AnalysisResult`
- `evaluate_forecast(location=..., forecast=..., profile=None, mode=...)` -> `AnalysisResult`
- `run_demo(scenario=..., city="Patna", profile=None, clock=None)` -> `AnalysisResult`

---

## 2. Enums & Field Semantics

- `mode`: `"live"` | `"demo"`
- `dataQuality.{weather, airQuality, forecast, overall}`: `"fresh"` | `"stale"` | `"missing"` | `"partial"` | `"unavailable"` | `"invalid"`
- `current.airQuality.scale`: `"US_AQI"` | `"INDIA_NATIONAL_AQI"` | `"UNKNOWN"`
- `advisories.{active, upcoming}[].status`: `"active"` | `"upcoming"` | `"expired"` | `"insufficient_data"`
- `advisories.{active, upcoming}[].priority`: `"routine"` | `"caution"` | `"elevated"`
- **Nullability:** Missing weather/pollutant fields stay `null` (never coerced to `0`). Valid `0` values (`0.0°C`, `0` AQI) are preserved as `0`.
- **Timestamps:** All serialized timestamps are strict ISO-8601 strings with explicit timezone offsets (e.g., `+05:30` for `Asia/Kolkata`).

---

## 3. JSON Schema Generation

```python
import json
from winter_heart_shield import AnalysisResult

print(json.dumps(AnalysisResult.model_json_schema(), indent=2))
```

---

## 4. Representative Output (`eleven_hour_advance_warning`)

```json
{
  "schemaVersion": "1.0.0",
  "mode": "demo",
  "scenario": "eleven_hour_advance_warning",
  "location": {
    "city": "Patna",
    "state": "Bihar",
    "countryCode": "IN",
    "timezone": "Asia/Kolkata"
  },
  "generatedAt": "2026-12-18T19:00:00+05:30",
  "dataQuality": {
    "weather": "fresh",
    "airQuality": "fresh",
    "forecast": "fresh",
    "overall": "fresh"
  },
  "advisories": {
    "active": [],
    "upcoming": [
      {
        "id": "adv_4ff309c40c490292",
        "ruleId": "COLD_TEMPERATURE_V1",
        "ruleVersion": "1.0.0",
        "status": "upcoming",
        "priority": "caution",
        "windowStart": "2026-12-19T06:00:00+05:30",
        "windowEnd": "2026-12-19T10:00:00+05:30",
        "durationMinutes": 240,
        "leadTimeMinutes": 660,
        "leadTimeHours": 11.0,
        "coldSpell": false,
        "isSimulated": true
      }
    ]
  }
}
```
