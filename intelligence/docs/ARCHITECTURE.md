# Architecture — Winter Heart Shield Intelligence Engine

## 1. System Overview

`winter_heart_shield` is a self-contained, AWS Lambda-compatible Python 3.12+ package under `intelligence/`. It is strictly decoupled from web frameworks (`FastAPI`), databases (`DynamoDB`), authentication (`Cognito`), and notifications (`SNS`), which belong to Member 3 (`backend/`, `infrastructure/`).

### High-Level Data Flow

```mermaid
flowchart LR
    Caller["Caller / AWS Lambda / CLI"] --> Service["IntelligenceService"]
    Service -->|"Resolve city or coords"| Geo["OpenMeteoGeocodingProvider"]
    Service -->|"Bounded concurrent fetch"| WX["OpenMeteoWeatherProvider"]
    Service -->|"Bounded concurrent fetch"| AQ["OpenMeteoAirQualityProvider"]
    Geo & WX & AQ --> HTTP["BoundedHttpClient (HTTPS, timeouts, retries, cache)"]
    WX --> NormWX["Weather Normalizer (°C, km/h, %, TZ)"]
    AQ --> NormAQ["AQI Normalizer (Scale-locked, ug/m3)"]
    NormWX & NormAQ --> Freshness["Freshness & Quality Evaluator"]
    Freshness --> Rules["Deterministic Rule Engine (rules.json)"]
    Rules --> Windows["Forecast Window & Advance Advisory Engine"]
    Windows --> Personal["Optional Non-Clinical Personalization"]
    Personal --> Result["AnalysisResult (Strict JSON)"]
    Result --> Adapter["FrontendDashboardAdapter (Optional Stage-5 mapping)"]
```

### Live Request Sequence

```mermaid
sequenceDiagram
    participant L as Member 3 Lambda
    participant S as IntelligenceService
    participant G as Open-Meteo Geocoding
    participant W as Open-Meteo Weather
    participant A as Open-Meteo Air Quality
    participant E as Advisory Engine

    L->>S: analyze(city="Patna", country_code="IN", profile=...)
    S->>G: resolve(LocationQuery) [cached if repeated]
    G-->>S: ResolvedLocation(lat=25.594, lon=85.136, tz="Asia/Kolkata")
    par Concurrent bounded fetch
        S->>W: fetch_weather(location)
        S->>A: fetch_air_quality(location)
    end
    W-->>S: Current + 48h/7d forecast (Celsius, km/h)
    A-->>S: Current + 96h forecast (US_AQI, ug/m3)
    S->>E: normalize -> evaluate_data_quality -> rules -> forecast_windows
    Note over E: ProfileContext never sent to providers or cache
    E-->>S: AnalysisResult (active + upcoming advisories + evidence)
    S-->>L: Strict JSON-serializable AnalysisResult
```

---

## 2. Layer Responsibilities

| Layer | Package Path | Responsibility |
| --- | --- | --- |
| Configuration & Logging | `config.py`, `logging_config.py` | Env settings (`WHS_*`), host allowlisting, packaged `rules.json` loading via `importlib.resources`, PII-scrubbed CloudWatch JSON logging to `stderr`. |
| Domain & Response Models | `models/*.py` | Pydantic v2 strict models rejecting `NaN`/`Inf`, preserving `0`, enforcing timezone-aware datetimes and camelCase JSON aliases. |
| Caching | `cache.py` | Thread-safe bounded LRU+TTL cache (`BoundedTTLCache`) scoped strictly to regional provider payloads (never profile data). |
| External Providers | `providers/*.py` | `BoundedHttpClient` (HTTPS-only, explicit connect/read/write/pool timeouts, exponential backoff + jitter + `Retry-After` on 429/5xx, zero retries on 4xx) + Open-Meteo Geocoding, Weather, and Air Quality adapters. |
| Normalization | `normalization/*.py` | Unit conversion (`°C`, `km/h`, `%`, `µg/m³`), strict AQI scale detection (`US_AQI` vs `INDIA_NATIONAL_AQI` vs `UNKNOWN`), chronological sorting, deduplication, and gap detection. |
| Advisory Engine | `engine/*.py` | Declarative rule loader (`thresholds.py`), freshness classifier (`freshness.py`), single-slot rule evaluator (`rules.py`), interval merging & advance lead-time engine (`forecast_windows.py`), non-clinical personalization (`personalization.py`), plain-language copy (`explanations.py`). |
| Service & Scenarios | `service.py`, `scenarios.py` | Dependency-injected `IntelligenceService` orchestrator + 18 deterministic offline scenarios running through the exact same normalization and rule pipeline. |
| Contract Adapter | `adapters/frontend_contract.py` | Maps canonical `AnalysisResult` to Stage 5 `DashboardResponse` while preserving AQI scale honesty. |

---

## 3. Forecast Window Algorithm (`engine/forecast_windows.py`)

1. **Chronological Indexing (`O(n log n)`):** Combines `weather_hourly` and `air_quality_hourly` timestamps by UTC instant (`O((W + A) log (W + A))`).
2. **Half-Open Intervals `[start, end)`:** Each slot uses validated consecutive spacing (`intervalEnd`) from `align_time_series()`. Irregular gaps leave `intervalEnd = None` on trailing irregular slots and mark `coverageComplete = False`.
3. **Elapsed Filtering:** Any interval with `end <= clock` is excluded immediately so expired forecasts never produce active or upcoming advisories.
4. **Per-Slot Evaluation (`O(n)`):** Computes 6-hour lookback temperature drops using exact UTC time deltas, evaluates cold rules and scale-matched AQI rules, and resolves simultaneous cold + AQI triggers into `COMBINED_COLD_AQI_V1` while retaining all underlying `RuleEvidence`.
5. **Contiguous Merging (`O(n)`):** Adjacent slots merge **only** when `prev.end == curr.start` (zero missing gap) AND `(prev.group, prev.priority) == (curr.group, curr.priority)`. Priority shifts (e.g., `caution` -> `elevated`) or missing forecast hours emit distinct windows.
6. **Active vs Upcoming & Lead Time:**
   - `start <= clock < end` -> `status = "active"`, `leadTimeMinutes = 0`
   - `start > clock` -> `status = "upcoming"`, `leadTimeMinutes = floor((start - clock) / 60s)`
7. **Deterministic Deduplication ID:** `adv_<sha256(locationKey|ruleId|ruleVersion|startUTC|endUTC)[:16]>` — zero PII, invariant across identical runs, updates automatically if forecast revisions shift window boundaries.
