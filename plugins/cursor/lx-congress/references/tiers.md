# Complexity tiers (token efficiency, first-class)

Classify before invoking any agent, show the classification and the panel to the President, and proceed once confirmed. The President may demand the full workflow regardless of complexity.

| Tier | Typical work | Congress | Shoura | Authority |
|---|---|---|---|---|
| simple | typo, isolated bug fix, small config change | none | none | 1 developer, QA check (Manager only if more than one file) |
| medium | API endpoint, small feature, change inside an existing module | software-architect, senior-engineer, devils-advocate (add security-reliability if auth, data or external input is touched); majority of the panel | architecture-reviewer, code-quality-reviewer (add security-reviewer if security-relevant); all must approve for a 2-panel, majority otherwise | manager, 2 developers, QA |
| complex (full) | architecture change, major feature, database migration, security-sensitive work, cross-module change, major performance work | all 5; 3 of 5 | all 4; 3 of 4 | 1 manager, exactly 4 developers, 1 QA (6 total) |

Rules:
- In a complex (full) workflow, never silently skip a mandatory stage.
- When in doubt between two tiers, choose the higher one for anything touching auth, payments, data migration or deletion.
- Create the proposal with the chosen panels: `lx.mjs new "<title>" --tier <tier> [--congress ...] [--shoura ...] [--developers N]`.
- Security and correctness reviews are never dropped solely to save tokens.


For the exact full-workflow roster and instance counts, see `core/shared/agent-roster.md`.
