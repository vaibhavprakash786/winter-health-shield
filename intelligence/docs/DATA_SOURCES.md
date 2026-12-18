# External Data Sources & Attribution

Winter Heart Shield uses **Open-Meteo** public HTTPS APIs (no API credentials required for non-commercial hackathon/prototype evaluation).

---

## 1. Open-Meteo Geocoding API

- **Endpoint:** `https://geocoding-api.open-meteo.com/v1/search`
- **Docs:** https://open-meteo.com/en/docs/geocoding-api
- **Parameters used:** `name`, `count=10`, `language=en`, `format=json`, optional `countryCode` (ISO-3166-1 alpha-2).
- **Outputs:** `id`, `name`, `latitude`, `longitude`, `country_code`, `country`, `admin1` (state), `timezone`, `population`.
- **Safeguards:** Strict country-code filtering prevents silently selecting a foreign namesake city. Ambiguous same-country matches across states raise `LocationResolutionError` unless `state` or direct coordinates are provided. Profile fields are never transmitted.

---

## 2. Open-Meteo Weather Forecast API

- **Endpoint:** `https://api.open-meteo.com/v1/forecast`
- **Docs:** https://open-meteo.com/en/docs
- **Variables fetched:**
  - `current`: `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `wind_speed_10m`, `weather_code`
  - `hourly`: `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `wind_speed_10m`, `weather_code` (configured default horizon: `48` hours, up to `168` hours)
  - `daily`: `temperature_2m_min`, `temperature_2m_max`, `apparent_temperature_min`, `apparent_temperature_max`, `weather_code`, `sunrise`, `sunset` (default `7` days)
- **Units:** `temperature_unit=celsius`, `wind_speed_unit=kmh`, `relative_humidity=%`, ISO-8601 timestamps in resolved location timezone (`timezone=Asia/Kolkata` for Patna).
- **Observation vs. Modeled Data:** Open-Meteo `current` weather fields are NWP **modeled/nowcast** values (`observationType: "modeled"`), not raw ground-station METAR/AWS readings. Standard `/v1/forecast` responses do not include a separate model-run issue timestamp, so `weatherIssueTime` remains `null` in live mode rather than fabricating an issue time from retrieval time.

---

## 3. Open-Meteo Air Quality API

- **Endpoint:** `https://air-quality-api.open-meteo.com/v1/air-quality`
- **Docs:** https://open-meteo.com/en/docs/air-quality-api
- **Domain:** `domain=auto` (selects CAMS Global atmospheric model for India; CAMS Europe in Europe).
- **Variables fetched (`current` & `hourly`):** `us_aqi` (0–500 US EPA scale), `pm2_5`, `pm10`, `carbon_monoxide`, `nitrogen_dioxide`, `sulphur_dioxide`, `ozone` (all concentrations in `µg/m³`).
- **Horizon:** Configured default `96` hours (`forecast_days=4`).
- **Scale & Derivation Caveat:**
  - Returns **US AQI (`US_AQI`)**, **not** India National AQI (CPCB). The engine preserves `scale: "US_AQI"` strictly and never relabels or approximates it as Indian AQI.
  - Daily air-quality entries in `forecast.dailyAirQuality` are **derived** from hourly slots (`isDerived: true`, `aggregationMethod: "hourly_max"`, `isComplete: sampleCount >= 16`) and are never presented as official 24-hour regulatory AQI bulletins.

---

## 4. Rate Limits, Terms, and Attribution

- **Open-Meteo Free Tier Terms:** Non-commercial usage, CC BY 4.0 attribution required (`https://open-meteo.com/`).
- **Published Free-Tier Limits (subject to Open-Meteo policy):** 10,000 calls/day, 5,000 calls/hour, 600 calls/minute per IP.
- **Production Note:** Shared cloud NAT IPs (e.g., Lambda without dedicated IP or high-traffic deployments) can share rate limits; `BoundedTTLCache` (300s default TTL) and bounded retries (`429` + `Retry-After`) reduce upstream load.
