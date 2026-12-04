# Token efficiency

Objective: minimum unnecessary tokens, maximum engineering quality. Never trade away a security or correctness review.

- Classify first (tiers.md). Do not run all 15 roles for small work.
- One shared document per proposal; pass paths, not contents. Reference earlier reports by path.
- Each agent gets only the context its role needs. Never forward the conversation.
- Fan out independent agents in a single message so they run in parallel. Do not start dependent work before its prerequisites exist.
- Agents answer in the five-field contract and reply with at most six lines; full detail lives in their file.
- Revision rounds send only unresolved objections and changed sections.
- Do not re-invoke an agent whose analysis is still valid. Re-run only agents affected by a material change; never reuse an approval a change invalidated.
- Developers get one task each with explicit file ownership; no duplicated implementation.
- Batch validation; do not rerun expensive tests without a reason.
- Summarize completed stages in `history.md` before moving on; do not carry raw agent output in the main context.
- Track invocation count per stage in the stage report (token counts are not reliably exposed; report invocations and approximate file sizes instead, and say so).
