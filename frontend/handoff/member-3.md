# Member 3 | AWS and deployment
Deploy a managed service for the existing React app and Python engine. Keep the local SQLite server for development only.

## 01 | Provision and secure
- Use reviewed infrastructure as code for separate staging and production stacks. Select an approved region, verify model availability, enable MFA, scoped roles, budget alarms and secret storage. Give CI short-lived AWS access. Keep credentials out of frontend builds.
- Host the React build on Amplify with HTTPS and SPA deep-link rewrites. Route API calls to API Gateway HTTP API and Python Lambda. Configure allowed origins, request limits, timeouts and redacted request IDs. Keep the emergency page independent of provider calls.
- Replace local passwords with Cognito registration, email verification, recovery and JWT authorization. Derive account ownership from the verified subject. Require owner checks on every profile, history and consent operation. Do not upload local databases or password hashes.

## 02 | Store and serve real data
- Use encrypted DynamoDB tables for profiles, versioned consent, advisory history and delivery attempts. Partition by user ID. Support conditional edits, retention limits, deletion and backup restore. Keep regional weather cache separate from identity and health fields.
- Agree on a versioned contract for public health and outlook, protected profile read/write, advisories, history, consent and explanations. Map the existing POST routes in frontend/serve.py. Package intelligence with its rule data and timezone dependencies. Preserve hourly PM2.5, all windows, scale, provenance, unknowns and rule metadata.
- Run scheduled checks with EventBridge and workers. Recheck consent immediately before SNS dispatch to a confirmed recipient. Isolate recipients, redact health details and conditionally reserve a stable recipient, window and rule key. Track pending, sent and failed states, bound retries and reconcile uncertain outcomes. Send failures to a dead-letter queue.

## 03 | Add AI without changing warnings
- Call Amazon Bedrock server-side for optional plain-language English or Hindi summaries. Supply only approved environmental facts and language. Exclude identifiers and medical details. Validate output against source values and reject new times, unsupported claims or treatment advice. Always return the deterministic advisory if AI fails.
- Version prompts, cap cost and latency, and test both languages for altered units, invented warnings, outages and prompt injection. AI must never decide severity, eligibility or dispatch.

## 04 | Prove and release
- Verify two-user isolation, expired tokens, no-alert periods, duplicate schedules, consent withdrawal and one confirmed test delivery. Exercise provider failures and restore a backup. Alarm on errors, data age, failed sends, latency and spend.
- Deliver staging and production URLs, API schema, deployment commands, redacted evidence, dashboard links and a rollback and teardown runbook. Promote the tested artifact only after team review.
