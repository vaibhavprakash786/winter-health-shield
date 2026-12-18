# Team Handoff — Member 2 (Intelligence) to Member 1 & Member 3

**Branch:** `feature/intelligence` (branched cleanly from `main` at `be06df1`; touches `intelligence/` only)  
**Package:** `winter-heart-shield-intelligence==1.0.0`

---

## 1. For Member 3 (AWS / Backend Lead)

### Import & Invoke

```python
from winter_heart_shield import (
    IntelligenceError,
    IntelligenceService,
    ProfileContext,
    to_frontend_dashboard,
)

service = IntelligenceService()
result = service.analyze(city="Patna", country_code="IN", profile=None)
payload = result.model_dump(mode="json", by_alias=True)
```

### Key Integration Notes

1. **Zero AWS credentials required** inside `intelligence/`.
2. **Error Handling:** Catch `IntelligenceError` -> return `exc.http_status_hint` and `exc.to_error_payload(correlation_id=...)`.
3. **Notification Dedupe:** Key DynamoDB dedupe records by `(recipient_id, advisory.id)`. `advisory.id` is deterministic and PII-free.
4. **Offline Mock Mode for B1 API Stage:** Pass `mode="demo", scenario="combined_cold_pollution"` (or `"eleven_hour_advance_warning"`) to `service.analyze(...)` before wiring live calls or for test endpoints.
5. **Reference Handler:** See `intelligence/examples/lambda_integration.py` and `intelligence/docs/AWS_INTEGRATION.md`.

---

## 2. For Member 1 (Vaibhav — Frontend Lead)

### Compatibility Status with Stage 5 (`origin/feature/frontend`)

Full field-by-field mapping is documented in `intelligence/docs/CONTRACT_ANALYSIS.md`. Two Stage 6 alignment items require your review before integrating:

1. **AQI Scale Alignment (`US_AQI` vs `India National AQI`):**
   - Open-Meteo Air Quality returns **US EPA AQI (`US_AQI`)** and concentrations (`µg/m³`), **not** CPCB India National AQI.
   - Per project integrity rules, `intelligence/` **never** relabels US AQI as `India National AQI`.
   - `to_frontend_dashboard()` emits `air.scale = "US AQI"` for live data and populates `compatibilityNotices`.
   - **Action needed in Stage 6:** Update `AirQuality['scale']` and `category()` in `frontend/src/api/dashboard.ts` to accept `'US AQI'` (Good / Moderate / Unhealthy for Sensitive Groups / Unhealthy / Very Unhealthy / Hazardous) alongside `'India National AQI'`, unless Member 3 adds an official CPCB station adapter.
2. **Timeline Lead-Time Reference (`timeline.ts`):**
   - `timeline(advisory, clock)` computes `start - issued`, whereas `AnalysisResult` provides explicit `leadTimeMinutes` / `leadTimeHours` computed from `generatedAt` (`clock`) to `windowStart`. Both match when `issued == clock`.
3. **Compatibility Adapter Ready:** `to_frontend_dashboard(result, activity=profile.activity)` produces the exact Stage 5 `DashboardResponse` shape, including the exact 5 Lucide precaution icon keys (`clock`, `air`, `layers`, `care`, `check`).
