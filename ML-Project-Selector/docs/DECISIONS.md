# Implementation decisions

## D001 — User execution override

Phase 0 is approved. Phases 1–6 need no intermediate approval. Retain feature-per-phase branches and tested no-fast-forward integration into develop. Main integration still requires explicit approval. The later user override supersedes the older approval gates in PLAN.md.

## D002 — Preserve prompt provenance

The private brief is present, but the original master prompt is not available verbatim in the current conversation checkpoint or on disk at the searched project locations. Do not label reconstructed requirements as the original master prompt. Obtain the original text to satisfy the requested archival and per-phase rereading requirement.

## D003 — Strengthen holdout test before implementation

The first governance test invokes independent per-model runners and expects them to coordinate a winner. That is not a suitable interface contract: independent calls cannot know the candidate set. Replace this with a batch-orchestrator test, instrument holdout prediction/evaluation calls, and assert exactly one candidate is evaluated, rather than only testing whether metrics were hidden. OLS pedagogical baselines need justified fixed configurations, not meaningless tuning grids.

## D004 — CSV inference is advisory and conservative

CSV task/target inference uses column names, cardinality and uniqueness heuristics only. It is not a trained selector, and it must expose reasons, confidence and a clarification when no target candidate is strong enough. A high-cardinality numeric target can still be misclassified; users can edit inferred task/target before running. Unique fields are suggested as exclusions rather than claimed to be leakage. The current API/UI does not establish robust semantic target identification.

## D005 — Evidence limits presentation scope

The Arabic presentation prioritizes the verified upload → profile → rules shortlist → training CV → winner-only holdout workflow. Where measured and provenance-linked artifacts are not available, visuals are labelled as protocol illustrations and no performance values are invented. This does not satisfy the broader requested algorithm-illustration and experiment-plot deliverables; record them as remaining work instead of filling the page with unsupported visuals.

## D006 — Deployment boundary for independent frontends

The deck remains a static offline React/Vite application with no API URL. The dashboard compiles `VITE_API_URL` into its production build and uses the Vite proxy only for local development. Both deployments use their own directory as the Vercel root; production API availability is not claimed until a live API is configured and exercised. Preserve the local `reference/bolt-slides` checkout, but exclude it from source control.
