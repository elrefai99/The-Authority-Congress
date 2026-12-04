# Complexity tiers (token efficiency, first-class)

Classify before invoking any agent, show the classification and the panel to the President, and proceed once confirmed. The President may demand the full workflow regardless of complexity.

| Tier | Typical work | Congress | Shoura | Authority | Validation & Cross-Review |
|---|---|---|---|---|---|
| simple | typo, isolated bug fix, small config change | 3 (`product-analyst`, `senior-engineer`, `security-reliability`); 2 of 3 | 2 (`code-quality-reviewer`, `security-reviewer`); unanimous 2 of 2 | 1 manager, 1 developer (`developer-1`), 1 QA (3 total) | Independent analysis & QA without mandatory cross-review |
| medium | API endpoint, small feature, change inside an existing module | 4 (`product-analyst`, `software-architect`, `senior-engineer`, `security-reliability`); 3 of 4 | 3 (`architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`); unanimous 3 of 3 | 1 manager, 2 developers (`developer-1`..`developer-2`), 1 QA (4 total) | Cross-review required; scoped QA |
| complex (full) | architecture change, major feature, database migration, security-sensitive work, cross-module change, major performance work | all 5; 3 of 5 | all 4; unanimous 4 of 4 | 1 manager, 4 separate developers, 1 QA (6 total) | Full cross-review and full regression QA required |

Rules:
- In a complex (full) workflow, never silently skip a mandatory stage.
- When in doubt between two tiers, choose the higher one for anything touching auth, payments, data migration or deletion.
- Create the proposal with the trusted tier: `lx.mjs new "<title>" --tier <tier>`.
- Council membership and thresholds come from bundled trusted configuration. `--congress`, `--shoura`, and `--developers` are rejected.
- Security and correctness reviews are never dropped solely to save tokens.


For the exact full-workflow roster and instance counts, see `core/shared/agent-roster.md`.
