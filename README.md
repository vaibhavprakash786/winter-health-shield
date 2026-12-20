# Winter Heart Shield

Winter Heart Shield combines weather, US AQI and a personal profile to suggest environmental precautions. It cannot predict or diagnose heart attacks or establish medical safety. For emergencies in India, call **112**.

## Local setup

Use Python 3.13, Node 24 with npm and Google Chrome. Run from the repository root on `integration/release`. The local branch may track a teammate's AWS branch. Check `git status -sb` before any publishing.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
.\.venv\Scripts\Activate.ps1
Set-Location frontend
npm.cmd run build
python serve.py
```

Open http://127.0.0.1:4174/ and use fictional data. The Python server serves the production build and local API together. Rebuild after frontend edits. Accounts use local SQLite. Use a clean shell without VITE_API_URL or cloud environment files for local builds. Live city searches and forecasts require internet access to Open-Meteo.

Setup creates or reuses the root virtual environment, installs backend dependencies, editable intelligence and Moto under the tested Python constraints, checks imports and runs npm ci from the frontend lockfile. It replaces node_modules. Stop frontend tools before rerunning setup.

On macOS or Linux use the following from the repository root.

```bash
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -c scripts/constraints.txt -r backend/requirements.txt -e './intelligence[dev]' 'moto[dynamodb,sns]'
python -m pip check
cd frontend && npm ci && npm run build && python serve.py
```

## Verification

In a second PowerShell window from the root run the following commands.

```powershell
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH = "$PWD;$PWD/intelligence;$PWD/frontend"
python -m pytest -q backend frontend/test_accounts.py
python -m pytest intelligence/tests -m "not live"
python -m pytest intelligence/tests/contract
python -m pytest intelligence/tests -m live
Set-Location frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run e2e
```

The build checks TypeScript. Contract tests are included in the offline suite. Playwright uses Chrome and starts its own server on port 4186 with temporary accounts. It prefers the root virtual environment, then frontend/.venv, then Python on PATH. Keep port 4186 free. Provider failures can affect live and browser tests.

AWS tests use mocks. Local setup does not provision cloud resources. See [deployment notes](backend/DEPLOY.md) and the [release checklist](frontend/handoff/member-3.md) for the separate AWS workflow.

## Stage 7B.3 deployment status

On 20 December 2026, the [staging entry](https://byojdk3yue.execute-api.ap-south-1.amazonaws.com/welcome)
served a sign-in link. The root and emergency page redirected to Cognito. There is no verified public release URL yet.
See [live observations and release gates](backend/DEPLOY.md#public-release-review) before deploying.
The release branch is feature/public-deployment. Keep the AWS environment separate from the local SQLite preview.

| Cloud access | Location |
| --- | --- |
| Public | / and /welcome for the project overview, city search and general outlook, /#features and /#how-it-works |
| Public | /register for email confirmation, /login for login and password recovery, /privacy for limitations and privacy, /education, /emergency |
| Signed in | /profile for profile, account settings, export and deletion, /dashboard for personalized readings and history, /family for contacts |
| Signed in | /heart-health for planner, records and backups, /forecast, /sunlight, /wardrobe |
| Public API in SAM | GET /api/health and POST /api/outlook |
| Protected API in SAM | Other POST /api/{action} requests require a Cognito ID token |

Local development retains fictional previews. Never publish the local server as the cloud application.
