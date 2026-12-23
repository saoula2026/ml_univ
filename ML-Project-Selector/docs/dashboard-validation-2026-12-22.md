# Dashboard scientific and workflow validation

## Decision: PASS WITH WARNINGS — bounded dashboard gate closed

The fresh worktree passed backend, dashboard, build, isolated-browser, final-source
live API, arithmetic, and English/Arabic visual checks. Focused regressions cover
the nine confirmed findings. This is a bounded **PASS WITH WARNINGS**, not a
claim of general model performance, complete accessibility, or coverage of the
unavailable original crash file. Recovery checkpoint `9368415` now preserves
the remediation state; presentation work remains blocked until explicit
approval.

This report began from the unmodified application at `dce1825` on branch
`feat/premium-dashboard-redesign`. The post-remediation evidence below applies
to the current uncommitted worktree. The approved dashboard layout remains
unchanged; no presentation expansion is claimed here.

Status meanings:

- **PASS:** the stated, bounded check succeeded.
- **WARNING:** a limitation or caveat remains; this is not a correctness pass.
- **FAIL:** an observed result contradicts the required behavior.
- **NOT VERIFIED:** insufficient evidence; do not infer a pass.

## Environment and baseline

Baseline checks began on 2026-12-22; final post-remediation checks ran on
2026-12-23 in the `premium-dashboard-redesign` worktree. Final live evidence
uses the API started from this worktree at `127.0.0.1:8003`, not the older 8002
process.

| Check | Status | Evidence |
| --- | --- | --- |
| Recovery checkpoint | PASS | `9368415` (`Validate dashboard remediation`) preserves the verified remediation and report; no presentation changes are included |
| Matching API and dashboard proxy | PASS | Fresh API from this worktree on `127.0.0.1:8003`; browser origin `127.0.0.1:5189`; health reports `meta-selector-1.0.0`, 72 training datasets |
| Python suite | PASS | Fresh full suite: 61 passed, 51 warnings in 134.80 seconds after final changes |
| Dashboard unit tests | PASS | Fresh `npm test -- --run`: 43 passed across 9 files, including translation/protocol/no-reanalysis tests |
| Dashboard production build | PASS | Fresh TypeScript + Vite build (see final gate below) |
| Existing browser suite | PASS | 3 Playwright tests passed on strict dedicated port 5188; its analysis endpoint is mocked by the smoke fixture |
| Browser-suite isolation | PASS | `strictPort`, `reuseExistingServer: false`; final live API browser review used port 5189 and API 8003 |
| Separate presentation build | PASS | TypeScript + Vite; main JavaScript 77.51 KB gzip |

Python warnings include dependency deprecations, empty meta-feature imputation,
MLP convergence warnings, and predicted classes absent from a validation fold.
Passing tests do not establish that these warnings are harmless in every case.

## Real API workflow matrix

Every row below completed **preview → recommend → EDA → validate → analyze**
against the matching live API, with HTTP 200 at all five endpoints. An HTTP 200
means the request completed; it does not negate the scientific caveats below.

| Demo CSV | Task / target | Winner | Measured result | Status |
| --- | --- | --- | --- | --- |
| `clean_numeric_classification.csv` | Classification / `label` | Logistic regression | Accuracy 0.964286; macro-F1 0.964240; 28 evaluated rows | PASS |
| `regression.csv` | Regression / `target` | Polynomial ridge | RMSE 0.455502; MAE 0.382469; R² 0.974851; 28 evaluated rows | PASS |
| `mixed_categorical_classification.csv` | Classification / `churn` | Logistic regression | Accuracy 0.966667; macro-F1 0.966330; 30 evaluated rows | PASS |
| `missing_values_regression.csv` | Regression / `price` | Polynomial OLS | RMSE 2.054997; MAE 1.791480; R² 0.913826; 32 evaluated rows | PASS |
| `arabic_columns_classification.csv` | Classification / `النتيجة` | MLP | Accuracy 0.961538; macro-F1 0.961481; 26 evaluated rows | PASS |
| `id_columns_classification.csv` | Classification / `diagnosis` | Logistic regression | Accuracy 1.0; 24 evaluated rows; two identifier-like columns dropped | PASS |
| `duplicate_records.csv` | Classification / `outcome` | MLP | Accuracy 1.0; 22 evaluated rows; 14 duplicate rows flagged, not removed | WARNING |
| `binary_target_regression.csv` | Regression / `outcome` | Ridge | RMSE 0.310688; R² 0.611193; binary-target warning returned | PASS |
| `unlabeled_clustering.csv` | Unsupervised / no target | K-means, 3 clusters | Silhouette 0.559898; sizes 59/60/61; same-data-selection warning returned | PASS |

These are bundled demonstration fixtures, not independent evidence of general
performance. Exact duplicate records retained across random splits can undermine
independence; the duplicate fixture's perfect score is not a generalization claim.

## Independent numerical and browser checks

| Check | Status | Scope / observation |
| --- | --- | --- |
| Classification arithmetic | PASS | Fresh `/tmp/opencode/dashboard-live-final.json`: `[[14,0],[1,13]]` gives accuracy/balanced accuracy 27/28=0.9642857 and macro-F1 0.9642401; total=28=`n_evaluated` |
| ROC arithmetic | PASS | Trapezoidal AUC recomputed from fresh returned ROC coordinates matches AUC=1.0 within 1e-12 |
| Regression arithmetic | PASS | Recomputed RMSE 0.4555019368, MAE 0.3824689932, R² 0.9748513957 from all 28 returned points; residuals equal actual−predicted |
| Candidate optimum | PASS | Fresh winner maximizes classification F1-macro, minimizes regression RMSE and maximizes clustering silhouette in the returned rankings |
| Plot applicability | PASS | Representative regression/clustering responses omit ROC; classification omits regression residuals; clustering has no target |
| Clustering payload consistency | PASS | Cluster sizes sum to rows used; silhouette is in [-1, 1]; two-component explained-variance sum is within [0, 1] on the demo |
| Interval shape | PASS | Returned interval bounds are finite and ordered on the three representative responses; coverage/calibration was not established |
| Live browser upload-to-results | PASS | Fresh source/API upload → advisory acceptance → explicit run for `clean_numeric_classification.csv`; all five endpoints 200, zero browser/console errors |
| English/Arabic desktop/mobile | PASS (bounded) | Full-page captures at 1440×1000 and 390×844 plus native-scale result/metrics crops. Cards, RTL, metrics, tables and plots inspected; 390px document/body widths, no overflow |
| Language switch after completed result | PASS | English→Arabic→English result change with exactly one `/api/analyze/supervised` request |
| Full bilingual behavior | PASS (bounded) | Known backend codes/reasons, operations, protocol, CI methods, status, narrative, rationale and chart labels translated; unknown messages fall back verbatim. Identifiers remain verbatim |

Final captures are in `/tmp/opencode/dashboard-final-{en,ar}-{desktop,mobile}.png`
and focused result/metric crops nearby. The browser-tool-managed executable was
unavailable; the final-source browser pass used the repository Playwright
package with installed Chromium 1260. The regular repo E2E suite passed on its
configured runner separately.

## Confirmed failures and remediation design

### F1 — Late analysis can be attached to a different configuration

**Status: FIXED.** Browser interception delayed an unsupervised response. While
analysis was running, accepting the classification advisory changed the controls
to supervised with target `label`. Releasing the response displayed the old
clustering result next to those supervised controls.

`dashboard/src/App.tsx` checks only `fileToken` for analysis responses; advisory
acceptance is outside the disabled configuration fieldset. Its unconditional
analysis `finally` can also clear loading state without a request-identity check.

**Fix/evidence:** file/configuration/run identities now invalidate stale responses and cleanup; configuration controls and recommendation actions are disabled during analysis; the file-replacement regression passes.

**Original proposed fix:** bind each analysis to a file/configuration request identity,
ignore superseded completion and cleanup, and prevent advisory mutation while
running. Add delayed-response regressions, including new-file replacement.

### F2 — Failed auxiliary services are silently hidden

**Status: FIXED.** Forced recommendation, EDA and validation HTTP 503 responses
produced no alert. After validation failed, the Run button became enabled.
Server-side analysis validation still exists; this is not a demonstrated server
validation bypass, but the UI falsely treats unavailable validation as usable.

**Fix/evidence:** explicit localized loading/error states and retry actions are rendered; failed/current validation cannot enable Run; focused service-failure tests pass.

**Original proposed fix:** explicit localized loading/success/error states and retry
actions. Require a successful current-configuration validation before enabling
Run. Keep EDA/recommendation failures non-blocking where scientifically safe,
but visible; do not silently substitute an empty state for a service error.

### F3 — Column-profile missing percentages use the wrong scale

**Status: FIXED.** Eight missing `x2` values out of 160 displayed as **0.1%**;
the actual rate is **5.0%**. One missing `price` value displayed as 0.0%.
`UploadPanel.tsx` formats the fractional `missing_rate` without multiplying by
100. The EDA missingness display is correct.

**Fix/evidence:** presentation multiplies fractional rates exactly once; the 0, 0.05, and 1 regression cases render 0.0%, 5.0%, and 100.0%.

**Original proposed fix:** use the fraction-to-percent conversion consistently and test
zero, fractional and complete missingness; preserve the underlying values.

### F4 — Duplicate-column detection produces false positives

**Status: FIXED.** A 400-row pair differed at one row outside the 200-row probe.
`compute_eda` reported the columns as duplicates although they were unequal.
`src/mlselector/eda.py` uses stringified sampled values as definitive equality.

**Fix/evidence:** bounded probes identify candidates and full-column `Series.equals()` verifies exact equality; null/string collision and outside-probe regressions pass.

**Original proposed fix:** use the bounded probe only to find candidates, then verify
equality against the full ingested columns before reporting duplicates. Test
differences outside the probe and missing/string-value distinctions.

### F5 — Missingness is included as a categorical NMI category without disclosure

**Status: FIXED.** Columns with ten shared missing rows and ten repeated observed
values (`x` in one column, `y` in the other) returned pairwise NMI 1.0. Categorical
factorization assigns missing values finite code -1; the later finite mask keeps
them, unlike numeric missing values. The observed values alone have no variation.

**Fix/evidence:** pairwise MI uses jointly observed rows only, requires ten observations and variation on both sides, and returns null for unavailable cells; constant, insufficient, shared-missing, and regular association regressions pass.

**Original proposed fix:** exclude pairwise missing values consistently and report
undefined/constant-variable associations as unavailable rather than strong
evidence. Document the normalized, discretized MI convention; test constants,
shared missingness and insufficient pairs.

### F6 — One-feature clustering is rejected by visualization, not clustering

**Status: FIXED.** Forty finite normal observations in one feature passed
validation but analysis returned HTTP 400: `n_components=2 ... min(...)=1`.
The unconditional two-component PCA in `quick_evaluate.py` caused the failure.

**Fix/evidence:** PCA uses `min(2, n_samples, n_features)`, returns `n_components`, omits a fabricated y/second explained-variance component, and the one-feature clustering regression passes.

**Original proposed fix:** support a one-dimensional projection with honest dimensional
metadata and a neutral second display coordinate, or an explicit plot fallback.
A valid clustering result must not fail merely because a two-axis plot is
unavailable. Never invent explained variance for a nonexistent component.

### F7 — Preflight and analysis disagree on tiny regression datasets

**Status: FIXED.** Four numeric target values passed `/api/validate` (`ok: true`)
but `/api/analyze` returned HTTP 400, `Not enough numeric target values for
regression`. The evaluator also requires at least two viable CV folds.

**Fix/evidence:** `supervised_partition()` is shared by preflight and execution; usable rows, class counts, holdout viability, and CV fold feasibility now agree. The tiny regression and rare-class regressions pass.

**Original proposed fix:** share feasibility rules between validation and execution,
checking usable rows and per-class counts after relevant filtering. Derive fold
counts from the actual training portion, not the pre-holdout population.

### F8 — The declared locked holdout is not isolated from learned shortlisting

**Status: FIXED.** A probe replacing `_recommend_for_supervised` recorded all
120 rows and target values being supplied to shortlisting; the eventual response
declared `locked_holdout` with 24 evaluation rows. The real selector computes
target-dependent meta-features and landmarkers before `quick_supervised` splits.
Candidate fitting is split-isolated, but candidate shortlisting is not.

**Fix/evidence:** the fixed usable partition is created before `recommendation_factory(training)` and feature preparation; protocol fields state `training_only` selection scope for locked holdouts. OOF probability handling and honest stability metadata are covered by focused regressions.

**Original proposed fix:** establish the training/evaluation partition before any
target-dependent shortlisting and selection; use only the training partition for
those choices. Preserve held-out evaluation exactly once. Audit preparation and
data-dependent feature selection at the same boundary. Update protocol/README
claims and rerun result evidence; existing numerical results may change.

### F9 — Dynamic text and chart localization are incomplete

**Status: FIXED (bounded).** Real Arabic screenshots show English advisory reasons; switching
an existing English result into Arabic does not translate its explanation.
Source inspection also found raw parser/validation/EDA/result messages, candidate
task/reason strings, operation reasons, protocol values, rationale text, and
hardcoded chart labels. `AppErrorBoundary.tsx` is English-only.

**Fix/evidence:** stable backend issue codes map to typed bilingual labels; column names/model identifiers/numerical axes remain verbatim; result narratives and selection rationale include both languages; chart labels and recovery states are translated. Unknown messages retain safe fallback text.

**Original proposed fix:** preserve scientific values and column names, but expose stable
message codes with structured parameters and localized rendering for supported
messages. Supply result narratives in both languages (or regenerate narrative
without re-running analysis) so language changes do not retrain models. Translate
chart labels and recovery/error states. Retain safe fallback handling for unknown
server messages rather than fabricating a translation or hiding diagnostics.

## Warnings and outstanding verification

| Area | Status | Finding / required follow-up |
| --- | --- | --- |
| Advisory evidence | WARNING | Reasons come from profile/name/position/association heuristics. Confidence is an uncalibrated task-confidence heuristic; `target_confidence` is separate target suitability. Neither is a calibrated correctness probability |
| Small-data probability/importance | WARNING | OOF probabilities now produce ROC/AUC for supported CV-only models when aligned; permutation importance remains unavailable without a separate evaluation set and is disclosed as such |
| Clustering stability | WARNING | K-means reports repeated-seed same-data ARI with method/run count. This is reproducibility under seeds, not resampling or perturbation robustness |
| CV-only discretization | PASS (bounded) | Fold-local binner transforms generate both held-out predictions and truth labels; aggregate CV metrics are marked selection-biased |
| Rare classes after holdout | PASS (bounded) | Shared partitioning enforces usable class counts and fold feasibility; broader distributional robustness remains unverified |
| Original reported crashing CSV | NOT VERIFIED | Exact file and console trace were not supplied; no claim that its specific crash is fixed |
| Accessibility | NOT VERIFIED | RTL/overflow, keyboard navigation smoke checks, and basic recovery controls were exercised; no complete screen-reader, focus-order, contrast, or assistive-technology audit was run |
| Maximum-size model runs | NOT VERIFIED | Upload boundaries tested; full model-analysis latency/memory at all supported maximum dimensions was not measured |

## Invalid and bounded inputs

**PASS:** empty, header-only, binary-content and malformed-quote CSV uploads
returned actionable HTTP 400 responses. Inputs above 15 MB, 50,000 rows or 250
columns returned HTTP 413. Text targets requested for regression were blocked by
validation and analysis. A 2,100 × 26 EDA input returned explicit row-sampling and
column-cap warning codes. A four-row binary classification case completed as
exploratory CV-only analysis; this is not evidence of reliable tiny-sample scores.

## Separate presentation: baseline and expansion gate

The presentation remains a separate app on `127.0.0.1:5186`. Baseline browser
checks passed for keyboard slide advance, Arabic RTL switching and absence of
page errors. Reduced-motion mode reduced the inspected transition duration to
`1e-06s`. No canvas was present in that baseline; an interactive 3D research
workflow has **not** been implemented or verified in this audit.

Stored model metadata supports the following **artifact-reported**, not newly
retrained, figures: 72 datasets (50 classification, 22 regression), task detection
accuracy 1.0; classification learned top-1 0.300, top-3 0.720 and normalized regret
0.056250 versus global-best regret 0.030969 (baseline selected); regression learned
top-1 0.227273, top-3 0.772727 and regret 0.260406 versus global-best regret
4.792967 (learned selected). `selection.json` lists 35 exclusions and zero
collection failures. These are provenance checks, not independent replication.

After remediation and gate rerun, the recommended presentation direction is a
keyboard-accessible spatial workflow with selectable stages and evidence panels,
paired with an equivalent 2D view. Arabic/English, reduced motion and non-WebGL
fallbacks must expose the same narrative. Every result must identify its source,
evaluation protocol and caveats. Archived course-study, meta-evaluation and live
upload results must remain distinct. Do not imply learned selection beats all
baselines or that the current upload holdout is fully selection-isolated.

## Exit criteria

1. **Complete:** add regression tests for F1–F9 and implement focused fixes
   without redesigning the approved dashboard.
2. **Complete with warnings retained:** disclose small-data, advisory and
   clustering stability limits; CV-only and rare-class behavior now has bounded
   regressions and truthful protocol metadata.
3. **Complete:** rerun full backend/frontend/build/E2E, all nine final-source live
   workflows, representative arithmetic, and bilingual desktop/mobile browser review.
4. **Complete:** update the PASS/WARNING/NOT VERIFIED evidence above. **Remaining
   before presentation:** create a recovery checkpoint for this remediation.
5. **Not started by scope:** obtain approval for the separate presentation design,
   then implement and verify its interactions and fallbacks against the corrected
   research narrative.

### Evidence locations

The report above preserves the key observations and values. Additional local
session artifacts, **not portable repository dependencies**, are in
`/tmp/opencode/`: `dashboard-audit-evidence.json`, `dashboard-live-fixtures.json`,
`dashboard-math-audit.json`, `dashboard-browser-audit.json`,
`dashboard-async-audit.json`, `dashboard-service-errors-audit.json`,
`presentation-baseline-audit.json`, and the corresponding Arabic screenshots.
These temporary artifacts may not survive environment cleanup.
