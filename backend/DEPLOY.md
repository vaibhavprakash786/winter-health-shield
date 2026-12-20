# Winter Heart Shield | AWS SAM

For private staging follow the [staging checklist](STAGING.md) first. The default hosting, public routes and self-registration need an access decision before deployment.

Run from the repository root with Python 3.13, Node 24 and PowerShell. Use integration/release. See [Member 3 release checklist](../frontend/handoff/member-3.md) for staging and production gates. Local accounts use SQLite. Cloud accounts use Cognito and DynamoDB. No local credentials or profiles are migrated.

## Build

```powershell
python -m venv .sam-tools
.sam-tools/Scripts/python.exe -m pip install -r scripts/sam-windows-py313.txt
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
$env:Path = (Resolve-Path .venv/Scripts).Path + ";" + $env:Path
python backend/stage.py
.sam-tools/Scripts/sam.exe validate --lint --region ap-south-1
.sam-tools/Scripts/sam.exe build
```

Repeat staging before each build. It generates the ignored .sam-src directory with Lambda code, dependencies manifest, intelligence package and rules. Never upload the whole workspace.

## Deploy with a reviewed AWS role and budget

These commands provision billable resources. Review the change set and account first.

```powershell
.sam-tools/Scripts/sam.exe deploy --guided --stack-name winter-heart-shield --region ap-south-1 --capabilities CAPABILITY_IAM --confirm-changeset
python backend/publish_web.py winter-heart-shield --region ap-south-1
python backend/publish_web.py winter-heart-shield --region ap-south-1 --publish
```

- Leave WebOrigin blank for manual Amplify Hosting with SPA routes. For an existing site supply its exact HTTPS origin without a trailing slash, omit --publish and host frontend/dist-cloud there. Configure SPA rewrites on the custom host.
- The publish script reads stack outputs and sets VITE_API_URL, VITE_USER_POOL_ID, VITE_USER_POOL_CLIENT_ID VITE_SCANS and VITE_ALERTS for the build. No secret goes into React. Verify the Amplify deployment job before sharing WebsiteUrl.
- GET /api/health and POST /api/outlook are public. Other POST requests require a verified Cognito ID token. Sign-up, confirmation, login and password recovery go directly to Cognito.
- EnableAlerts defaults to false. Enable only for a controlled pilot. Save a contact with separate automatic consent and confirm SNS in the recipient inbox. EventBridge checks every 30 minutes through SQS. Confirm one fresh warning, repeat suppression, opt-out and stale-data suppression. SNS acceptance does not prove inbox delivery.
- EnableScans defaults to false. After privacy and pricing review, enable it for optional authenticated clothing detection with Rekognition. Rebuild the web client after parameter changes.
- BedrockModel defaults to blank. A regional foundation model with Converse access may select one existing environmental factor. No free-form generated advice is displayed. The rule engine remains authoritative.

## Verify and operate

```powershell
$env:PYTHONPATH = "$PWD;$PWD/intelligence;$PWD/frontend"
python -m pytest backend frontend/test_accounts.py
python -m pytest intelligence/tests
npm.cmd --prefix frontend test -- --maxWorkers=2
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run e2e
```

Use synthetic accounts on staging. Test signed-out deep links, password recovery, two-user data isolation, history, planner rollover and provider failure. Connect CloudWatch alarms to an operator. Review dead letters and pending delivery reservations before retries. History expires after 90 days and alert reservations after 30 days. Profile scans suit small pilots. Review scaling, privacy, export and deletion, backup restore and provider licensing before public use. The checklist stays local unless the user saves an account backup. Journal entries are held in memory until explicitly backed up. Verify backup conflicts and deletion with disposable accounts.

Roll back by deploying the last tested stack and matching web build. Disable the schedule before teardown. Review stack-prefixed SNS topics for cleanup. Cognito and DynamoDB are retained when deleting the stack and may continue to incur costs.
