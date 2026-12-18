# Winter Heart Shield

[India research, competitor comparison and pilot plan](INDIA-FEASIBILITY.md)

## Run the integrated app on Windows

Use Node 24, npm and Python 3.12 or 3.13. From the repository root in PowerShell, run the following commands.

```powershell
python -m venv intelligence/.venv
$env:Path = (Resolve-Path intelligence/.venv/Scripts).Path + ";" + $env:Path
python -m pip install -e "./intelligence[dev]"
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
