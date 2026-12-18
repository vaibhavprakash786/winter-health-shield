# Winter Heart Shield in India

Research snapshot, 18 December 2026. This review covers published features and the running prototype. It does not establish market exclusivity, demand or clinical effectiveness.

## Decision

Pilot with older walkers and a relative in Patna. The question to test is whether a family can agree on a practical change of time when a warmer morning still has substantial particle pollution. Keep the product seasonal until the team has validated a separate hot-weather design. Avoid presenting the warmest hour as the best choice.

## Why this is timely

- The [17 December IMD bulletin, page 4](https://internal.imd.gov.in/press_release/20261217_pr_5591.pdf#page=4) forecast cold-day conditions in pockets of Bihar and western Uttar Pradesh for 17–18 December. This is a regional forecast, not a warning for every locality.
- A [2024 ten-city Indian study](https://pubmed.ncbi.nlm.nih.gov/38969471/) associated each 10 µg/m³ increase in two-day average PM2.5 with 1.4% higher daily mortality (95% CI 0.7–2.2%). This population association cannot quantify the effect of rescheduling one walk.
- [India’s NCDC air pollution advisory](https://ncdc.mohfw.gov.in/uploads/pdf/Enclosure%201.%20DO%20letter%20from%20Secretary%2C%20DoHFW%20to%20CS_AP%20Advisory_2025.pdf#page=20) identifies older people and people with underlying conditions as vulnerable and discusses exercise timing and traffic exposure. Published public guidance should take precedence over a relative comparison.

## What already exists

| Public feature evidence | Implication |
| --- | --- |
| [IMD Mausamgram](https://mausam.imd.gov.in/Forecast/marquee_data/Press%20Release_Press%20Information%20Bureau%20%281%29.pdf#page=2) offers local weather forecasts in Indian languages. [NDMA Sachet](https://sachet.ndma.gov.in/) publishes location-based alerts. | Local weather and translated alerts are established services. |
| [AQI.in](https://www.aqi.in/aqi-app) lists advice for heart issues alongside maps and historical comparisons. | A health profile plus an AQI label is weak differentiation. |
| [IQAir AirVisual](https://www.iqair.com/gb/support/knowledge-base/how-can-i-access-air-quality-forecasts-through-the-airvisual-app-and-website) and [Plume Labs](https://play.google.com/store/apps/details?id=com.plumelabs.air) support planning around pollution forecasts. | Finding a time for exercise is already a competing use case. |

The reviewed pages did not document the whole workflow below. Features beyond these pages may exist.

## What the prototype does differently

1. Choose a usual start and a same-day delay limit of 1, 2, 4, 6 or 8 hours.
2. Compare measured forecast points at matching timestamps. The earliest later start must be strictly warmer, have strictly lower PM2.5 and overlap no more minutes of non-routine advisories for the same 30-minute walk. Overlapping windows count once.
3. When no start qualifies, explain the limitation. Never fill missing hourly PM2.5 from a daily index. Users can still compare times manually.
4. Copy a Hindi or English note showing city, date, two times, temperatures, particle concentrations and advisory overlap. It omits identity, contact details and conditions. Copying places the note on the device clipboard. It does not contact anyone.

For a reproducible demonstration, use the integrated server, the combined example and 19 December. From 06:00, a two-hour delay gives no match. With eight hours available, compare noon. Simulated PM2.5 falls from 96.8 to 42.8 µg/m³. These values are fictional.

## Feasibility and risks

- **Engineering** — The local bridge reuses one analysis for weather, particles and advisory windows. The comparison requires no additional provider requests, device sensors, language model or messaging service. The static build uses fixtures. A cloud deployment needs the enriched fields from the local bridge, hosting, monitoring, provider licensing review and abuse controls.
- **Resolution** — [Open-Meteo documents](https://open-meteo.com/en/docs/air-quality-api) a global CAMS grid of approximately 45 km with three-hour source intervals. Hourly output is not an independent hourly station measurement. Small differences may be model noise. The app cannot resolve a road, a household or actual inhaled dose. Validate against nearby Indian monitoring stations before making local accuracy claims.
- **Safety** — A relative improvement may still fall inside a warning. The comparison does not account for heat, fog, exertion, individual medical risk or route traffic. It does not replace official alerts. No clinical benefit has been demonstrated.
- **Operations** — Authentication, persistent profiles and alert delivery remain demo features. A production pilot needs consent and retention controls, a Hindi language review and accessibility testing with older adults. No willingness-to-pay or acquisition cost data is available.

## Proposed validation

Recruit 12 walker–relative pairs in Patna for two weeks with consent. Compare the current forecast display against the time comparison on identical scenarios. Record task completion, time to agree, misunderstandings of missing data, and whether anyone mistakes a lower value for clearance. Include a warmer but more polluted hour and a no-match case. Require at least 10 pairs to complete the task unaided and investigate every safety misunderstanding before broadening the pilot. These are proposed criteria, not study results.
