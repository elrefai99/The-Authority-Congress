# Constitutional governance traceability

| Requirement | Runtime implementation | Verification | Status |
|---|---|---|---|
| Fixed full councils across tiers | `core/governance.json`; runtime roster validation | `test/smoke.mjs`; governance startup checks | Implemented |
| Three distinct questions and recorded Presidential answers per Congress member | `questions` command; `CONGRESS_VOTE` compliance gate | Runtime question validation and command tests | Implemented; host identity is not authenticated |
| Independent member analysis per Congress round | `analysis` command; `CONGRESS_VOTE` compliance gate | Round-scoped analysis command test | Implemented; authorship depends on local records |
| Explicit votes, evidence classification, fixed thresholds, immutable reports | `tally`; `writeVoteReports`; governance configuration | Runtime tally and evidence tests | Implemented |
| Current-version Shoura plan and unanimous four-member approval | `report --kind plan`; version-bound plan record; `SHOURA_VOTE` gate | Runtime plan invalidation and workflow tests | Implemented |
| Security postponement, reassessment round, independent closure | `objection`; `POSTPONED_SECURITY`; resolve verification | Security objection runtime tests | Implemented; host identity is not authenticated |
| Presidential overrides with audit record and outstanding Council obligation | `override`; `obligation`; interactive console phrases | Runtime override tests | Implemented; OS user is the trust boundary |
| Execution only after current proposal, plan, approvals, and obligations | `EXECUTION` compliance gate; `run` | Runtime execution tests | Implemented |
| Independent final Shoura review for every acceptance criterion | `review`; `IMPLEMENTATION_REVIEW`; `FINAL_CLOSURE` gate | Runtime final-review workflow test | Implemented |
| Immutable transition records, decision history, serialized state writes | `writeStateRecord`; append-only artifacts; lock and revision check | Runtime workflow and migration tests | Implemented; direct filesystem access can alter local records |
| Third-party consultation without voting rights | `consultation` command | Advisory consultation runtime test | Implemented |
| Platform distribution | Build adapters package shared runtime and governance files | `npm run build`; `npm test` | Implemented and verified |

## Host limits

The runtime validates local artifacts and workflow transitions. It cannot authenticate which model or agent authored a file. The interactive Presidential confirmation identifies the local console user only. A user with direct filesystem or process access can modify local state and evidence. Host-level isolation, agent identity, and semantic correctness require support from the target platform.
