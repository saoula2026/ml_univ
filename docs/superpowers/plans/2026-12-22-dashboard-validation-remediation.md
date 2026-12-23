# Dashboard Validation Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct the nine reproduced dashboard/API validation failures while preserving the approved dashboard design, then rerun and update the scientific validation gate.

**Architecture:** Keep the existing React/Vite dashboard and FastAPI/scikit-learn API contracts wherever possible. Make request/configuration identity explicit in the UI; make EDA and preflight outputs scientifically consistent; partition supervised data before any target-dependent selector computation; and render all user-facing dynamic text through typed, bilingual mappings. Add one focused regression test for each reported failure before implementation, then verify component boundaries and the live workflows.

**Tech Stack:** React 19, TypeScript, Vitest, Testing Library, Playwright, FastAPI, pandas, NumPy, scikit-learn, pytest.

## Global Constraints

- Preserve the approved dashboard visual design; change only usability, consistency, accessibility, or reliability needed for the reproduced findings.
- Recommendation stays advisory; users explicitly choose task/mode/target; upload never runs analysis.
- Keep endpoint names and JSON meanings stable unless a change is necessary and tested; prefer additive typed message codes/fields.
- Never expose target-dependent held-out information to target-dependent selector, candidate, preprocessing, or hyperparameter choices.
- Keep plots descriptive and task-appropriate; do not fabricate values, probabilities, translations, intervals, or robustness claims.
- Preserve English/Arabic RTL, scientific axis direction, keyboard operation, reduced-motion behavior, and 2D chart accessibility.
- No presentation implementation until the corrected dashboard validation report is updated and a Git checkpoint is created.

---

## File Structure

- Modify `ML-Project-Selector/dashboard/src/App.tsx`: request identity, validation state, action gating, and safe recommendation/analysis transitions.
- Modify `ML-Project-Selector/dashboard/src/api.ts`: structured API error representation and optional abort signals without changing successful payload meanings.
- Modify `ML-Project-Selector/dashboard/src/components/UploadPanel.tsx`: percentage rendering and parse-message localization.
- Modify `ML-Project-Selector/dashboard/src/components/RecommendationPanel.tsx`, `ValidationPanel.tsx`, `EdaView.tsx`, `ResultView.tsx`, and `Charts.tsx`: render localized dynamic messages and translated chart labels.
- Modify `ML-Project-Selector/dashboard/src/i18n.ts`: English/Arabic keys for message codes, states, recommendation reasons, operation/protocol descriptions, and error recovery.
- Add or extend focused dashboard component/API tests in `App.test.tsx`, `WorkflowPanels.test.tsx`, and `Charts.test.tsx` (create `Charts.test.tsx` if absent), plus `dashboard/e2e/dashboard.spec.ts` for delayed and failed requests.
- Modify `ML-Project-Selector/src/mlselector/eda.py`: candidate-then-exact duplicate detection and consistent missing-pair/degenerate-pair handling for MI.
- Modify `ML-Project-Selector/src/mlselector/validation.py`: evaluator-aligned minimum usable-row and fold feasibility checks.
- Modify `ML-Project-Selector/src/mlselector/quick_evaluate.py`: split/evaluation orchestration, training-only selector construction, fold-local discretized metrics, one-feature clustering visualization, probability/importance handling, and honest stability reporting.
- Modify `ML-Project-Selector/tests/test_scientific_flow.py`, `test_upload_analysis.py`, and `test_target_inference.py` (or add a focused evaluator test file) with deterministic reproductions.
- Update `ML-Project-Selector/README.md` where locked-holdout claims, selector scope, or limitation descriptions need correction.
- Update `ML-Project-Selector/docs/dashboard-validation-2026-12-22.md` only after the corresponding fresh checks run.

## Task 1: Guard dashboard state and surface auxiliary-service failures

**Files:** `dashboard/src/App.tsx`, `dashboard/src/api.ts`, `dashboard/src/i18n.ts`, `dashboard/src/components/ValidationPanel.tsx`, `dashboard/src/App.test.tsx`, `dashboard/e2e/dashboard.spec.ts`.

- [x] Add and run delayed-analysis/file-replacement and recommendation/EDA/validation-failure regressions; stale results are ignored and current failed validation cannot enable Run.
- [ ] Explicit pre-implementation failing-test run was not captured; red phase remains NOT VERIFIED.
- [x] Add monotonically increasing run/configuration identities and stale-response guards for configuration, file, analysis and cleanup.
- [x] Disable recommendation/configuration mutation during active analysis; selecting a new file invalidates pending result state.
- [x] Require successful current-configuration validation before Run; preserve API validation.
- [x] Surface independent EDA/recommendation errors with retry; do not substitute empty success for failures.
- [x] Use localized service errors and retain raw technical detail out of routine auxiliary-service UI; unknown message fallbacks remain visible.
- [x] Run frontend unit and Playwright suites on strict origin 5188, with the API target explicitly set; separately rerun final-source live UI against 8003/5189.

## Task 2: Correct EDA duplicate and mutual-information evidence

**Files:** `src/mlselector/eda.py`, `tests/test_scientific_flow.py`.

- [x] Add a 400-row duplicate-column regression where one value differs outside the deterministic 200-row probe; assert the columns are not reported duplicate.
- [x] Add equal/unequal duplicate edge cases with nulls, sentinel-like strings and out-of-probe differences; assert full-column equality verification.
- [x] Add shared-missingness, constant, fewer-than-ten, and regular pairwise NMI regressions; unavailable cells are null.
- [ ] Explicit pre-implementation failing-test run was not captured; red phase remains NOT VERIFIED.
- [x] Verify duplicate candidates against full ingested columns after bounded discovery.
- [x] Compute pairwise MI only on pair-observed rows with variation and sufficient observations; preserve null unavailable cells.
- [x] Document the missing/constant convention in the localized EDA note without changing matrix shape.
- [x] Run focused EDA, upload and full backend suites.

## Task 3: Align preflight validation and clustering visualization with feasibility

**Files:** `src/mlselector/validation.py`, `src/mlselector/quick_evaluate.py`, `tests/test_upload_analysis.py`, `tests/test_scientific_flow.py`.

- [x] Add tiny-regression, rare-class, and one-feature clustering regressions; validation/execution now share feasibility rules.
- [x] Assert no second explained-variance component is fabricated and that projection dimensionality is explicit.
- [ ] Explicit red-phase run before the implementation was not captured; red phase remains NOT VERIFIED.
- [x] Share feasibility logic across preflight and execution for usable rows, class counts and fold viability.
- [x] Use PCA dimensions `min(2, n_samples, n_features)`; 1D payload omits synthetic y/variance and frontend renders a single axis.
- [x] Keep validation/actionable errors aligned without changing user-selected task/target.
- [x] Run focused regressions and full backend suite.

## Task 4: Isolate supervised shortlist selection and make evaluation claims truthful

**Files:** `src/mlselector/quick_evaluate.py`, evaluator tests, `README.md`.

- [x] Add shortlist isolation, training-row, OOF probability, fold-local discretization, rare-class, and clustering stability regressions.
- [ ] Add a discretized CV-only test with quantile-boundary values that verifies each reported truth label is produced by the same fold-local bin edges as the held-out predictions for that fold.
- [ ] Add rare-class/holdout tests and a clustering-stability test distinguishing repeated-seed ARI from the current one-run deterministic sentinel.
- [ ] Explicit red-phase execution was not captured for each lead; red phase remains NOT VERIFIED.
- [x] Split before shortlist construction; supervised target-dependent shortlist and feature preparation use training rows, with a single declared holdout.
- [x] Generate aligned OOF probabilities where supported; mark genuine unavailable probability/importance paths.
- [x] Use fold-local discretization truth and aligned held-out bins in CV-only evaluation.
- [x] Report clustering stability from repeated-seed same-data ARI, clearly distinguishing it from robustness.
- [x] Update README protocol statements to the implemented boundary and limitations.
- [x] Run focused evaluator and full backend tests; inspect live protocol fields, metrics and task-specific plots.

## Task 5: Localize dynamic text and repair displayed percentages

**Files:** `dashboard/src/api.ts`, `dashboard/src/i18n.ts`, `UploadPanel.tsx`, `RecommendationPanel.tsx`, `ValidationPanel.tsx`, `EdaView.tsx`, `ResultView.tsx`, `Charts.tsx`, relevant component tests.

- [x] Add missing-rate display regression and bilingual error-boundary/recovery coverage; dynamic mappings and API-provided bilingual narratives are implemented.
- [ ] Explicit pre-implementation red-phase run was not captured; red phase remains NOT VERIFIED.
- [x] Render fractional missing rates as percentages with 0, .05 and 1 regression cases.
- [x] Map emitted issue codes/reasons/operation/protocol/status/interval-method values to typed bilingual strings with safe unknown-message fallback.
- [x] Add API bilingual narratives; switching after analysis changes displayed result without another analyze request.
- [x] Translate chart axis/legend/residual labels while keeping classes/features as data.
- [x] Localize retry, service error, validation and error-boundary states in both languages.
- [x] Run full dashboard tests and production TypeScript/Vite build.

## Task 6: Re-run the complete gate and update the report

**Files:** `ML-Project-Selector/docs/dashboard-validation-2026-12-22.md`, tests and fixtures only if verification uncovers additional reproducible issues.

- [x] Run backend full suite (61), frontend unit suite (43), production build, isolated E2E, and final-source nine-dataset live workflow matrix.
- [x] Record returned protocol, winner, metrics, warnings, operations and task-specific plots in fresh live evidence.
- [x] Re-run targeted F1–F9 regressions, small-data/OOF/discretization/rare-class/stability tests, upload/error caps and representative arithmetic checks.
- [x] Inspect fresh English/Arabic desktop/mobile full-page screenshots plus focused result/metric crops for content and readability, not only geometry.
- [x] Update PASS/WARNING/FAIL/NOT VERIFIED rows with fresh evidence; retain the original reported crash as NOT VERIFIED.
- [x] Remove generated Playwright artifacts and run the final diff/hygiene check; no presentation work has started.
- [x] Create recovery checkpoint `9368415` before any presentation work; no presentation work has started.

## Self-review

- All nine confirmed findings F1–F9 have explicit reproducing tests and owning tasks.
- Additional audit leads (small-data OOF probabilities, CV-only discretization, rare classes, and clustering stability) are included because they affect truthful evaluation claims.
- API success contracts are preserved; only additive structured error/localized narrative data is permitted without explicit test coverage.
- Full presentation implementation is intentionally out of scope; Task 6 ends at a refreshed dashboard report and recovery checkpoint.
