# Private staging checklist

Use a clean, reviewed integration/release checkout. Record the SHA, operator, approval, budget, region, service owners and teardown date. Only the local steps below were tested in Stage 7B.1.

## Local preparation

Run from the root in PowerShell with Python 3.13 and Node 24. Use the root setup in README.md for application dependencies. The SAM tool environment has separate dependency versions. Calling AWS CLI via its Python interpreter avoids Windows file association issues.

```powershell
python -m venv .sam-tools
.sam-tools/Scripts/python.exe -m pip install -r scripts/sam-windows-py313.txt
.sam-tools/Scripts/python.exe -m pip check
.sam-tools/Scripts/python.exe -m awscli --version
$env:SAM_CLI_TELEMETRY = '0'
$env:AWS_EC2_METADATA_DISABLED = 'true'
.venv/Scripts/python.exe backend/stage.py
.sam-tools/Scripts/sam.exe validate --lint --region ap-south-1
```

Use a fresh checkout for staging. The staging script removes old Python sources but may preserve stale non-Python files. Inspect .sam-src before building. Keep the delivery artifact separate from the tooling environment.

Run in Linux x86-64 or Ubuntu WSL from the same repository root. Use an isolated CPython 3.13 with venv and pip. The tested Linux interpreter was 3.13.18. The lock files pin package versions, without hashes. The Linux artifact is the preferred deployment candidate.

```bash
set -e
export SAM_CLI_TELEMETRY=0 AWS_EC2_METADATA_DISABLED=true
tools=$(mktemp -d "$HOME/whs-tools.XXXXXX")
python3.13 -m venv "$tools/venv"
source "$tools/venv/bin/activate"
python -m pip install -r scripts/sam-linux-py313.txt
python -m pip check
python backend/stage.py
sam validate --region ap-south-1
sam validate --lint --region ap-south-1
PIP_CONSTRAINT="$PWD/scripts/constraints.txt" sam build --region ap-south-1 --build-dir "$tools/build"
sam validate --lint --region ap-south-1 --template-file "$tools/build/template.yaml"
python -I -S -B scripts/check_lambda.py "$tools/build/Shield"
```

The check compares packaged modules and rules with source, checks native ELF architecture and glibc symbols, loads rules, and exercises health and missing identity with mocked DynamoDB. Review the full package for unrelated files. Verify again in an approved Lambda-compatible runtime before promotion.

## Stop before cloud activity

- [ ] Confirm dedicated staging account ID, approved region (example ap-south-1), short-lived role, artifact bucket, encryption, lifecycle, spending ceiling, actual and forecast budget alerts, recipients and escalation. Do not store credentials in the checkout.
- [ ] Agree on what private means. Blank WebOrigin creates an internet-facing Amplify production branch inside staging. The template has no viewer restriction. Require approved access controls before publication. An existing restricted host needs an exact HTTPS WebOrigin, its own SPA fallback and a separate hosting process.
- [ ] Address public GET /api/health and POST /api/outlook and Cognito self-registration separately. CORS and a private web host do not restrict direct API clients. Stop if network-private endpoints or invite-only signup are mandatory and unimplemented.
- [ ] Review generated roles before execution. SNS actions and the Bedrock statement remain present with features off. Propose conditional grants, including safe removal of existing SNS topics. Review the empty model ARN, topic prefix, queue send/consume permissions, table scan access and pool-scoped AdminDeleteUser. No permission change is authorized here.
- [ ] Keep EnableAlerts=false, EnableScans=false and BedrockModel empty. The schedule defaults off but queues and the worker mapping still exist. Require separate approval and privacy, region and cost review for each feature.
- [ ] Assign alarm responders and an approved notification path. Lambda Errors and visible DLQ messages each trigger at one in five minutes. Neither alarm has actions. Add coverage for handled 5xx, throttles, latency, queue age and provider failures before relying on automated monitoring. Check logs for personal fields and confirm 14-day retention.
- [ ] Decide retention for profiles, manual planner backups and restored data. DynamoDB has encryption, point-in-time recovery and TTL. History uses 90 days, dispatch reservations 30 days, deletion markers one hour. Profiles and backups lack automatic expiry. Review backup erasure obligations and confirm both SQS queues use encryption.

## Proposed commands after separate authorization only

Use the same Linux shell and the approved staging profile with temporary credentials. Supply the reviewed account ID and an existing private regional artifact bucket. These commands assume a new stack, approved default hosting with access restrictions arranged, and an approved plan for public endpoints. Do not reuse this command on an existing stack without reviewing prior parameters. Leave the model empty.

```bash
export AWS_PROFILE=whs-staging AWS_DEFAULT_REGION=ap-south-1
stack=winter-heart-shield-staging
: "${EXPECTED_ACCOUNT_ID:?approved account required}" "${ARTIFACT_BUCKET:?approved bucket required}"
test "$(aws sts get-caller-identity --query Account --output text)" = "$EXPECTED_ACCOUNT_ID" || exit 1
aws sts get-caller-identity --query Arn --output text
sam deploy --template-file "$tools/build/template.yaml" --stack-name "$stack" \
  --region "$AWS_DEFAULT_REGION" --s3-bucket "$ARTIFACT_BUCKET" --s3-prefix "$stack" \
  --capabilities CAPABILITY_IAM --confirm-changeset \
  --parameter-overrides EnableAlerts=false EnableScans=false
```

Review the change set and IAM diff before confirmation. Reject unexpected replacements, public access or permissions. Verify stack outputs, actual feature parameters, hosting controls and the account again before publishing. Even the build-only publisher reads CloudFormation. In Windows PowerShell use the corresponding approved short-lived session and Node 24.

```powershell
$env:AWS_PROFILE = 'whs-staging'
$stack = 'winter-heart-shield-staging'
$region = 'ap-south-1'
$account = .sam-tools/Scripts/python.exe -m awscli sts get-caller-identity --query Account --output text
if ($LASTEXITCODE -ne 0 -or !$env:EXPECTED_ACCOUNT_ID -or $account -ne $env:EXPECTED_ACCOUNT_ID) { throw 'Wrong account' }
.venv/Scripts/python.exe backend/publish_web.py $stack --region $region
```

Inspect dist-cloud and review the VITE settings. The following command rebuilds and uploads to Amplify. Run it only with separate publishing approval after access checks. Skip it for custom hosting.

```powershell
.venv/Scripts/python.exe backend/publish_web.py $stack --region $region --publish
```

## Acceptance and recovery

- [ ] Use two disposable fictional users. Verify Cognito confirmation, recovery, sign-out, expiry, wrong issuer/audience rejection and verified ID tokens. Test CORS preflight for allowed and unapproved origins, all protected routes, and owner isolation for profiles, history, backups, exports and deletion.
- [ ] Verify Lambda cold start, rules, Open-Meteo timeouts and partial responses. Verify Amplify job completion, deep links, emergency access and disabled controls. Inspect sanitized logs and alarm delivery. Exercise backup conflicts and recent-login deletion.
- [ ] Preserve a matched prior web build and template with parameters. On failure restrict traffic, stop scheduled delivery, check queued messages, roll back to the approved pair and verify health. Review data compatibility before restoring backups.
- [ ] For approved teardown inventory resources first. Remove test identities, data, topics and artifacts under retention policy. Review queues, snapshots, logs and hosting. Stack deletion retains Cognito and DynamoDB. Assign explicit cleanup ownership and verify residual charges.
