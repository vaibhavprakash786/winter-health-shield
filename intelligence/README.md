# Winter Heart Shield — Intelligence Engine (`intelligence/`)

**Member 2 Contribution | AWS Winter Hacks 2026**

An explainable, deterministic, AWS Lambda-compatible Python environmental intelligence engine for **Winter Heart Shield**. It resolves cities (default demo: Patna, Bihar, India), fetches real weather and air-quality observations and forecasts from Open-Meteo, normalizes units and ISO-8601 timezones, evaluates configuration-driven rules, detects active and upcoming cold/pollution windows with exact advance lead time, and emits strict JSON payloads with full source attribution.

> **Environmental Awareness Disclaimer:** Winter Heart Shield is an environmental awareness prototype. It does **not** diagnose disease, predict heart attacks, recommend medical treatment, or guarantee safety. In a medical emergency in India, call **112**.

---

## Features

- **Location Resolution:** Open-Meteo Geocoding API with strict ISO-3166-1 country filtering, state disambiguation, Unicode/whitespace handling, and direct coordinate bypass.
- **Real Weather & Air Quality Providers:** Open-Meteo Forecast API (`°C`, `km/h`, `%`, WMO codes, 48h hourly / 7d daily) and Open-Meteo Air Quality API (`US_AQI`, `pm2_5`, `pm10`, `CO`, `NO2`, `SO2`, `O3` in `µg/m³`, CAMS `domain=auto`).
- **Strict Scale & Data-Quality Honesty:** Preserves `0.0°C` and `0` AQI, keeps missing values `null`, never relabels `US_AQI` as `India National AQI`, and labels stale/missing data honestly via `INSUFFICIENT_DATA_V1`.
- **Advance Forecast Window Engine:** Half-open `[start, end)` interval analysis merging contiguous compatible triggers without bridging missing hours, separating `active` vs `upcoming`, calculating exact `leadTimeMinutes`, and emitting deterministic PII-free IDs (`adv_<sha256>`).
- **18 Offline Deterministic Scenarios:** Runs raw Open-Meteo-shaped fixtures through the full normalization and rule pipeline (including `eleven_hour_advance_warning` and all Stage 5 frontend scenario aliases).
- **AWS Lambda Ready:** Minimal dependencies (`httpx`, `pydantic`, `pydantic-settings`, `tzdata`), zero network calls on import, warm-start HTTP client reuse, and `importlib.resources` rule loading.

---

## Installation & Setup

### Windows PowerShell

```powershell
cd intelligence
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -U pip
pip install -e ".[dev]"
```

### Ubuntu / Linux

```bash
cd intelligence
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -U pip
pip install -e ".[dev]"
```

Copy `.env.example` to `.env` if you want to customize timeouts, freshness limits, or log level (no API keys are required for Open-Meteo non-commercial use).

---

## CLI Usage

```powershell
# Live Patna analysis (human summary on stdout, JSON logs on stderr)
python -m winter_heart_shield.cli live --city Patna --country IN --human

# Live Patna analysis (strict JSON)
python -m winter_heart_shield.cli live --city Patna --country IN --pretty

# Offline deterministic 11-hour advance warning scenario
python -m winter_heart_shield.cli demo --scenario eleven_hour_advance_warning --pretty

# Offline combined cold + pollution scenario mapped to Stage-5 frontend contract
python -m winter_heart_shield.cli demo --scenario combined_cold_pollution --frontend-contract --pretty

# List all 18 offline scenarios and validate rules/settings
python -m winter_heart_shield.cli list-scenarios --pretty
python -m winter_heart_shield.cli validate-config --pretty
```

---

## Verification & Benchmarks (Measured on Windows 11, Python 3.13.16)

| Check | Result |
| --- | --- |
| Offline test suite (`pytest -m "not live"`) | **40 passed**, 1 live deselected, **93%** overall branch+line coverage |
| Live Open-Meteo smoke test (`pytest -m live`) | **1 passed** against live Open-Meteo Geocoding, Weather & Air Quality APIs |
| Ruff lint & format | **0 errors**, 56 files formatted |
| Mypy strict (`mypy src`) | **0 errors** across 42 source files |
| Wheel build (`python -m build`) | `winter_heart_shield_intelligence-1.0.0-py3-none-any.whl` (**76,463 bytes**), verified in fresh isolated venv |
| Measured latency | Import: `465.37 ms` · 24h/48h/168h window analysis: `1.40 / 2.57 / 9.03 ms` · Live Patna cold/cached: `1827.34 / 9.51 ms` |

---

## Documentation Index

- [Architecture](docs/ARCHITECTURE.md)
- [Contract Analysis (Stage 5 Frontend)](docs/CONTRACT_ANALYSIS.md)
- [API Contract](docs/API_CONTRACT.md)
- [Advisory Rules & Sources](docs/RULES.md)
- [External Data Sources](docs/DATA_SOURCES.md)
- [Error Handling & Caching](docs/ERROR_HANDLING.md)
- [AWS Lambda Integration](docs/AWS_INTEGRATION.md)
- [Testing Guide](docs/TESTING.md)
- [Team Handoff](docs/HANDOFF.md)

---

## Credits, Licenses & AI Disclosure

- **Weather & Air Quality Data:** [Open-Meteo](https://open-meteo.com/) (CC BY 4.0 for non-commercial use; Copernicus Atmosphere Monitoring Service / CAMS for air quality).
- **Environmental Reference Criteria:** India Meteorological Department (IMD) Cold Wave criteria, Central Pollution Control Board (CPCB) India National AQI breakpoints, US EPA AQI breakpoints.
- **Package License:** MIT. Runtime dependencies: `httpx` (BSD-3-Clause), `pydantic` / `pydantic-settings` (MIT), `tzdata` (Apache-2.0).
- **AI Assistance Disclosure:** Implemented and verified with AI coding agent assistance in accordance with AWS Winter Hacks submission guidelines.
