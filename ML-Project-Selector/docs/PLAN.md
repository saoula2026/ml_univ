# Repair and Completion Plan

**Baseline:** preserved snapshot `31374ac` on `feature/preserve-connected-prototype`, merged to `develop`. Phase 0 is performed on `feature/phase-0-audit`. No implementation phase begins until the user approves the Phase 0 audit and plan.

## Phase order, deliverables, and gates

| Phase / branch from `develop` | Files / areas | Work | Main risks | Estimate | Exit evidence |
|---|---|---|---|---:|---|
| 0. Audit (current) `feature/phase-0-audit` | `docs/AUDIT.md`, `docs/PLAN.md`, `AGENTS.md`, `.gitignore` | Full brief/prompt traceability; runtime defect probes; course scope map; preserve status and progress | Missing/ambiguous evidence; branch governance; no code changes | 4–6 h | User explicitly approves audit/plan; all requirements map to tests; no TP file modified |
| 1. Scientific evaluation core `feature/phase-1-science` | `src/mlselector/runner.py`, `export.py`, `registry.py`, new selector/config/diagnostics modules, tests | Separate candidate CV selection from final holdout; winner-only holdout; meaningful compact tuning for all approved algorithms; simpler tie preference; polynomial expansion guard | Breaking export schema; runtime of many searches; accidentally changing course algorithm list | 2–3 days | Counter/spy tests prove only winner receives holdout; candidate rankings use CV mean; grid best-index values and fold std validated; full tests pass |
| 2. Clustering completion `feature/phase-2-clustering` | clustering modules, `runner.py`, report/plot generation, tests | TP4 diagnostics; written general selection rule and explicit disagreement; stability ARI; DBSCAN k-distance-derived eps, dimension-aware min_samples, noise exclusion, weak-result gates | No unique universal clustering truth; distance/memory costs; stability resampling design | 2–3 days | Iris demonstrates elbow/dendrogram-vs-silhouette disagreement; Wine weak boundary case is not winner; no-noise metric fixture; all required artifacts tested |
| 3. Transparent selector `feature/phase-3-selector` | one rules config file; profiling/meta-feature schema; experiment store; selector APIs and tests | Add conditions/favored algorithms/reasons; shortlist 3 then tune; full-benchmark mode and honest top-3 hit rate with dataset count; preserve dataset-level records | Small corpus may not support meaningful hit rate; risk overclaiming recommendations | 1–2 days | Deterministic transparent shortlist; denominator visible; if corpus insufficient, explicit insufficient evidence; no learned model |
| 4. Six notebooks `feature/phase-4-notebooks` | `notebooks/01_profiling_eda.ipynb` through `06_selector_end_to_end.ipynb`; package exports | Arabic explanations with English technical terms; alternate explanation/code/plot/reading; import package implementation; execute and retain outputs/plots | Notebook size and runtime; environment/version reproducibility; private dataset path dependency | 2–3 days | All six pass `jupyter nbconvert --execute`; outputs visible; kernels restart; no writes in TP folders |
| 5. CSV-only execution contract and app `feature/phase-5-app` | `data.py`, `profiling.py`, `api.py`, `jobs.py`, dashboard and tests | Delimiter/encoding/size-safe CSV inspection; auto task/target/exclusions with reasons/confidence; one clarification when ambiguous; one Run; stage progress; warnings; shared tokens | Heuristic leakage/target mistakes, high memory, ambiguous supervised vs clustering task | 3–4 days | Upload-only tests for varied CSVs and edge cases; decisions explainable/confidence-bearing; progress/results complete; visual state tests |
| 6. Presentation redesign `feature/phase-6-presentation` | `presentation/` assets/app/styles, shared design tokens, generated real experiment artifacts, docs | Present two workflow art directions for approval first; then Arabic RTL, light projector-ready static visual-first page; animation controls/reduced motion; required SVG teaching illustrations and actual result plots; no execution | Asset generation time; real evidence availability; RTL/mobile layout; browser availability | 3–5 days | User-selected direction; 1920×1080 and 390×844 screenshots per section/state; visual critique and fixes; all figures provenance-linked |
| 7. Release candidate `release/1.0.0` | all touched areas, audit/progress/docs, release scripts | Full scientific, app, notebook and presentation acceptance; dependency/secret scan; final audit row updates and evidence | Time, notebook and UI runtime environment, dataset/demo scope | 1–2 days | All commands and screenshots reported; every unfinished requirement called out; user approves release; only then merge/tag main |

## Phase 1 — testable task sequence

1. Add failing tests for CV-vs-holdout disagreement, winner-only holdout, best-index grid CV, and complete hyperparameter specs.
2. Refactor supervised execution into (a) train-only candidates that return CV/search/fold/time data and fitted training model state, and (b) one finalizer invoked only for the selected CV winner. Avoid serializing a fitted model in the public record.
3. Add compact justified grids for each meaningful supervised hyperparameter. Use split-aware `n_neighbors` candidates; support KNN weights/metric. Tune logistic C, SVM C/kernel/gamma, decision-tree depth/leaf, forest size/depth/leaf, MLP shape/alpha, and regularized alpha. Keep GaussianNB without a meaningless grid; keep fixed pedagogical OLS baselines clearly designated.
4. Select ties by a documented tolerance, mark near-ties, then prefer the simpler model. Preserve all candidate CV and fit-time evidence; only winner gets final holdout metrics. Any top-three holdout plot says “post-selection; not used for choice.”
5. Run regression tests first, then full Python suite. Do not change expected values merely to make failures pass.

## Phase 2 — clustering rule sketch to review during implementation

- Standardize inside the clustering workflow; produce PCA 2D only as a labelled projection.
- K-Means: evaluate a data-bounded k range, inertia/elbow, silhouette, Davies–Bouldin, Calinski–Harabasz and subsample stability (ARI after aligning comparisons by common rows).
- Agglomerative: compare course-approved linkages/k with the same internal criteria and stability; save a dendrogram when size is readable.
- Apply a written rule for every dataset: screen degenerate/weak quality; use elbow/dendrogram as structural evidence and internal metrics as supporting evidence; report disagreement rather than silently selecting the maximum silhouette. No hard-coded Iris k.
- DBSCAN: compute sorted k-neighbor distances using dimension-aware `min_samples`; derive eps candidates from the observed distribution/k-distance knee; report if the selected candidate lies at the search boundary. Exclude `-1` from cluster count and all cluster metrics; calculate metrics only on clustered rows with ≥2 non-noise clusters; always report coverage/noise. Weak/degenerate/boundary-sensitive outcomes become “no reliable cluster structure.”
- Compare labels only after selection if genuine labels exist. Add side-by-side PCA views, cluster-size bars and per-cluster original-feature summaries.

## Phase 3 — selector contract

Use a single versioned rules configuration where each rule has `id`, `condition`, `favored_algorithms`, and a short student-readable `reason`. Rule matching only creates a recommended 3-model shortlist; it never claims guaranteed best. Run full benchmark mode independently. The evaluation report counts datasets where the CV winner is in the rule top three and states both numerator and denominator. With the present bundled set, that is likely too small for a general claim; report insufficiency rather than imply external-dataset generalization. Learned meta-model training is explicitly out of scope; the only Stage-B learner planning note belongs under ignored `docs/private/`.

## Phase 4 — notebook outline

| Notebook | Required story (Arabic narrative; English API terms) |
|---|---|
| `01_profiling_eda` | Data roles, schema/missingness/duplicates/cardinality; profile plots; how to read warnings |
| `02_preprocessing` | split-before-fit, `ColumnTransformer`, imputation/encoding/scaling by model; leakage comparison |
| `03_classification` | candidates and compact search, CV evidence, confusion matrix and selected-winner holdout |
| `04_regression` | TP2-approved regressors, RMSE/MAE/R², residual plot and selected-winner holdout |
| `05_clustering` | Iris and Wine as examples, three algorithms, diagnostic disagreement, noise/stability and PCA projection |
| `06_selector_end_to_end` | meta-features → rules top 3 with explanations → tuned candidates → CV winner → final holdout → report |

Each notebook has repeated Markdown → imported package code → generated plot → “how to read” Markdown. Run each with `jupyter nbconvert --to notebook --execute ...`; keep only manageable, meaningful outputs and real plots.

## Phase 5 — CSV decisions and app contract

1. Bounded CSV inspection determines delimiter/encoding safely; reject oversize, malformed, inconsistent, empty, and unsupported inputs with a precise reason.
2. Infer candidate target(s), task, and exclusions using name, position, type, cardinality, class counts, near-unique IDs, constants and leakage heuristics. Each decision includes value, reason, confidence and whether user confirmation is required. “Leakage detection is heuristic” must be visible.
3. If one decision has low confidence, ask one clear question and pause. Otherwise show a compact review with collapsed edit controls and one Run action.
4. API state machine exposes parsing/profile, decision review, shortlist, tuning, winner-finalize, report stages with model-level detail and polling. Keep job/progress persistence and size limits.
5. Results: reason-bearing recommended shortlist, full leaderboard by CV, one winner with best params and winner-only holdout, task plots, warnings and downloadable report. No arbitrary confidence that a model is best.

## Phase 6 — design gate before implementation

Create and show two distinct workflow directions only, not full decks: (A) horizontal animated evidence pipeline on an ivory canvas with a persistent step rail; (B) vertical decision-map / branching path with one active stage and compact replay control. Both use fixed semantics (data blue, processing violet, models amber, success green, warning red), high contrast, Arabic-first RTL typography, no generic gradients. Stop for user choice before building the rest. Subsequent visuals are all sourced from generated experiment files or explicitly marked simplified teaching illustrations.

## Git sequence and completion evidence

- Never commit on `main` or `develop`; every phase branch starts from current `develop`; use small Conventional Commits and `--no-ff` integration merges.
- Do not merge `release/1.0.0` to `main` or tag until user explicitly approves.
- Before each commit: verify `git status`, inspect staged diff, `git diff --check`, run targeted tests. Before release: full pytest, both `npm run build`, six nbconvert runs, API integration, screenshot inventory, and secret/path scan.
- Update `docs/AUDIT.md` and `AGENTS.md` with exact commands/output and remaining weaknesses. Never claim screenshots, notebook execution, or external generalization unless evidence exists.
