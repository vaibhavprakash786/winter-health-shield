# Error Handling & Reliability Policies

## 1. Exception Hierarchy (`winter_heart_shield.exceptions`)

All errors inherit from `IntelligenceError` and expose `.to_error_payload(correlation_id=...)` with machine-readable `code`, `category`, `message`, `retryable`, and `httpStatusHint` — never stack traces or credentials.

| Exception | Error Code | Category | HTTP Hint | Retryable | When Raised |
| --- | --- | --- | --- | --- | --- |
| `LocationResolutionError` | `LOCATION_RESOLUTION_ERROR` | `input` | `400` / `404` | No | Invalid city/coords, missing country match, or ambiguous city without `state` |
| `ProviderTimeoutError` | `PROVIDER_TIMEOUT` | `upstream_transient` | `504` | Yes | HTTPX connect/read/write/pool timeout after bounded retries |
| `ProviderRateLimitError` | `PROVIDER_RATE_LIMITED` | `upstream_transient` | `429` | Yes | HTTP 429 after bounded retries (includes capped `retryAfterSeconds`) |
| `ProviderUnavailableError` | `PROVIDER_UNAVAILABLE` | `upstream_transient` | `503` | Yes | HTTP 500/502/503/504 or transport/DNS errors after bounded retries |
| `InvalidProviderResponseError` | `INVALID_PROVIDER_RESPONSE` | `upstream_permanent` | `502` | No | Non-JSON, non-object JSON, missing blocks, or misaligned arrays |
| `ProviderError` | `PROVIDER_ERROR` | `upstream_permanent` | `502` | No | Permanent 4xx (`400`, `401`, `403`, `404`, `418`) without retrying |
| `DataNormalizationError` | `DATA_NORMALIZATION_ERROR` | `data_quality` | `422` | No | Invalid ISO timestamp, negative pollutant, `NaN`/`Inf`, unsupported unit |
| `UnsupportedAQIScaleError` | `UNSUPPORTED_AQI_SCALE` | `data_quality` | `422` | No | Unrecognized explicit AQI scale string |
| `ConfigurationError` | `CONFIGURATION_ERROR` | `configuration` | `500` | No | Non-HTTPS URL or untrusted provider hostname |
| `RuleConfigurationError` | `RULE_CONFIGURATION_ERROR` | `configuration` | `500` | No | Missing/malformed `rules.json` or duplicate `ruleId` |

---

## 2. Partial Failure & Degradation Semantics

- **Weather succeeds + AQI fails:** `IntelligenceService.fetch_conditions()` catches `ProviderError` on AQI, preserves valid weather data, sets `dataQuality.airQuality = "unavailable"`, adds an `EngineWarning`, evaluates weather-only rules (`COLD_TEMPERATURE_V1`, etc.), and leaves AQI/combined rules unevaluable.
- **AQI succeeds + Weather fails:** Preserves valid AQI data, sets `dataQuality.weather = "unavailable"`, evaluates AQI-only rules.
- **All providers fail in LIVE mode:** Raises the underlying `ProviderError` (`ProviderTimeoutError`, `ProviderRateLimitError`, etc.) so Member 3 can return HTTP 502/503/504. **Live mode never silently falls back to simulated/demo data.**
- **Stale / Missing Observations:** `dataQuality.overall != "fresh"` triggers `INSUFFICIENT_DATA_V1` and suppresses `routineSummary` so outdated or missing inputs never imply safe conditions.

---

## 3. Caching Policy (`cache.py`)

- `BoundedTTLCache` is an in-memory, `threading.Lock`-protected LRU+TTL cache (`max_entries=128`, `ttl_seconds=300` by default).
- Keys include only `(provider, locationKey, timezone, horizon/domain)`.
- **Profile isolation:** `ProfileContext` never enters any cache key or cached value.
- **Lambda note:** Warm containers benefit from reduced latency and upstream API calls; cold starts never fail if cache is empty.
