> Historical design notes. See [the deployment handout](member-3.md) for the current cloud features and checks.

# Personalized Daily Heart Health Planner · Member 2 & Member 3 Handoff

This document defines the frontend architecture and future backend/intelligence contract for `/heart-health` (`STAGE 6F`). No shared API contracts were modified, and no backend endpoints or AWS resources were provisioned.

## Current Frontend Implementation

- Route: `/heart-health` (navigation label: `Daily Heart Health`, icon: `HeartPulse`).
- Storage abstraction: `HealthPlannerStorageProvider` in `src/planner/storage.ts`.
  - Currently persists **only non-sensitive** generic checklist preferences (`disabledIds`, `timeOverrides`, `customActivities`) and daily IST completion timestamps keyed by a hashed account identifier (`acct-<hash>` or `guest`).
  - Daily rollover is enforced via `istDateKey` (`Asia/Kolkata`, `YYYY-MM-DD`).
  - **Sensitive health data** (blood pressure readings, medication routines, smoking cessation goals) is kept strictly **session-only in React state** and cleared on sign-out or account switch. It is never written to `localStorage`.

## Future Backend Contract (Member 3 · AWS)

Replace `defaultPlannerStorage` with an authenticated API adapter implementing `HealthPlannerStorageProvider` (plus async persistence for sensitive records) once Cognito and DynamoDB endpoints are available:

1. **Daily Plan Preferences**
   - `GET /api/planner/preferences` / `PUT /api/planner/preferences`
   - Payload: `HealthPlannerPreferences` (`disabledIds`, `timeOverrides`, `customActivities`).
   - Auth: Cognito JWT; derive user ID server-side from verified token claims (never trust client-supplied email).

2. **Activity Completion History**
   - `GET /api/planner/completions?date=YYYY-MM-DD` (IST) / `PUT /api/planner/completions/{date}`
   - Payload: `Record<string, DailyActivityCompletion>`.
   - Enforce per-user partition key in DynamoDB and IST date key validation.

3. **Secure Blood Pressure Records** (currently session-only demo preview)
   - `GET /api/planner/bp-readings`, `POST /api/planner/bp-readings`, `PUT /api/planner/bp-readings/{id}`, `DELETE /api/planner/bp-readings/{id}`
   - Payload: `BloodPressureReading` (`systolic`, `diastolic`, optional `pulse`, `date`, `time`, optional `notes`).
   - Requirements: Encrypt at rest (KMS), strict per-user IAM/owner check, no sensitive values in CloudWatch logs, no automated clinical classification.

4. **Medication Schedules & Reminder Scheduling** (currently session-only demo preview)
   - `GET /api/planner/medications`, `POST /api/planner/medications`, `PUT /api/planner/medications/{id}`, `DELETE /api/planner/medications/{id}`
   - Payload: `MedicationRoutine` (`name`, `schedule`, `reminderTime`, `takenToday`, optional `notes`).
   - **Notification Status & Cross-Device Synchronization**:
     - Explicit user consent required before enabling push/SMS/email reminders via SNS/EventBridge.
     - Return `notificationStatus` (`pending` | `scheduled` | `delivered` | `failed` | `disabled`) so the UI never claims a notification was sent unless confirmed by the backend.

5. **SPA Routing Fallback**
   - Ensure Amplify / CloudFront / S3 serves `index.html` for `/heart-health` on direct navigation and browser refresh.

## Intelligence Requirements (Member 2 · Python)

- **Smart Sunlight Planner**: Supply hourly `sunshine_duration`, `uv_index`, `cloud_cover`, `precipitation_probability`, `wind_speed_10m`, `pm2_5`, `us_aqi`, `sunrise`, `sunset`, and `suggestedAt`/`reason` in `POST /api/advisories` (see `frontend/handoff/sunlight.md`).
- **Profile Personalization**: If future profile versions add optional `cholesterol` or `smokingStatus` fields, coordinate schema updates in `src/api/profile.ts` and `src/planner/education.ts`.
