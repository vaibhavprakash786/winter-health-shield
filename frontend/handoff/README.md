# Winter Heart Shield | Release readiness

- [Member 1 UI tasks](member-1.pdf) · [Editable copy](member-1.md)
- [Member 3 final AWS deployment](member-3.md) · [Earlier PDF snapshot](member-3.pdf)

The Member 3 guide above supersedes earlier infrastructure plans. Use the current SAM template and backend/DEPLOY.md. The notes below document the original integration baseline.

## Member 2 verification

The integrated intelligence directory includes [the intelligence branch at b318c88](https://github.com/vaibhavprakash786/winter-health-shield/commit/b318c88745a2d6dabca8b56afbb14993a3367e1d) and subsequent daylight and weather changes. Production sign-off remains open.

| Guide stage | Finding |
| --- | --- |
| I0 Contract | [Canonical schema](../../intelligence/docs/API_CONTRACT.md) and frontend adapter exist. No evidence of all three owners approving a versioned sample. Review the enriched response in [serve.py](../serve.py) together. |
| I1 Providers | Live Patna lookup and mocked HTTP failures passed. Open-Meteo returns US AQI. Regional estimates do not establish street conditions. |
| I2 Rules | [Versioned rules](../../intelligence/docs/RULES.md) explain thresholds, sources and prototype assumptions. Profile context changes reminders. No clinical score or generative AI. Review thresholds before release. |
| I3 Forecast windows | Tests cover advance notice, missing slots, stale inputs and multiple windows. Verify edge cases for time preferences crossing midnight. The current helper treats every cross-midnight window as overlapping every activity band. |
| I4 Package | 41 tests passed with 93% coverage, Ruff passed, mypy checked 42 files. Isolated build produced wheel and source archive. Repeat in Lambda's target Linux runtime before release. |

## Integration risks to close together

1. The base frontend adapter defaults absent humidity and wind to zero and missing apparent temperature to air temperature. The integrated local server restores nullable fields. Move that correction into the reviewed production mapping, alongside rule metadata, reminder, secondary warnings and hourly PM2.5. Never infer missing readings from defaults.
2. Freeze a fixture with a recent response, one partial response and one expired window. Assert the exact JSON consumed by React. Test city ambiguity, absent provider issue times, partial AQI coverage and zero readings. Keep public and private responses separate.
3. Local login and SQLite persistence work on one computer. Health fields are not encrypted at rest. Family sharing opens an email draft. No deployed AWS service, model invocation or automatic delivery was verified. Use synthetic accounts until the team completes privacy and security review.

## Reproduce

From intelligence with its development dependencies installed, run `python -m pytest --cov`, `ruff check .`, `python -m mypy` and `python -m build`. The live test uses the network. Follow the [frontend verification steps](../README.md) for account and browser tests.
