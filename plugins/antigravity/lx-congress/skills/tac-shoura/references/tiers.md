# Complexity tiers (token efficiency, first-class)

Classify before invoking any agent, show the classification and the panel to the President, and proceed once confirmed. The President may demand the full workflow regardless of complexity.

| Tier | Typical work | Congress | Shoura | Authority |
|---|---|---|---|---|
| simple | typo, isolated bug fix, small config change | 3; 2 of 3 | 2; unanimous 2 of 2 | 1 manager, 1 developer, 1 QA |
| medium | API endpoint, small feature, change inside an existing module | 4; 3 of 4 | 3; unanimous 3 of 3 | 1 manager, 2 developers, 1 QA |
| full | architecture change, major feature, database migration, security-sensitive work, cross-module change, major performance work | 5; 3 of 5 | 4; unanimous 4 of 4 | 1 manager, 4 developers, 1 QA |

Simple requires acceptance and regression validation. Medium adds integration validation. Full also requires security validation. Each validation type needs a separate successful runtime execution linked from the QA report. Cross-platform guarantees are checked by the repository's CI matrix because one local runtime cannot prove behavior on other operating systems.

Rules:
- In a full workflow, never silently skip a mandatory stage.
- When in doubt between two tiers, choose the higher one for anything touching auth, payments, data migration or deletion.
- Create the proposal with the trusted tier: `lx.mjs new "<title>" --tier <tier>`.
- Council membership and thresholds come from bundled trusted configuration. `--congress`, `--shoura`, and `--developers` are rejected.
- Security and correctness reviews are never dropped solely to save tokens.


For the exact full-workflow roster and instance counts, see `core/shared/agent-roster.md`.
