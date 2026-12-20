# Member 3 | Final AWS deployment
## Release scope
Start with a private staging stack. The integration branch is feature/awsintegration. The older feature/aws-integration branch is the AWS contribution before integration. Record the exact Git SHA that you test. No cloud deployment or live delivery is implied by a successful local build.

### What is already wired
React uses Cognito and the HTTP API in cloud builds. Lambda runs the Python advisory engine against Open-Meteo. DynamoDB stores account profiles, history, optional planner backups and dispatch reservations. Local accounts and SQLite files stay on the developer machine.

The SAM template includes manual Amplify hosting, a 30-minute EventBridge schedule, SQS jobs and a dead-letter queue, SNS email, and two CloudWatch alarms. Scheduled email, Rekognition and Bedrock are optional. Start with all three disabled.

### What you own before the first deployment
1. Choose an approved account and region. The examples use ap-south-1. Confirm service availability, approved data processing locations, provider terms and spending limits. Use separate staging and production identities and stacks.

2. Use a short-lived AWS session. Verify the account and role before every deployment. Arrange permissions for CloudFormation, artifact storage, IAM role creation and passing, the template resources and Amplify publishing. Review any proposed IAM changes with the account owner.

3. Set a budget notification and an operator contact. Arrange two disposable test accounts and a consenting test inbox. Do not use real patient information or send alerts to an unverified contact.

### Release gate
Stop if ownership, spending, provider licensing or privacy decisions are unresolved. Keep emergency guidance and manual outfit selection usable even when optional services are unavailable.

## Build from a clean checkout
Use Windows PowerShell in the repository root with Git, Python 3.13, Node 24, npm, AWS CLI and Chrome. Start with a clean clone. Check the branch and account before running commands. Replace the profile name with your reviewed staging profile.

```powershell
git switch feature/awsintegration
git pull --ff-only origin feature/awsintegration
git rev-parse HEAD
$env:AWS_PROFILE = "whs-staging"
$region = "ap-south-1"
$stack = "winter-heart-shield-staging"
aws sts get-caller-identity
```

### Install the project and build the Lambda bundle

```powershell
python -m venv .sam-tools
.sam-tools/Scripts/python.exe -m pip install aws-sam-cli cfn-lint
python -m venv intelligence/.venv
$env:Path = (Resolve-Path intelligence/.venv/Scripts).Path + ";" + $env:Path
python -m pip install -e "./intelligence[dev]" -r backend/requirements.txt
python -m pip install "moto[dynamodb,sns]"
npm.cmd --prefix frontend ci
python backend/stage.py
$sam = ".sam-tools/Scripts/sam.exe"
& $sam validate --lint --region $region
& $sam build
```

### Verify before uploading
Repeat staging after every Python change. Inspect .aws-sam/build/Shield for backend/cloud.py, backend/personal.py and winter_heart_shield/data/rules.json. Check that native dependencies target Linux x86_64. Keep secrets, local databases, logs and virtual environments out of artifacts.

Run the verification block in backend/DEPLOY.md. Require passing backend, intelligence, frontend, lint, production build and browser checks. Record the SHA, Python and Node versions, SAM version and test results. Stop on any failed command.

## Deploy and publish staging
Use the same PowerShell session. Deploying creates billable resources. Review every proposed replacement or deletion, especially Cognito and DynamoDB. Do not commit generated configuration or signed upload URLs.

```powershell
& $sam deploy --guided --stack-name $stack --region $region --capabilities CAPABILITY_IAM --confirm-changeset
aws cloudformation describe-stacks --stack-name $stack --region $region --query "Stacks[0].Outputs"
python backend/publish_web.py $stack --region $region
python backend/publish_web.py $stack --region $region --publish
```

### Choose the parameters
WebOrigin blank creates an Amplify app with branch production, even for the isolated staging stack. With an existing site, set its exact HTTPS origin without a trailing slash. Omit --publish, host frontend/dist-cloud there and configure SPA fallback to index.html.

Leave EnableAlerts and EnableScans false and BedrockModel empty for the first pass. Save separate deployment configuration per environment. Rebuild the browser application from the correct stack after changing any feature flags, identity settings or origin.

### Verify the release
The first publish command only builds. The second starts an Amplify job. Check its final status and inspect WebsiteUrl. Confirm ApiUrl, UserPoolId, UserPoolClientId, AutomaticAlerts and OutfitScans match this environment. Never mix staging and production outputs.

```powershell
$outputs = aws cloudformation describe-stacks --stack-name $stack --region $region --query "Stacks[0].Outputs" | ConvertFrom-Json
$api = ($outputs | Where-Object OutputKey -eq "ApiUrl").OutputValue
Invoke-RestMethod "$api/api/health"
Invoke-RestMethod "$api/api/outlook" -Method Post -ContentType "application/json" -Body '{"city":"Patna"}'
```

Expect health status ok and a live city response with timestamps. Verify a tokenless POST to /api/profile fails. Test CORS from the exact approved origin and refresh /dashboard and /emergency directly.

## Prove the account and forecast flows
Use separate browser profiles for two test users. Document the outcome of each check with the release SHA and redacted evidence. Local mocks do not verify cloud roles, delivery or user-pool configuration.

### Identity and isolation
1. Register, confirm email, sign in, reload and reset the password. Test an incorrect code, expired token and sign-out. Confirm the Cognito sender, email limits and recovery process before inviting users.

2. Save different cities for users A and B. Check /api/session, /api/profile, /api/advisories and /api/history from each session. The other account's records must never appear. Verify an unverified or expired identity cannot read private data.

3. Add fictional readings and medication entries. Choose Save account backup, restore on another browser and verify stale updates are rejected. Check that daily progress and medication checkmarks reset at midnight IST. Delete the backup and verify it is absent. Journals require an explicit save before leaving the page.

### Data lifecycle
From Profile, open Account and privacy. Download the JSON export and verify its contents. Use only a disposable user for deletion. Reauthenticate within five minutes, type the account email and confirm. Check Cognito, DynamoDB and any SNS topic. Verify the old token is rejected and the second account is unaffected.

Account removal spans services. Inspect partial failures and in-flight writes. A short-lived closure marker blocks token reuse. Confirm backup expiry, log retention, requests for erasure and cleanup of browser-local data with the privacy owner.

### Environmental checks
Test a public lookup, missing city, provider outage, stale readings and a forecast with no suitable daylight interval. Confirm IST times, US AQI, PM2.5, source and freshness. Check walk comparison, wardrobe, history and family drafts. Verify that emergency navigation still works during API failures.

## Enable optional features separately
Change one stack parameter at a time, confirm the change set and rebuild the website. Keep each feature off until the following checks pass. Track actual usage and cost during the pilot.

### Family email | EnableAlerts
Use only a consenting test inbox. Save a contact, authorize scheduled emails and check recipient status before and after the SNS confirmation link. Confirm opt-out and changing the address both stop dispatch to the former recipient.

Trace the 30-minute schedule through Jobs, the Lambda worker, DynamoDB reservation and SNS. Test a qualifying fresh warning in isolated staging, then repeat it. Expect one accepted publish. Routine, stale, incomplete, simulated or expired advisories must be suppressed.

Compare dispatch history to the test inbox. SNS acceptance does not prove delivery. Check failed jobs after three receives. Investigate pending reservations before replaying a message. Disable the schedule and review queued work if duplicate or unauthorized alerts appear.

### Clothing recognition | EnableScans
Review image processing, consent and service charges. Use a clothing-only image. The preview must stay local until the explicit send action. Verify /api/outfit needs login and consent. Check suggested garments manually, exercise failure and confirm manual choices still work. Do not log image bodies.

### Environmental highlights | BedrockModel
Choose a regional foundation model ID with approved Converse access and matching invoke permissions. Test a recent advisory with multiple factors. A valid response may highlight one existing factor. Check invalid output, model denial and timeout. Preserve original severity, timing and message.

The model does not create warnings or decide dispatch. Full bilingual generation and clinical advice are outside this integration. Have a fluent reviewer verify any localized copy before release.

## Operate, promote and roll back
### Monitoring and load
Connect FunctionErrors and FailedJobsAlarm to an operator and test notification delivery. Monitor API 4xx and 5xx responses, latency, Lambda duration and throttles, provider failures, data age, queue age, dead letters and spend. Lambda errors alone miss handled API failures.

Exercise load against staging. The 28-second Lambda timeout, per-user forecast calls and full table scan for scheduled recipients limit pilot size. Before scaling, measure scan duration, partition recurring work, add per-user abuse limits for paid endpoints and verify email and API quotas.

### Recovery drills
Restore DynamoDB point-in-time recovery into an isolated table and verify ownership and history before switching traffic. History expires after 90 days and dispatch reservations after 30 days. Logs retain 14 days. Verify actual retention and any longer-lived backup copies.

If release checks fail, stop promotion. Disable optional features, review in-flight jobs, restore the last known good stack from its SHA and republish its matching frontend. Recheck login, data isolation, health and emergency access. Avoid destructive schema rollback.

### Production sign-off
Deploy the approved SHA to a separate production stack. Repeat the build with production outputs. Verify HTTPS, DNS, SPA routing, allowed origin, email sender and recovery. Repeat smoke tests with dedicated test users. Get team approval of warning language, privacy, accessibility and operating costs before public launch.

### Return to the team
Provide the commit SHA, stack name, region, WebsiteUrl, ApiUrl, Amplify job result, enabled features, redacted test evidence, alarm owner, cost estimate, rollback SHA and open issues. Never include tokens, medical details or signed URLs.

After a pilot, disable schedules first. Review topics, queues, retained Cognito and DynamoDB resources, logs and artifact buckets. Stack deletion can leave chargeable resources. Obtain authorization before removing retained data.
