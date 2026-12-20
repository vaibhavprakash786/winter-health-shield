> Historical design notes. See [the deployment handout](member-3.md) for the current cloud features and checks.

# Smart Sunlight Planner integration proposal

This is a frontend handoff for discussion. No shared contract has changed.

## Member 2 · Intelligence

Use the existing city resolution, provider requests and advisory analysis. The browser only calls the existing signed-in advisory service. The current adapter already supplies hourly temperature and optional apparent temperature. The local server joins PM2.5 by valid time and attaches active and upcoming warning windows. Do not use current US AQI or daily maximum AQI as hourly values.

Proposed inputs for the internal DaylightPlan view model in frontend/src/api/sunlight.ts follow. Agree transport names and nullable types together before changing the response.

| Target | Source and normalization |
| --- | --- |
| meta, issued | Resolved city, provider names, analysis clock, simulated flag, freshness and forecast issue time. Use ISO 8601 with offset. Include separate weather and air issue/validity times when available. |
| sunrise, sunset | Existing daily sunrise and sunset for that city and IST calendar date. |
| hours[].at | Inclusive IST start of a one-hour interval. Retain explicit offset. |
| temperatureC, feelsLike, windKmh | Existing hourly temperature_2m, apparent_temperature in °C and wind_speed_10m in km/h. |
| sunshineMinutes, directWm2 | Add hourly sunshine_duration in seconds divided by 60 and optional direct_radiation in W/m². Preserve zero. |
| cloudPercent, uv, precipitationPercent | Add hourly cloud_cover (%), uv_index (actual sky) and precipitation_probability (%). Label precipitation as such because it includes more than rain. |
| pm25, usAqi | Join hourly pm2_5 in µg/m³ and us_aqi by valid time. Confirm scale before mapping. |
| warnings, caution | Preserve non-routine active and upcoming windows, IDs, titles and coverage. Supply any per-hour caution and a concise public explanation. |
| suggestedAt, reason | Optional nominated hour and plain-language comparison from the intelligence service. Omit the nomination if no suitable hour remains. Agree on interval start and exclusive end if durations other than one hour are needed. |

Check [Open-Meteo forecast variable intervals](https://open-meteo.com/en/docs) before merging series. For an interval from 11 to 12, use the preceding-hour aggregates reported at 12 for sunshine, direct radiation, UV and precipitation probability. Match instantaneous readings by their own valid times. Verify that each series has matching location, units, time zone and coverage. See the [air quality API](https://open-meteo.com/en/docs/air-quality-api).

Select windows in intelligence only. Require daylight, fresh complete coverage and no overlapping warning. Account for wind, cold, UV, precipitation and pollution before considering sunshine. Return explicit missing or stale states, sunset, cloud, pollution, wind, rain, high UV and no-opportunity reasons. Keep unknowns null, never zero-fill. Check warning boundaries, midnight, missing hours and stale data. Supply anonymized examples for all cases in frontend/src/data/sunlightScenarios.ts. Follow [WHO UV guidance](https://www.who.int/news-room/questions-and-answers/item/radiation-the-ultraviolet-(uv)-index) from index 3.

## Member 3 · API and hosting

After joint approval, pass the optional fields through the authenticated POST /api/advisories response without changing existing consumers or history behavior. Verify session-based profile resolution, per-user isolation, no shared cache of personal responses, provider errors, timeouts and freshness. Keep profile details out of logs. Serve /sunlight through the React fallback on direct navigation. Test on the deployed origin. Scheduled reminders remain out of scope until an authenticated, consent-based delivery service with cancellation exists.

## Member 1 · Frontend follow-up

Map the approved payload in fromDashboard, including routine versus blocking periods. Retest live response parity, timing, dashboard, copy, stale data and history. Local development examples are available on /sunlight via Explore fictional demo scenarios. They do not call providers, save history or send messages.
