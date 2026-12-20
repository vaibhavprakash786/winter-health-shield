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

## Public release review

Fresh signed-out Chrome observations on 20 December 2026 for
https://byojdk3yue.execute-api.ap-south-1.amazonaws.com in ap-south-1

- GET /welcome returned a single sign-in link to /. The root, /dashboard and /emergency led to Cognito hosted login with callback /callback and client 3ntjfa22s6jrg2u3hnqmqp8lk4. No registration link was visible. Verify the pool setting and browser client separately.
- GET /api/health and POST requests to /api/outlook, /api/session, /api/history, /api/planner and /api/export returned 401.
- The merged source at 74aef8ff343673f9c5831aa4ec975420f725c91a has no such hosted login gateway or callback. The API hostname establishes API Gateway as the entry point only. The upstream host, stack, pool, integration code and deployed revision remain unknown. Do not deploy the default template over this environment.

### Reconcile before requesting execution approval

1. With an approved read-only role, map API byojdk3yue to its CloudFormation resources. Inspect routes, integrations, authorizers, stages and custom HTML handling. Compare the running template, parameters, Lambda versions and static artifact provenance to Git. Check Amplify and CloudFront ownership. Preserve private staging and a matched rollback build.
2. Review the pool, clients, email delivery limits, signup protections, MFA, IAM policies and access to logs. The proposed template explicitly permits signup and verified email recovery. Do not change an invite-only staging pool without owner approval. Check signup, resend and reset throttling independently of API throttling. A generic registration response cannot hide Cognito responses from direct callers.
3. On the approved public host serve static assets and SPA deep links without an authentication redirect. Exclude API and callback paths from HTML fallback. Keep the JWT authorizer and exact CORS origin. Confirm the non-secret browser client and API output before building. If separate hosting is required, price it and obtain approval first.
4. Review billing alerts, actual and forecast spend and expected traffic. At 1,000 city searches per day plan for about 30,000 monthly API requests and Lambda invocations before retries, sessions and private activity. Include hosting transfer, log ingestion, active users, email, storage and recovery costs. SAM sets 10 requests per second with burst 20. Verify actual limits. Leave optional integrations off.
5. Require separate approval for the reviewed production change set. Run the acceptance checks in STAGING.md and repeat on mobile and desktop in fresh sessions. Confirm emergency access during API failure, email delivery, refresh, expiry, isolation and deletion with two disposable inboxes. Remove test identities and associated data.
6. Verify alarm delivery, 14-day log retention, API 5xx and throttles, Lambda errors, provider failures and dead letters. If private data is exposed, restrict access immediately. Restore the previous routing, template parameters and matching assets, then retest signed-out API denial and account isolation. Preserve retained tables and pools.
