# Intelligent ML Algorithm Selector

A governed, reproducible workflow that profiles a tabular dataset, trains the
classical algorithms from the university ML course under a leakage-safe
validation protocol, ranks them by task-appropriate metrics, and exposes a
separate bilingual React upload dashboard connected to FastAPI. A new
bilingual animated slide deck replaces the old presentation, and an
independent course-study notebook lives under `notebooks/00_course_study/`.

This repository directory is self-contained. The original TP1–TP4 coursework
in the parent repository is unchanged and served as the specification source
for the algorithm list.

## What this is — and is not

- **Is:** (1) a transparent benchmark/selection workflow (Stage A): dataset
  profiling → model-specific pipelines → cross-validated selection on the
  training part only → one locked-holdout evaluation → honest ranking with
  ties flagged, top-3 shortlist, generated reports; and (2) an additive
  meta-learning layer that learns from real OpenML datasets to propose
  algorithms for an uploaded CSV, confirms the shortlist with quick
  cross-validation, and reports measured metrics and plots.
- **Is not:** a guarantee of future performance, and not a replacement for the
  governed benchmark archive. Anomaly detection is explicitly out of scope.

## Scope (course-aligned only)

| Task | Algorithms | Primary metric |
|---|---|---|
| Classification (11) | Logistic Regression, Polynomial LR, Perceptron, MLP, Decision Tree (entropy/gini), Random Forest, KNN, Gaussian Naive Bayes, Linear SVM, RBF SVM | F1-macro |
| Regression (7) | Simple Linear (BMI), Multiple OLS, Polynomial OLS, Ridge, Lasso, Polynomial+Ridge, Polynomial+Lasso | RMSE |
| Clustering (3) | K-Means, Hierarchical/Agglomerative, DBSCAN | Silhouette (+ Davies–Bouldin, Calinski–Harabasz, noise ratio) |

Datasets in the benchmark archive: Breast Cancer Wisconsin and Iris
(classification), Diabetes (regression), Iris and Wine (clustering) — the
bundled datasets from the TPs.

The upload flow uses the same course algorithm registry as its candidate pool,
except that `simple_bmi` is excluded from the general regression candidates
because it is diabetes-specific (it selects a hard-coded column index).

## Method rules

1. All preprocessing (imputation, scaling, polynomial expansion) lives inside
   a `Pipeline`, fitted on training folds only — never on the full dataset.
2. Scaling is per family: on for LR/SVM/KNN/MLP/Perceptron/regularized
   regression/distance clustering; off for trees, Random Forest, Naive Bayes.
3. Hyperparameters are selected by **mean** cross-validation score (never the
   best single fold); variability (std, per-fold) is recorded.
4. The 20% holdout is locked and evaluated once, after all choices are fixed.
5. No composite score is invented. Close results are flagged as tied.
6. Every dashboard number is rendered directly from the FastAPI response (or,
   for the preserved benchmark archive, from the generated experiment record
   in `experiments/export/experiments.json`). Null/failed results are shown
   as such — nothing is fabricated or illustrated.
7. Meta-features are computed from the raw table values (cardinality, entropy,
   skewness, correlations, landmarker CV scores). No OpenML quality field such
   as `NumberOfClasses` is used as a feature.
8. The supervised/unsupervised mode is **never inferred**. The user chooses it
   explicitly in the dashboard/API; unsupervised mode performs no target
   inference at all, and uploads are validated as bounded plain-text CSV
   before any parsing. User-uploaded pickles/binary/spreadsheet files are
   rejected and never loaded; the server only loads its own trusted local
   model bundle (`models/meta_selector_v1.joblib`).

## Meta-learning and upload flow

### 1. Collect the real meta-dataset

The meta-dataset is built from OpenML-CC18 (suite 99, classification) and
OpenML-CTR23 (suite 353, regression), accepting only permissive/public
licences (`Public`, `public`, `CC BY`, `CC BY 4.0`, `CC0: Public Domain`,
`CC 0: Public Domain`). Non-commercial/GPL datasets (`socmob`,
`health_insurance`) are excluded; `simple_bmi` is excluded from the general
regression candidate pool because it is diabetes-specific.

```bash
cd ML-Project-Selector
source .venv/bin/activate
PYTHONPATH=src python scripts/collect_meta_dataset.py \
  --max-rows 3000 --max-features 40 --label-rows 1500 --folds 3
```

The run is resumable (per-dataset cache in `data/meta/cache/`). It wrote
`data/meta/meta_examples.json`, `data/meta/meta_dataset.csv` and
`data/meta/selection.json` for **72 selected datasets** (50 classification,
22 regression) with **0 failures**; 35 suite datasets were excluded and the
reason for each exclusion is recorded in `selection.json`. The downloaded
capped tables are cached as `data/meta/cache/<dataset_id>.csv`.

### 2. Train and evaluate the selector

```bash
PYTHONPATH=src python scripts/train_meta_model.py
```

This evaluates by **leave-one-dataset-out** (a held-out dataset is never seen
by the model that predicts it) and writes `models/meta_selector_v1.joblib`
plus `models/meta_selector_v1.json` (version `meta-selector-1.0.0`, seed 42).

Measured leave-one-dataset-out results (from `models/meta_selector_v1.json`):
every mean below has a 95% percentile bootstrap confidence interval over
held-out datasets (2,000 resamples, seed 42).

| Task | Datasets | Learned top-1 (95% CI) | Learned top-3 (95% CI) | Learned mean norm. regret (95% CI) | Global-best regret (95% CI) | Simple-rule regret | Random regret | Selected method |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Classification | 50 | 0.300 [0.180, 0.440] | 0.720 [0.580, 0.840] | 0.05625 [0.03162, 0.08767] | 0.03097 [0.02064, 0.04246] | 0.11885 | 0.12873 | **baseline** (learned does not beat global-best) |
| Regression | 22 | 0.227 [0.045, 0.409] | 0.773 [0.591, 0.910] | 0.26041 [0.02105, 0.64389] | 4.79297 [0.19736, 13.33293] | 6.78016 | 8.43617 | **learned** |

Task-type detection (classification vs regression, using the true target
column as input): **1.000 accuracy over 72 datasets** under
leave-one-dataset-out (95% bootstrap CI [1.000, 1.000]). Clustering is a
product rule, not a learned class, and in the connected dashboard it is only
entered when the user explicitly selects unsupervised mode.

Because the learned classification selector did **not** beat the global-best
baseline on normalized regret, the upload flow keeps the simpler method for
classification: its shortlist starts with the global-best (`mlp`) and simple
rule (`logistic_regression`), plus the learned model's suggestion. For
regression the learned selector is used because it beat both baselines.
(The classification model's top-1 accuracy was slightly higher than the
global-best baseline's, but its mean normalized regret was worse; regret is
the selection criterion because it measures how costly the chosen model is
when it is wrong.)

### 3. Run the upload API and dashboard

```bash
# API (also serves the built dashboard at http://127.0.0.1:8000/ when dashboard/dist exists)
PYTHONPATH=src uvicorn mlselector.api:app --host 127.0.0.1 --port 8000

# In another terminal, dashboard hot-reload development:
cd dashboard
npm install
npm run build         # production build in dashboard/dist
npm run dev           # http://localhost:5174, proxies /api to :8000

# In another terminal, animated bilingual presentation:
cd presentation
npm install
npm run build         # production build in presentation/dist
npm run dev           # http://localhost:5173
```

The dashboard is **separate** from the presentation: the dashboard is the
FastAPI-linked upload application, while `presentation/` is an animated
bilingual slide deck with keyboard/dot navigation, light/dark themes, and
English LTR / Arabic RTL support. The old dashboard code and generated JSON
inside `presentation/` were removed.

API endpoints:

| Endpoint | Inputs | Behaviour |
|---|---|---|
| `GET /api/health` | — | API status, whether the trusted local meta-model bundle loaded, model version, training dataset count |
| `GET /api/meta-model` | — | Model version, metadata, measured LODO evaluation with bootstrap CIs, feature importances, baselines |
| `POST /api/preview` | `file` (CSV) | Validates the file and returns file summary, columns/dtypes/missing/unique, first 5 rows; no analysis is run |
| `POST /api/analyze/supervised` | `file`, `task` (`classification` or `regression`), `target`, optional `language` (`en`/`ar`) | Runs the user-selected supervised quick CV and returns measured metrics, bootstrap CIs, ranking, plots, protocol, selector provenance/evidence and a plain-language explanation |
| `POST /api/analyze/unsupervised` | `file`, optional `language` | Runs clustering with no target and no target inference; returns metrics, silhouette bootstrap CI, ranking, PCA cluster plot, protocol and explanation |
| `POST /api/analyze` | `file`, required explicit `mode` (`supervised`/`unsupervised`), plus `task` and `target` when supervised | Compatibility endpoint; mode is never inferred, and a missing mode is a validation error |

Uploads must be plain-text CSV (comma/semicolon/tab detected from the first
line) with at most **15 MB**, **50,000 rows** and **250 columns**. Pickle,
joblib, numpy, parquet, Excel, binary and archive formats are rejected by
extension and binary-content checks; user pickles are never loaded. The
server loads only its own bundle at `models/meta_selector_v1.joblib` (or the
path in `MLSELECTOR_META_MODEL`).

In the dashboard the sequence is explicit: **choose mode** (supervised or
unsupervised) → **upload CSV and inspect the preview/columns** → for
supervised runs choose classification/regression and the target column from
the uploaded file → **run analysis**. Nothing runs automatically on upload,
and unsupervised mode shows that no target is used. Results display only the
API response: metrics (F1-macro/accuracy/balanced accuracy plus confusion
matrix and per-class report; RMSE/MAE/R² plus actual-vs-predicted points;
silhouette/Davies–Bouldin/Calinski–Harabasz/cluster count/noise ratio plus PCA
cluster plot), 95% bootstrap CIs, algorithm ranking, protocol/caps, and
selector evidence.

Advanced overrides from the old flow were removed: there is no task/target
inference in the connected dashboard. The legacy automatic task+target check
on cached tables is kept only as a documented limitation below.

### 4. External messy CSV fixtures (optional tests)

`tests/fixtures/external/` contains five unmodified public/permissive CSVs
with sources, licences, access date and SHA-256 recorded in
`tests/fixtures/external/README.md`: Palmer Penguins (CC0), UCI Wine Quality
Red (CC BY 4.0, semicolon/quoted headers), UCI Bank Marketing (CC BY 4.0,
semicolon/quoted strings), UCI Absenteeism at Work (CC BY 4.0, semicolon and
spaces in names), and UCI Cervical Cancer Risk Factors (CC BY 4.0, comma with
`?` markers). They are used only by optional upload tests (skipped if files
are missing) and never for meta-training or the course study.

## Quick start (benchmark archive)

```bash
# 1) Python engine — regenerate all experiment records + reports
cd ML-Project-Selector
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scripts/run_experiments.py      # writes experiments/export/experiments.json + experiments/reports/*.md

# 2) FastAPI + connected dashboard
PYTHONPATH=src uvicorn mlselector.api:app --host 127.0.0.1 --port 8000
cd dashboard && npm install && npm run build   # open http://127.0.0.1:8000/
```

### Independent course study

`notebooks/00_course_study/00_course_study_breast_cancer.ipynb` is an
independently executed study on scikit-learn's `load_breast_cancer` only
(no TP imports or TP datasets), with Arabic narrative README/data card in
`notebooks/00_course_study/`. It is separate from both the benchmark archive
and the meta-learning selector.

Requires Python ≥ 3.11 and Node ≥ 18. Verified on Python 3.14 /
scikit-learn 1.9 / Node 24.

## Tests

```bash
cd ML-Project-Selector
PYTHONPATH=src .venv/bin/python -m pytest tests -q
```

Tests cover dataset shapes, profiling evidence, pipeline leakage structure,
record validity, backend ranking/ties, TP2 reproduction, meta-feature
determinism, target/task inference and the clustering rule, dataset-grouped
evaluation with bootstrap CIs, selector bundle save/load, explicit
supervised/unsupervised upload analysis (including rejection of pickles and
binary files), the FastAPI preview/analysis endpoints, and optional analysis
of the external messy CSV fixtures (using `tests/fixtures/external/`; those
tests skip if the fixtures are absent).

## Limitations and unverified items

- Meta-example labels are **not** a full benchmark: the label protocol caps
  each dataset to 3,000 rows / 40 features for meta-features and to 1,500 rows
  for the 3-fold CV algorithm labels. Results can differ from full-data
  training. This cap is recorded in the examples and returned in the upload
  protocol.
- Regression evidence is based on only 22 selected OpenML-CTR23 datasets;
  classification on 50 OpenML-CC18 datasets. Both are small for meta-learning,
  and the leave-one-dataset-out estimate has correspondingly wide uncertainty.
- The learned classification selector is retained in the bundle for evidence
  and as a fallback suggestion, but the upload flow intentionally uses the
  simpler baseline shortlist because the learned model did not beat it.
  Regression learned-selector evidence comes from only 22 datasets, with the
  wide CIs reported above (e.g. top-1 95% CI [0.045, 0.409]).
- Task detection accuracy of 1.000 is measured on the 72 OpenML datasets with
  a clear target column; it is not a guarantee on arbitrary user tables with
  unusual encodings. Target inference is heuristic plus a learned task model
  for ambiguous cardinalities. The connected dashboard does not rely on
  automatic inference for its flow: the user selects mode, task and target
  explicitly, and unsupervised mode never infers a target. Automatic
  target+task inference was checked on the 72 cached tables (legacy
  measurement, without supplying the true target): target column **70/72
  (97.2%)**, task type **66/72 (91.7%)**, both correct **66/72 (91.7%)**.
  The six task errors were discrete numeric regression targets (e.g. wine
  `quality`, `c_class_flares`, student `G3`) read as classification, plus two
  target misses (`forest_fires` picked `Y`; `naval_propulsion_plant` picked
  `lever_position`). The separate learned task-detection accuracy of 1.000
  above uses the true target column as input and is a different measurement.
- Quick upload CV uses 3 folds (fewer when class counts are small) and caps
  rows/features (4,000 rows / 60 features supervised; 4,000 rows / 30
  features clustering); it is a confirmation step, not the locked holdout
  benchmark. Confidence intervals are percentile bootstraps over
  out-of-fold predictions (1,000 resamples) or per-sample silhouettes, and
  measure sampling variability only.
- The selector and upload paths were checked against the five external
  fixtures above and API tests, but the meta-model has not been validated on
  broad arbitrary user uploads.
- The OpenML suite download requires network access on the first run; cached
  tables are local afterwards. Excel files, pickles/joblib, binary formats
  and files above the API limits are rejected with an error rather than
  silently coerced. The provided presentation deck displays measured bundle
  numbers statically and does not fetch live API state.
- Course study results (`notebooks/00_course_study/`) are educational,
  single-split measurements for the built-in breast-cancer dataset and are
  independent of the meta-learning selector.

## Layout

```text
src/mlselector/
  data.py              real dataset loaders + fingerprints
  profiling.py         validation/profiling evidence before training
  registry.py          course model registry: pipelines, grids, limitations
  runner.py            leakage-safe CV + locked holdout, one record per run
  export.py            validated export + backend ranking/ties
  reporting.py         generated per-dataset reports
  meta_features.py     raw-table meta-features + landmarkers
  meta_collection.py   OpenML collection, capping, CV labels
  meta_model.py        leave-one-dataset-out evaluation, baselines, bundle
  target_inference.py  target/task guessing + clustering rule
  quick_evaluate.py    upload shortlist quick CV, metrics and plots
  api.py               FastAPI upload/health/meta-model endpoints
scripts/
  run_experiments.py
  collect_meta_dataset.py
  train_meta_model.py
data/meta/             verified manifest, meta-examples, CSV, selection
models/                versioned selector bundle + measured evaluation JSON (with CIs)
dashboard/             Vite + React + TypeScript FastAPI upload dashboard (bilingual)
presentation/          Vite + React + TypeScript animated bilingual slide deck
experiments/export/    preserved benchmark archive records
experiments/           generated records/reports (regenerable outputs)
notebooks/00_course_study/  independent breast-cancer course study (Arabic README/data card)
tests/                 pytest suite + optional external CSV fixtures
```
