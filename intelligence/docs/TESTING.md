# Testing & Verification Guide

## 1. Test Organization

| Directory | Scope | Network Required |
| --- | --- | --- |
| `tests/unit/` | Unit conversions, AQI scale guards, timestamps, cache, logging, rules, windows, personalization | No |
| `tests/integration/test_providers_http.py` | Mocked HTTPX via `respx` (200, 4xx, 429, 5xx, timeouts, DNS/connect failures, malformed JSON) | No |
| `tests/contract/` | JSON Schema, strict JSON, Stage-5 frontend adapter, CLI, `lambda_integration.py` | No |
| `tests/regression/` | 11h advance warning, `0°C` & `0` AQI preservation, missing != 0, stale safety, gaps, all 18 scenarios | No |
| `tests/integration/test_live_smoke.py` | `@pytest.mark.live` opt-in smoke test hitting real Open-Meteo endpoints for Patna | Yes |

---

## 2. Running Tests

### Offline Suite + Coverage (Windows PowerShell)

```powershell
cd intelligence
.\.venv\Scripts\python.exe -m pytest -m "not live" --cov=winter_heart_shield --cov-report=term-missing
```

### Offline Suite + Coverage (Ubuntu / Linux)

```bash
cd intelligence
.venv/bin/python -m pytest -m "not live" --cov=winter_heart_shield --cov-report=term-missing
```

### Opt-In Live Smoke Test

```powershell
.\.venv\Scripts\python.exe -m pytest -m live -vv
```

### Static Analysis & Formatting

```powershell
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m mypy src
```

---

## 3. Adding New Fixtures

Place raw Open-Meteo-shaped JSON fixtures in `tests/fixtures/`, load them via the `fixture_loader("your_file.json")` pytest fixture in `tests/conftest.py`, and feed them through `normalize_weather_payload` / `normalize_air_quality_payload` or `respx` mocks so every fixture exercises the real pipeline.
