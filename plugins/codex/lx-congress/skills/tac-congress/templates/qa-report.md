# QA Report: validation {{N}}

Plan: {{PLAN_PATH}} (version {{VERSION}}). Developer reports: {{DEV_REPORTS}}.

## Acceptance criteria results
| Criterion | Result (PASS / FAIL / NOT RUN) | Evidence (CMD/LOG reference) |
|---|---|---|

## Commands executed
Record each command as `CMD: <program and arguments> | EXECUTION: <runtime execution ID> | LOG: <execution record path>`. Run it through `lx.mjs run <ID> --command <program> --args <JSON-array>`. Never type an exit code. The runtime verifies captured output, exit code, proposal version, and record digest. Every acceptance criterion must cite its `EXECUTION:<ID>`.

## Defects
| ID | Severity | Description | Reproduction | Assigned to |
|---|---|---|---|---|

## Regressions and integration checks

## Not verified
Anything that could not be run, and why.

## Evidence check (from `lx.mjs check --qa`)
Result: {{RESULT}}. `PASS` is valid only when every mandatory check passes and has evidence.
