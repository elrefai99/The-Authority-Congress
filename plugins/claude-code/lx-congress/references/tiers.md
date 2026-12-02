# Complexity tiers (token efficiency, first-class)

Classify before invoking any agent, show the classification and the panel to the President, and proceed once confirmed. The President may demand the full workflow regardless of complexity.

| Tier | Typical work | Congress | Shoura | Authority |
|---|---|---|---|---|
| simple | typo, isolated bug fix, small config change | product-analyst; 1/1 | architecture-reviewer; 1/1 | Manager, 1 developer, QA |
| medium | API endpoint, small feature, change inside an existing module | software-architect, senior-engineer, security-reliability, devils-advocate; 3 of 4 | architecture-reviewer, code-quality-reviewer, security-reviewer; 2 of 3 | manager, 2 developers, QA |
| complex (full) | architecture change, major feature, database migration, security-sensitive work, cross-module change, major performance work | all 5; 3 of 5 | all 4; unanimous 4 of 4 | 1 manager, exactly 4 developers, 1 QA (6 total) |

Rules:
- In a complex (full) workflow, never silently skip a mandatory stage.
- When in doubt between two tiers, choose the higher one for anything touching auth, payments, data migration or deletion.
- Create the proposal with the trusted tier: `lx.mjs new "<title>" --tier <tier>`.
- Council membership and thresholds come from bundled trusted configuration. `--congress`, `--shoura`, and `--developers` are rejected.
- Security and correctness reviews are never dropped solely to save tokens.


For the exact full-workflow roster and instance counts, see `core/shared/agent-roster.md`.
