# Contract Analysis — Winter Heart Shield Intelligence Engine

**Date:** 2026-12-18  
**Branch inspected:** `origin/feature/frontend` (commit `194d0d1`, Stage 5)  
**Target branch:** `feature/intelligence` (branched from `main` at `be06df1`)  
**Status:** Provisional analysis based on `origin/feature/frontend`; not yet formally signed off by Member 1 (Vaibhav) and Member 3 (AWS/Backend).

---

## 1. Inspected Repository Artifacts

The following files on `origin/feature/frontend` were inspected non-destructively via `git show`:

- `AGENTS.md`
- `frontend/public/mock/conditions.json`
- `frontend/src/api/conditions.ts`
- `frontend/src/api/dashboard.ts`
- `frontend/src/api/demo.ts`
- `frontend/src/api/notifications.ts`
- `frontend/src/api/timeline.ts`
- `frontend/src/data/dashboardScenarios.ts`
- `frontend/src/context/EnvironmentalProvider.tsx`
- `frontend/src/components/dashboard/AdvisoryCard.tsx`
- `frontend/src/components/dashboard/Readings.tsx`
- `frontend/src/components/dashboard/Summaries.tsx`
- `frontend/src/components/forecast/AdvisoryTimeline.tsx`
- `frontend/src/components/forecast/ForecastExplorer.tsx`
- `frontend/src/pages/DashboardPage.tsx`
- `frontend/src/pages/ForecastPage.tsx`
- `frontend/src/pages/ProfilePage.tsx`

No `intelligence/`, `backend/`, `infrastructure/`, or `docs/` directory existed on either `main` or `origin/feature/frontend`.

---

## 2. Existing Frontend Data Contract (`frontend/src/api/`)

### 2.1 Early Conditions Contract (`conditions.ts`, `public/mock/conditions.json`)

```ts
export interface Conditions {
  observedAt: string       // ISO-8601 with explicit offset (Z or ±HH:MM), <= Date.now()
  temperatureC: number     // Finite number, °C
  aqi: number              // Integer 0..500
  scale: 'India National AQI'
}
```

### 2.2 Dashboard Contract (`dashboard.ts`)

| Field | Type | Required | Units / Constraints | Nullability / Notes |
| --- | --- | --- | --- | --- |
| `meta.source` | `string` | Yes | Human-readable attribution | e.g., `"Open-Meteo"` |
| `meta.city` | `string` | Yes | City display name | e.g., `"Patna"` |
| `meta.clock` | `string` | Yes | ISO-8601 with offset | Evaluation timestamp |
| `meta.freshness` | `'recent' \| 'missing' \| 'stale'` | Yes | Enum | Frontend checks `freshness === 'recent'` before showing advisory |
| `weather.temperatureC` | `number` | Optional | °C (finite) | Omitted if missing |
| `weather.observedAt` | `string` | Optional | ISO-8601 with offset | Observation/model valid time |
| `weather.feelsLike` | `number` | Optional | °C (finite) | Apparent temperature |
| `weather.description` | `string` | Optional | Text | Mapped from WMO weather code |
| `weather.wind` | `number` | Optional | km/h (finite) | `Readings.tsx` renders `Wind {weather.wind} km/h` |
| `weather.humidity` | `number` | Optional | % (finite) | `Readings.tsx` renders `Humidity {weather.humidity}%` |
| `air.aqi` | `number` | Optional | Integer `0..500` | Omitted if unavailable |
| `air.scale` | `'India National AQI'` | Optional | Strict literal in current UI | **Compatibility issue — see §5** |
| `air.observedAt` | `string` | Optional | ISO-8601 with offset | Observation/model valid time |
| `air.pm25` | `number` | Optional | `µg/m³` | Optional in `AirQualityCard` |
| `forecast` | `ForecastEntry[]` | Optional | Daily entries (up to 7 days) | Required non-empty to render dashboard/forecast |
| `forecast[].at` | `string` | Yes | ISO-8601 midnight in `Asia/Kolkata` | Used by `overlaps(day, advisory)` |
| `forecast[].date` | `string` | Yes | e.g. `"19 Dec"` | Display label |
| `forecast[].lowC` | `number` | Yes | °C | Daily minimum |
| `forecast[].highC` | `number` | Optional | °C | Daily maximum |
| `forecast[].description` | `string` | Optional | Text | Daily summary |
| `forecast[].hourly` | `HourlyForecastEntry[]` | Optional | `{ at, temperatureC, feelsLike? }` | Hourly slots for selected day |
| `forecast[].air` | `{ aqi, scale, pm25? }` | Optional | Daily AQI summary | Note: `AirForecast` checks `category(air.aqi, air.scale)` |
| `forecastIssued` | `string` | Optional | ISO-8601 with offset | Forecast issue/generation timestamp |
| `coldSpell` | `boolean` | Optional | Boolean | Used by `ForecastExplorer` to highlight `coldDays` |
| `advisory.id` | `string` | Optional | Deterministic identifier | Used for preview/dedup history |
| `advisory.level` | `string` | Yes (if advisory) | `'Routine awareness' \| 'Environmental caution' \| 'Elevated environmental concern'` | `AdvisoryCard` checks `=== 'Routine awareness'` for teal vs orange styling |
| `advisory.title` | `string` | Yes | Text | Headline |
| `advisory.explanation` | `string` | Yes | Text | Plain-language reason |
| `advisory.issued` | `string` | Yes | ISO-8601 with offset | Must satisfy `issued <= clock` and `issued < end` (`timeline.ts`) |
| `advisory.start` | `string` | Yes | ISO-8601 with offset | Window start (`start < end`) |
| `advisory.end` | `string` | Yes | ISO-8601 with offset | Window end |
| `advisory.factors` | `string[]` | Yes | List of factor labels | Joined with ` · ` |
| `advisory.activity` | `string` | Yes | From profile | `'No preference' \| 'Morning' \| 'Afternoon' \| 'Evening'` |
| `advisory.precautions` | `{ icon, text }[]` | Yes | `icon` in `'clock' \| 'air' \| 'layers' \| 'care' \| 'check'` | Mapped directly to Lucide icons in `AdvisoryCard.tsx` |

### 2.3 Profile Contract (`demo.ts`, `ProfilePage.tsx`)

```ts
export const conditions = [
  'High blood pressure',
  'Diabetes',
  'Existing heart disease',
  'Previous heart attack',
  'No known conditions',
  'Prefer not to disclose',
] as const

export interface HealthProfile {
  name: string               // Required in UI; NOT needed or logged by intelligence
  age: number                // Whole years 1..120
  city: string               // City name
  conditions: Condition[]    // Optional contextual flags
  activity: string           // 'No preference' | 'Morning' | 'Afternoon' | 'Evening'
  notifications:
    | { enabled: false }
    | { enabled: true; consent: true; email?: string }
}
```

> **Privacy rule:** The intelligence engine should only accept non-identifying optional context (`age`, `conditions`, `activity_preference`) and must never require or store `name`, `email`, or notification targets.

### 2.4 Frontend Scenario Names (`dashboardScenarios.ts`)

| Frontend Scenario Key | Label | Intelligence Engine Equivalent |
| --- | --- | --- |
| `combined` | Cold and pollution | `combined_cold_pollution` |
| `routine` | Routine conditions | `normal` |
| `cold` | Upcoming cold spell | `upcoming_cold` |
| `pollution` | Poor air quality | `high_pollution` |
| `missing` | Missing observations | `missing_weather` |
| `stale` | Outdated observations | `stale_weather` |
| `failed` | Request failure | `provider_timeout` |

---

## 3. Frontend Rendering & Timeline Invariants

1. **Advisory Gate (`EnvironmentalProvider.tsx`):**
   - Renders children only when `meta.freshness === 'recent' && data.weather && data.air && forecast?.length && advisory && period !== 'Invalid timing' && period !== 'Expired'`.
   - When `freshness === 'stale'`, displays `"Outdated observations"` and optionally passes `data` to `historical(data)`.
   - When `freshness === 'missing'` or fields are invalid, displays `"Data unavailable"` and withholds advisory/forecast.
2. **Timeline Calculation (`timeline.ts`):**
   - `timeline(advisory, clock)` requires `issued <= clock`, `start < end`, `issued < end`.
   - Returns `'Expired'` if `clock >= end`, `'In progress'` if `clock >= start`, otherwise formats `start - issued` in hours/minutes.
   - **Important:** Notice `timeline.ts` computes lead time as `start - issued` in the Stage 4/5 frontend, whereas the Intelligence Engine computes lead time from `clock` (current evaluation time) to `windowStart` (`start - clock`). When `issued == clock` (fresh evaluation), `start - issued == start - clock`. We document this nuance for Member 1.
3. **Midnight Overlap (`timeline.ts`):**
   - `overlaps(day, advisory)` assumes `day.at` is `YYYY-MM-DDT00:00:00+05:30` (Asia/Kolkata midnight) and checks `[midnight, midnight + 86400s)` against `[start, end)`.
4. **Precaution Icons (`AdvisoryCard.tsx`):**
   - Strictly restricted to `{'clock', 'air', 'layers', 'care', 'check'}`. Any unknown icon key would resolve to `undefined` in React and crash `AdvisoryCard`. The frontend adapter MUST only emit keys from this 5-value set.

---

## 4. Compatibility Issues & Proposed Mappings

### Issue 1: AQI Scale Mismatch (`India National AQI` vs `US_AQI`)
- **Frontend current state:** `conditions.ts`, `dashboard.ts`, `Readings.tsx`, and `ForecastExplorer.tsx` strictly validate `scale === 'India National AQI'` and return `undefined` category for any other scale.
- **Live provider reality:** Open-Meteo Air Quality API provides `us_aqi` (US EPA AQI, 0–500) and pollutant concentrations (`pm2_5`, `pm10`, `co`, `no2`, `so2`, `o3` from CAMS Global atmospheric model), **not** CPCB India National AQI.
- **Compliance rule:** US AQI MUST NEVER be relabeled as `India National AQI`, and an unvalidated/approximate conversion MUST NOT be presented as official Indian AQI.
- **Resolution in `intelligence/`:**
  1. The canonical `AnalysisResult` model uses explicit enum `AQIScale`: `US_AQI`, `INDIA_NATIONAL_AQI`, `UNKNOWN`. Live Open-Meteo results always carry `scale = "US_AQI"`.
  2. `adapters/frontend_contract.py` preserves `air.scale` honestly (`"US AQI"` for live Open-Meteo data, `"India National AQI"` when the source actually supplies India-scale data such as India-scale demo fixtures). It attaches a `compatibilityNotices` field explaining why `category()` in the Stage 5 UI will show `"Classification unavailable"` unless Stage 6 updates `category()` to support `"US AQI"` bands (or Member 3 integrates an official CPCB feed).
  3. **Action needed from Team (Stage 6):** Member 1 + Member 3 approve updating `AirQuality['scale']` in `frontend/src/api/dashboard.ts` to `'India National AQI' | 'US AQI'` and adding US EPA band labels in `category()`.

### Issue 2: Single `advisory` vs `advisories.active` + `advisories.upcoming`
- **Frontend current state:** `DashboardResponse` expects a single optional `advisory?: Advisory` object, even when no trigger is active (`level: 'Routine awareness'`).
- **Intelligence Engine canonical model:** Supports structured `advisories.active[]`, `advisories.upcoming[]`, and `advisories.primary` (plus `routine` fallback when no hazardous trigger is active), each with full rule evidence, `ruleId`, `ruleVersion`, `leadTimeMinutes`, and deterministic `id`.
- **Mapping:** `FrontendDashboardAdapter` selects the highest-priority active or nearest upcoming advisory for `advisory`, or synthesizes a `Routine awareness` advisory when conditions are normal and data is fresh, ensuring the Stage 5 `EnvironmentalPanel` works seamlessly without fabricating hazardous alerts.

### Issue 3: Partial Availability (Weather OK, AQI Missing/Stale)
- **Frontend current state:** `EnvironmentalPanel` withholds the entire dashboard advisory if `!data.air`.
- **Intelligence Engine canonical model:** Preserves valid weather and evaluates weather-only rules while marking `dataQuality.airQuality = "unavailable"` (or `"stale"`), adding a warning.
- **Mapping:** The canonical `AnalysisResult` retains full partial data and weather-only advisories. In `FrontendDashboardAdapter`, `air` is omitted (`None`) when unavailable so the frontend never treats missing AQI as `0`, and `meta.freshness` reflects the worst critical status or partial status per caller option.

### Issue 4: Advisory IDs & Deduplication
- **Frontend current state:** Uses static `'PAT-1812-' + scenario.toUpperCase()`.
- **Intelligence Engine canonical model:** Generates deterministic SHA-256-based IDs derived from `(locationKey, ruleId, ruleVersion, windowStartISO, windowEndISO)` — never containing user PII — enabling Member 3 to deduplicate SNS alerts reliably across repeated EventBridge runs.

### Issue 5: `observedAt` Future-Check in `conditions.ts`
- `conditions.ts` rejects `Date.parse(data.observedAt) > Date.now()`. Open-Meteo `current.time` is snapped to 15-minute intervals and usually `<= now`, though slight clock skew could occur. Normalization validates against clock skew and marks unexpected future observation timestamps as invalid/anomalous.

---

## 5. Summary of Contracts Provided by `intelligence/`

1. **Canonical Intelligence Contract (`AnalysisResult`):** Full, scale-honest, evidence-rich response for Member 3's Lambda API and future Stage 6 frontend integration. Schema exported via `AnalysisResult.model_json_schema()`.
2. **Frontend Legacy/Stage-5 Adapter (`to_frontend_dashboard` in `winter_heart_shield.adapters.frontend_contract`):** Converts any `AnalysisResult` into the exact `DashboardResponse` structure expected by `frontend/src/api/dashboard.ts` (with honest scale preservation and `compatibilityNotices`).
