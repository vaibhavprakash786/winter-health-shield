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

Open [the local app](http://127.0.0.1:4174). Use **Log in → Use demo account** and enter fictional details with an Indian city such as Patna. Choose **Forecast and advisories**, select a date and compare two starts for a 30-minute walk. Set the maximum delay to find the first warmer start with lower forecast PM2.5 and no additional advisory minutes. Open Family note to copy the comparison in Hindi or English. The comparison uses start-time forecasts and the union of advisory windows. It cannot establish medical safety.

The default example uses simulated Patna observations processed by the Python engine. Select **Live weather and air** for an on-demand Open-Meteo lookup. The engine receives the city, age, conditions and activity preference. Only the city and location coordinates are needed for external environmental queries. Readings from Open-Meteo use [US AQI](https://www.airnow.gov/aqi/aqi-basics/). Missing, stale and failure scenarios are local fixtures.

The server wraps the existing Lambda handler on loopback for development. Rebuild after editing. Running `npm run dev` or hosting the static build alone uses isolated sample fixtures with India National AQI. Accounts, profiles and family alert history last only for the current page session. Email delivery and identity verification are simulated. No AWS resources are provisioned.

## Verify

In the same environment, stop the server before running browser tests. The browser suite starts its own server and requires installed Google Chrome and internet access for Patna.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run e2e
Set-Location ../intelligence
python -m pytest --cov
python -m mypy
ruff check .
```

For offline Python tests use `python -m pytest -m "not live"`. Browser screenshots are written under the ignored `frontend/test-results` directory.
