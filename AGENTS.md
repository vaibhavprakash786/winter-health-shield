# Winter Heart Shield

Winter Heart Shield helps older adults and vulnerable people understand winter
cardiovascular health risks. Combine weather forecasts, air pollution data and
existing health conditions to provide personalized environmental precautions
and advance cold-spell advisories. Never claim to predict or diagnose heart attacks.

## Hackathon

- AWS × WeMakeDevs Winter Hacks 2026
- Internal submission deadline: 20 December 2026, 6 PM IST
- Prioritize a functional, reliable and visually polished MVP.

## Repository and ownership

- GitHub: https://github.com/vaibhavprakash786/winter-health-shield.git
- Local workspace: `C:\Projects\winter-heart-shield`
- Work only on `feature/frontend`.
- During frontend implementation, modify only `frontend/`. Get explicit
  authorization before editing shared files or anything outside that directory.

| Member | Directory | Responsibilities |
| --- | --- | --- |
| 1 (our role) | `frontend/` | React, UI/UX, weather and AQI visualization, health profiles, personalized advisories, forecasts, family notifications, emergency assistance UI, API integration and frontend testing |
| 2 | `intelligence/` | Python, weather and AQI APIs, environmental advisory engine, forecast analysis, cold-spell detection and personalized precautions |
| 3 | `backend/`, `infrastructure/` | AWS Lambda, DynamoDB, API Gateway, Cognito, SNS, EventBridge, Amplify, backend integration and deployment |
| Shared | `docs/` | Documentation and API contracts |

## Frontend stack

Use React, Vite, TypeScript, Tailwind CSS, React Router, Lucide React,
Recharts, the Fetch API, Vitest and React Testing Library.
Verify dependency compatibility and avoid unnecessary dependencies.

## Pages

1. Landing page
2. Login and registration
3. Health profile
4. Main dashboard
5. Forecast and advisories
6. Family care and notifications
7. Emergency assistance

## Design and accessibility

Design primarily for older adults. Prioritize accessibility and ease of use
over decorative complexity. Aim for a premium healthcare technology aesthetic.

- Use winter blues and white, soft icy blue backgrounds, deep navy text and teal accents.
- Use orange for environmental warnings and red for emergency indicators.
  Pair color with clear text or icons.
- Use clean typography, large readable fonts, consistent spacing and large controls.
- Provide accessible navigation and responsive layouts.
- Use subtle animations only when they help users.

## Development stages

Implement only the explicitly requested stage. Never advance automatically.

| Stage | Scope |
| --- | --- |
| 0 | Project foundation, routing, design system, mock data and API abstraction |
| 1 | Landing page |
| 2 | Authentication and health profile UI |
| 3 | Main dashboard |
| 4 | Forecast and advisory interface |
| 5 | Family care and emergency assistance |
| 6 | AWS backend integration |
| 7 | Testing, polishing and deployment |

## Implementation rules

- Inspect existing files before editing and preserve working functionality.
- Build reusable, modular React components with strict TypeScript typing.
- Keep data out of UI component code. Use a separate API service layer.
- Use mock API responses until endpoints are available. Clearly label simulated data.
- Implement loading, error and stale-data states.
- Never change shared API contracts unilaterally.

## Medical safety and privacy

- Never claim to predict or diagnose heart attacks or present an environmental
  advisory as proof of medical safety.
- Use fictional health profiles during development. Never commit real health information.
- Identify the correct air quality index (AQI) scale and display environmental
  data timestamps. Never interpret missing data as safe conditions.
- Obtain consent before sending family notifications.
- Provide emergency assistance information, including India's emergency number, 112.
  Never delay emergency guidance while waiting for an advisory.

## Git workflow

- Confirm the current branch is `feature/frontend` before editing.
- Never push directly to `main`, force-push or overwrite teammates' work.
- Never commit API keys, passwords, credentials or secret environment variables.
- Review Git diffs before committing. Commit and push only when instructed
  or authorized. Request approval where required.

## Workflow for each requested stage

1. Inspect the repository and relevant files.
2. Briefly explain the implementation plan.
3. Implement the requested functionality directly.
4. Install required dependencies as needed.
5. Run the build, lint checks and applicable tests after implementation.
6. Review the changes and Git diffs.
7. Report modified files.
8. Report check results, including failures, skipped checks and incomplete features.
9. Commit and push when authorized.
10. Stop before the next stage.
