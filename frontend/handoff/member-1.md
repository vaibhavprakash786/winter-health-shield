# Member 1 | Product and UI
Build the final experience around one question. Can I move my walk within the time I have, and what changes if I do?

## 01 | Connect the existing pages
- Keep the React routes for home, registration, login, profile, dashboard, forecast, family and emergency. Add account settings and a persistent advisory history with links to individual windows. Support refresh, Back and deep links on every route.
- Let visitors check an Indian city without signing in. Show the resolved district and state before saving an ambiguous place. For returning users, open the saved dashboard and preserve preferences across devices through the production API.
- Replace local account calls with Member 3's Cognito flow. Include email confirmation, password recovery, expired sessions, sign-out, export and deletion. Keep emergency guidance and the 112 link usable during outages.

## 02 | Make the forecast actionable
- Lead the dashboard with what changed, why, when it starts and ends in IST, and the next action. Separate current and upcoming periods. Show provider, observation time, forecast issue time when supplied, freshness and rule version. Label US AQI explicitly.
- Keep the walk comparison. Show the usual time against the earliest warmer start with lower PM2.5 and no additional warning minutes inside the chosen delay. Explain conflicts, missing hours and no match. Never imply medical clearance or street-level precision.
- Show the user's optional reminder privately. Keep it out of family messages. Build a recipient verification flow with pending, confirmed and revoked states. Show actual dispatch status and retry history. An opened mail draft is not a sent notification.

## 03 | Finish design, language and AI
- Use the current winter landscape, navy text and teal controls. Reserve orange for warnings and red for emergencies. Pair colour with labels. Use readable type, large controls, visible focus and a single clear next action on small screens.
- Extend Hindi and English beyond family notes. Have a fluent reviewer check dates, units and warning language. Offer a short AI explanation only after Member 3 validates it. Keep the original reason and timestamps visible when AI is slow or unavailable.

## 04 | Evidence for release
- Agree on the API fixture with Members 2 and 3. Start with src/api/account.ts, engine.ts and dashboard.ts under frontend. Replace the local transport without rebuilding the advisory rules in React.
- Test 320 px through desktop, keyboard, screen reader, 200% zoom and slow connections. Cover wrong passwords, revoked consent, stale data, incomplete forecasts and provider outages. Record one signed-out lookup and one authenticated journey against staging.
- Deliver a reviewed UI pull request, screenshots, accessibility findings and passing build, lint, Vitest and browser checks. Identify any unimplemented action before public release.
