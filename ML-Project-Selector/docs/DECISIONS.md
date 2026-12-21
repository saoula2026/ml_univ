# Implementation decisions

## D001 — User execution override

Phase 0 is approved. Phases 1–6 need no intermediate approval. Retain feature-per-phase branches and tested no-fast-forward integration into develop. Main integration still requires explicit approval. The later user override supersedes the older approval gates in PLAN.md.

## D002 — Preserve prompt provenance

The private brief is present, but the original master prompt is not available verbatim in the current conversation checkpoint or on disk at the searched project locations. Do not label reconstructed requirements as the original master prompt. Obtain the original text to satisfy the requested archival and per-phase rereading requirement.

## D003 — Strengthen holdout test before implementation

The first governance test invokes independent per-model runners and expects them to coordinate a winner. That is not a suitable interface contract: independent calls cannot know the candidate set. Replace this with a batch-orchestrator test, instrument holdout prediction/evaluation calls, and assert exactly one candidate is evaluated, rather than only testing whether metrics were hidden. OLS pedagogical baselines need justified fixed configurations, not meaningless tuning grids.
