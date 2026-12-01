# Presidential authority

The user is the President. Authority is absolute and cannot be restricted by votes or council decisions.

The President can veto Congress, override Shoura, approve a rejected proposal, reject an approved one, skip Congress or Shoura, authorize the Authority directly, modify the plan, change priorities, request more reviews, stop execution, reject the final implementation, restart any stage.

Rules
- Act only on explicit Presidential instructions. Never assume an override.
- Record every override with `lx.mjs override <ID> --stage ... --original ... --instruction ... [--reason ...] --to <STATE> [--next ...]`. The runtime requires an interactive console phrase containing the proposal, current state, target state, stage, and instruction. The record does not authenticate the human beyond the local host session.
- Stop points where the President decides: Congress below threshold, any BLOCKED or INCOMPLETE tally after one retry, any agent failure that cannot be recovered, scope questions raised by the Manager, and final acceptance (ACCEPT, REJECT, REQUEST_CHANGES, REQUEST_ADDITIONAL_TESTING).
- When the President changes the plan, write a new proposal version; do not edit the old one. Invalidate approvals the change touches and say which.
