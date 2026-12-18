# Environmental Advisory Rules Reference (`data/rules.json`)

All rules are deterministic, configuration-driven, and loaded from packaged `winter_heart_shield/data/rules.json`. No LLM, random score, or clinical risk probability is used.

> **Important:** Rules labeled `isPrototypeAssumption: true` are project-defined awareness thresholds for this hackathon prototype. They do not constitute medical diagnosis or personalized clinical thresholds.

---

## Rule Inventory

| Rule ID | Version | Metric | Operator & Threshold | Unit / Scale | Priority | Source / Basis | Prototype Assumption |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `COLD_TEMPERATURE_V1` | `1.0.0` | `temperature_c` | `<= 10.0` | `celsius` | `caution` | IMD Plains Cold Wave entry prerequisite (10°C min temp), adapted for hourly awareness | Yes |
| `SEVERE_COLD_TEMPERATURE_V1` | `1.0.0` | `temperature_c` | `<= 4.0` | `celsius` | `elevated` | IMD Plains Cold Wave actual minimum temperature criterion (`<= 4.0°C`) | No |
| `LOW_APPARENT_TEMPERATURE_V1` | `1.0.0` | `apparent_temperature_c` | `<= 6.0` | `celsius` | `caution` | Wind-chill winter outdoor discomfort threshold | Yes |
| `RAPID_TEMPERATURE_DROP_V1` | `1.0.0` | `temperature_drop_6h_c` | `drop >= 6.0` in 6h AND ending `<= 12.0` | `celsius` | `caution` | Sudden evening/overnight winter cooling | Yes |
| `ELEVATED_AQI_US_V1` | `1.0.0` | `aqi` | `>= 151` | `index` (`US_AQI` only) | `caution` | US EPA Air Quality Index "Unhealthy" breakpoint (151–200) | No |
| `VERY_HIGH_AQI_US_V1` | `1.0.0` | `aqi` | `>= 201` | `index` (`US_AQI` only) | `elevated` | US EPA Air Quality Index "Very Unhealthy" breakpoint (201+) | No |
| `ELEVATED_AQI_INDIA_V1` | `1.0.0` | `aqi` | `>= 201` | `index` (`INDIA_NATIONAL_AQI` only) | `caution` | CPCB India National AQI "Poor" breakpoint (201–300) | No |
| `VERY_HIGH_AQI_INDIA_V1` | `1.0.0` | `aqi` | `>= 301` | `index` (`INDIA_NATIONAL_AQI` only) | `elevated` | CPCB India National AQI "Very Poor / Severe" breakpoint (301+) | No |
| `ELEVATED_PM25_V1` | `1.0.0` | `pm25` | `>= 75.0` | `ug/m3` | `caution` | Hourly particulate screening (informed by CPCB 24h Moderately Polluted 61–90 µg/m³) | Yes |
| `COMBINED_COLD_AQI_V1` | `1.0.0` | `cold_and_air_quality` | Any cold trigger AND any AQI/PM2.5 trigger in same slot | `composite` (`US_AQI` or `INDIA_NATIONAL_AQI`) | `elevated` | Composite winter cold + pollution caution | Yes |
| `PERSISTENT_COLD_SPELL_V1` | `1.0.0` | `consecutive_cold_hours` | `>= 6` consecutive hours | `hours` | `elevated` | Multi-hour cold spell duration threshold | Yes |
| `INSUFFICIENT_DATA_V1` | `1.0.0` | `data_quality` | `overall != "fresh"` | `status` | `caution` | Prevents reassuring "safe/routine" output on missing/stale data | No |

---

## Conflict Resolution & Scale Rules

1. **Strict Scale Isolation:** `ELEVATED_AQI_US_V1` / `VERY_HIGH_AQI_US_V1` execute **only** when `scale == "US_AQI"`. `ELEVATED_AQI_INDIA_V1` / `VERY_HIGH_AQI_INDIA_V1` execute **only** when `scale == "INDIA_NATIONAL_AQI"`. Unknown scales mark AQI rules `evaluable=false` and fall back to PM2.5 screening (`ELEVATED_PM25_V1`) if PM2.5 is available.
2. **Combined Precedence:** When both cold and AQI/PM2.5 triggers fire in the same hourly slot, `COMBINED_COLD_AQI_V1` (`elevated`) becomes the slot's primary rule while preserving all underlying weather and AQI `RuleEvidence` objects.
3. **No Safe Classification:** When no environmental triggers fire and `dataQuality.overall == "fresh"`, the engine emits `ROUTINE_AWARENESS_V1` (`priority="routine"`) encouraging routine preparation — never claiming medical safety.
