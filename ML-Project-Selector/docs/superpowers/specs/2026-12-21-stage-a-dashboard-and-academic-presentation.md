# Stage-A CSV Workflow and Separate Academic Presentation

## Goal
Deliver the brief's Stage-A university project as a connected CSV-to-analysis React dashboard backed by FastAPI, while keeping `presentation/` a separate PowerPoint/Canva-style academic talk built in React for interactive animation and visual explanation.

## Scope and academic truth
The authoritative brief is `ML-Project-Selector/intelligent_ml_algorithm_selector_project_brief.md`. Stage A is a governed workflow: validate/profile a user dataset, identify task, apply model-specific preprocessing, run course-approved candidates with appropriate CV and a locked holdout, rank by task metric, show top-three evidence, focused plots and reproducible reports. This is not a trained meta-learning selector. Stage B (future) uses dataset/task-level meta-examples, meta-features and outcomes, with validation holding out entire datasets. Do not mislabel ordinary model training on CSV rows as meta-learning.

## Project boundaries
- `src/mlselector/`: reusable research engine: data validation/loading, profiling, model registry, leakage-safe pipelines, evaluation, ranking, plot/report generation, records.
- `src/mlselector/api.py`: FastAPI orchestration endpoints for CSV upload, job lifecycle, profiles, candidate models/results/plots/reports. SQLite stores jobs and records; uploaded CSVs have explicit lifecycle and bounded size.
- `presentation/`: separate deployable React presentation only. It does not accept datasets or act as the operational dashboard. It explains research strategy and findings using real project records/plots with citations/provenance.
- `notebooks/`: add a project notebook that demonstrates the workflow and inspects exported records/plots; it calls reusable engine APIs rather than duplicating core logic.

## Dashboard workflow
1. User uploads CSV and selects task, target (for supervised tasks), and optional excluded columns.
2. API validates encoding/header/row limits, target existence, supported feature types and task constraints; reject clearly unsupported inputs rather than silently coercing them.
3. Profiling shows schema, missingness, duplicates, cardinality, feature/target summaries, class balance, scale and useful warnings.
4. User reviews/accepts profile and starts a benchmark job. Candidate set is task-specific and course-aligned. Full benchmark is asynchronous with explicit job status/progress.
5. All imputing, scaling, encoding and feature transformations are fitted inside CV pipelines. Split test set first; CV/search only on training portion; evaluate final selected configurations once on locked holdout.
6. Dashboard displays leaderboard/top three, metric definitions, CV mean/variability, holdout results, runtime, useful plots and warnings. Ranking comes from backend and never invents blended score. Clustering uses internal evidence for selection; external metrics only if genuine labels were explicitly supplied and kept separate.
7. Persist experiment configuration, dataset fingerprint, versions, seed and provenance; provide report/download endpoints. Keep raw upload storage local and configurable, with documented deletion policy.

## API contract
Minimum routes: `GET /api/health`; `POST /api/jobs` (multipart CSV plus task/target/options); `GET /api/jobs/{job_id}`; `GET /api/jobs/{job_id}/profile`; `GET /api/jobs/{job_id}/results`; `GET /api/jobs/{job_id}/plots`; `GET /api/jobs/{job_id}/report`; and existing experiment history/import routes as appropriate. Use typed schemas, bounded upload size, generated job IDs, explicit queued/running/succeeded/failed/cancelled status, and clear error payloads. Do not execute expensive benchmark work inside the upload request.

## Presentation design
Create a 10–12 slide academic narrative: title/affiliation; research motivation; exact problem distinction (algorithm selection vs ordinary ML); Stage-A workflow; dataset profiling; model-specific preprocessing; validation/leakage governance; actual course benchmark results; focused plots/error analysis; system architecture; limitations and Stage-B meta-learning roadmap; conclusion. Use actual CSV/experiment figures and notebook plots where their source/protocol are verified. Use progressive builds, restrained transitions, plot reveals, keyboard navigation and speaker/presenter pacing. English LTR and Arabic RTL, theme controls, projector contrast, responsive rendering, reduced-motion and accessible controls. Identity is SAOULA YOUCEF ABDERRAZAK, AI, Master 1, Ahmed Ben Yahia Elwancharissi University, Tissemsilt. Do not include upload forms, status dashboard controls or unsupported live recommendations in `presentation/`.

## Failures and safety
- Bad CSV/task/target: field-specific validation response; do not silently drop target or unsupported columns.
- Job failures: persist a failure record and expose a readable reason; no partial score as success.
- Storage unavailable: explicit API error; do not present empty values as real results.
- Small data/class counts: reject infeasible CV or adjust only with disclosed user-visible protocol and justification; never silently change split policy.
- Uploads bounded and stored under ignored configurable runtime path; no executable content handling.
- Existing unrelated coursework remains untouched.

## Verification
Test CSV parsing/type/task validation, label handling, uploaded dataset fingerprint, profiling, pre-processing fold containment, holdout separation, job lifecycle, task-specific ranking/ties, report/plot provenance and errors. API integration tests use small deterministic fixtures. Frontend tests cover upload/profile/job/results states and failures. Presentation tests cover narrative, real-result citations, animation reduced-motion, keyboard, bilingual RTL/LTR and responsive layout. Run a full local smoke test uploading a real supplied CSV, verifying profile→job→results/plots/report, separately run presentation, and provide stable local commands/URLs. Do not claim a trained meta-selector.

## Out of scope
Stage-B selector training/generalization claims, anomaly detection, non-course algorithms, cloud deployment/authentication, a product-grade AutoML service, or moving coursework files.
