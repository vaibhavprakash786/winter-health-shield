# AWS Lambda Integration Guide (for Member 3)

This guide explains how Member 3 imports and runs `winter-heart-shield-intelligence` inside AWS Lambda (`backend/`, `infrastructure/`) without rewriting intelligence logic or requiring AWS credentials in this module.

---

## 1. Runtime & Packaging Requirements

- **Python runtime:** Python 3.12 or 3.13 (`requires-python >= 3.12`).
- **Runtime dependencies (pure Python + prebuilt wheels, 15 packages total):**
  - `httpx>=0.27.2,<1.0.0`
  - `pydantic>=2.9.2,<3.0.0`
  - `pydantic-settings>=2.6.0,<3.0.0`
  - `tzdata>=2024.2`
- **Build wheel:** `python -m build` produces `dist/winter_heart_shield_intelligence-1.0.0-py3-none-any.whl` (~76 KB).
- **Linux Lambda packaging (from Windows or macOS):** Use `--platform manylinux2014_x86_64 --only-binary=:all:` (or ARM64 `manylinux2014_aarch64`) when installing `pydantic-core` for Lambda layers/zips so native Rust extensions match Amazon Linux 2023.
- **Packaged resources:** `winter_heart_shield/data/rules.json` is loaded via `importlib.resources`, independent of working directory (`CWD`).

---

## 2. Warm-Start Lambda Usage

See `examples/lambda_integration.py` for a full runnable example.

```python
from winter_heart_shield import IntelligenceError, IntelligenceService, ProfileContext

_SERVICE: IntelligenceService | None = None


def get_service() -> IntelligenceService:
    global _SERVICE
    if _SERVICE is None:
        _SERVICE = IntelligenceService()  # Reuses HTTPX connection pool across warm calls
    return _SERVICE
```

### Lambda Handler Behavior

1. **Timeout configuration:** Configure Lambda timeout to **at least 15 seconds** (default outbound budget: connect 3s + read 8s + up to 2 bounded retries).
2. **Environment variables:** Override defaults via `WHS_*` variables (see `.env.example`), e.g. `WHS_LOG_LEVEL=INFO`, `WHS_CACHE_TTL_S=300`.
3. **Exception mapping:** Catch `IntelligenceError` and return `exc.http_status_hint` + `exc.to_error_payload(correlation_id=request_id)`.
4. **Partial results:** If weather succeeds and AQI fails, `analyze()` returns HTTP 200 equivalent `AnalysisResult` with `dataQuality.airQuality == "unavailable"` and `current.airQuality == null`. Check `result.data_quality` before triggering alerts.
5. **Notification deduplication (EventBridge + SNS):** Use `advisory.id` (e.g. `"adv_4ff309c40c490292"`) combined with verified recipient ID as your DynamoDB dedupe key:
   - Contains **zero PII** (derived from `locationKey|ruleId|ruleVersion|windowStart|windowEnd`).
   - Remains identical across repeated runs for the same forecast window.
   - Automatically rotates if forecast revisions shift `windowStart` or `windowEnd`.
6. **Multi-user isolation:** `ProfileContext` is passed per invocation, never cached in `BoundedTTLCache`, never sent to Open-Meteo, and never logged.
