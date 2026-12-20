# Winter Heart Shield

For the managed API, Cognito, alerts and hosting see [AWS deployment](../backend/DEPLOY.md).

[India research, competitor comparison and pilot plan](INDIA-FEASIBILITY.md)

## Run the integrated app on Windows

Use Node 24, npm and Python 3.12 or 3.13. From the repository root in PowerShell, run the following commands.

```powershell
python -m venv intelligence/.venv
$env:Path = (Resolve-Path intelligence/.venv/Scripts).Path + ";" + $env:Path
python -m pip install -e "./intelligence[dev]"
python -m pip install -r backend/requirements.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
python serve.py
```

Open [the local app](http://127.0.0.1:4174). Enter an Indian city on the home page for a public outlook or register a local account. Save your city and preferences to generate personal advisories. Forecast and advisories compares two starts for a 30-minute walk. The search finds a warmer start with lower forecast PM2.5 and no additional advisory minutes. A comparison cannot establish medical safety.

The loopback server uses SQLite in %LOCALAPPDATA%/WinterHeartShield on Windows. Passwords are salted and hashed with scrypt. Profile fields are stored without database encryption. Use only on a trusted computer. Sessions expire after 12 hours. Email is an account identifier and is not verified. Family sharing opens a draft in your mail client. Sending requires your action.

Weather and air quality come from Open-Meteo. The app uses the US AQI scale and regional CAMS estimates. Your city and its coordinates are used for provider queries. The engine caches provider results for up to five minutes by default. Open advisory panels refresh every 15 minutes. There are no scheduled background messages. Unavailable readings never trigger a switch to sample data.

Use the integrated Python server for all account and forecast features. Static hosting alone does not provide the API.

## Verify

In the same environment, the browser tests use port 4186 and an isolated database. The browser suite starts its own server and requires installed Google Chrome and internet access for Patna.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
python -m pytest test_accounts.py
npm.cmd run e2e
Set-Location ../intelligence
python -m pytest --cov
python -m mypy
ruff check .
```

For offline Python tests use `python -m pytest -m "not live"`. Browser screenshots are written under the ignored `frontend/test-results` directory.

## Stage 6A integration handoff

The built client and API share the loopback origin. Vite alone cannot run the account or environmental flows. For a frontend-only environment, substitute `frontend/.venv` for `intelligence/.venv` in both Python setup lines above. Keep test accounts fictional.

| Boundary | Local behavior | Work to agree with Member 3 |
| --- | --- | --- |
| src/api/account.ts and AccountProvider.tsx | Same-origin JSON POST to /api/session, /api/register, /api/login, /api/logout and /api/profile. The server owns cookies and SQLite. Profile saves include accountEmail. | Replace local sign-in and session recovery with Cognito. Map verified identity to the protected profile service, enforce ownership server-side, handle expiry and sign-out, and remove reliance on client-supplied email for identity. |
| src/api/engine.ts and serve.py | /api/outlook accepts a public city. /api/advisories takes an empty object and uses the signed-in profile. Both use POST. Python invokes the intelligence handler and enriches its dashboard response. | Agree public and authenticated access, origins, authorization, timeout and error handling. Preserve nullable readings, US AQI scale, provider times, freshness, rule metadata, secondary windows and hourly PM2.5. Verify recent, partial and expired fixtures together before changing transport. |
| src/api/dashboard.ts, conditions.ts and walk.ts | Dashboard types and display helpers coexist with test fixtures. The development conditions preview uses a static mock. Walk comparison uses the returned hourly series and union of warning windows. | Keep live failures separate from fixtures. Retain window boundaries and units. Confirm cross-midnight activity handling with Member 2. |
| src/api/notifications.ts and family components | History is an in-memory preview list. A mail link opens a draft. A copied note gives no delivery evidence. | Agree recipient verification, consent withdrawal, persistent history and actual provider delivery states before enabling dispatch. |

Window labels use the response clock. Refresh retrieves a new snapshot. Secondary periods currently lack separate rule versions, issue times and precautions. Only show information supplied for each window. Keep emergency assistance independent of environmental responses.
