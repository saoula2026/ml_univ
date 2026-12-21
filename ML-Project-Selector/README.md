# Intelligent ML Algorithm Selector

**SAOULA YOUCEF ABDERRAZAK · AI · Master 1**
Ahmed Ben Yahia Elwancharissi University · Tissemsilt

Stage A is a governed, course-aligned workflow for profiling a tabular CSV, evaluating eligible classical algorithms with an explicit validation protocol, and reporting ranked evidence. It is **not a trained meta-learning selector**. Learning which algorithm works on a new dataset from dataset-level evidence is future research (Stage B). Anomaly detection is out of scope.

## Workflow

```mermaid
flowchart TD
    A[Upload CSV] --> B[Inspect CSV<br/>Infer settings]
    B --> C[Review or edit<br/>task, target, exclusions]
    C --> D[Start benchmark]
    D --> E{Task type}
    E -->|Supervised| F[Evaluate candidates<br/>Training-only CV]
    F --> G[Rank by mean<br/>CV score]
    G --> H[Winner only<br/>Holdout confirmation]
    E -->|Clustering| I[Internal silhouette<br/>Submitted data]
    H --> J[Results and plots<br/>Markdown report]
    I --> J
```

For supervised tasks, rules suggest candidates, training-only CV selects the winner, and the holdout confirms that winner once; losing candidates receive no holdout metrics. Clustering uses internal evidence and has no supervised holdout step. This is a transparent workflow, not a trained meta-learning selector.

## Project components
- `src/mlselector/`: data validation, profiling, course model registry, benchmark runner, SQLite-backed jobs, and FastAPI endpoints.
- `src/dashboard/`: operational React app for CSV upload, profile review, benchmarking, plots, and reports.
- `notebooks/ML_Project_Selector_Stage_A.ipynb`: reusable-engine walkthrough.
- `presentation/`: independent static React academic slide deck. **No CSV upload UI and no API dependency.** Use arrow keys or footer controls to navigate; use English/Arabic, light/dark, and fullscreen controls.
- `../tp2/`: existing course material at the repository root, alongside `ML-Project-Selector/`; not moved or rewritten. The deck builds from the committed training-only snapshot `presentation/src/training.json`.

## Presentation source ledger
The presentation facts, glossary, visual outline, unconfirmed questions, and image-asset status are recorded in `content/source.md`, `content/glossary.md`, `content/outline.md`, and `content/image-prompts.md`. The ledger is grounded in this repository's README, audit, implementation, tests, and real TP2 comparison output.

## Local setup
From `ML-Project-Selector/`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Start API and dashboard together from the project root (ports default to 8000 and 5175):
```bash
python scripts/dev.py
```
The launcher fails if either port is occupied and verifies that the API from this checkout has the CSV inspection route. To use other free ports:
```bash
python scripts/dev.py --api-port 8010 --dashboard-port 5185
```
Install dashboard dependencies with `npm --prefix src/dashboard install`. Open the printed dashboard URL, upload and inspect a CSV, review/edit inferred decisions, then explicitly run the benchmark. API docs use the API port above.

Build/run the deck independently:
```bash
cd presentation
npm install
npm run dev
npm run build
```
For static deployment, publish `presentation/dist/`; no API server is needed. The committed chart snapshot (`presentation/src/training.json`) is sufficient to reproduce the build, including a frontend-only deployment. To refresh it from `ML-Project-Selector/`, run `MLSELECTOR_TP2_DIR=../tp2 python scripts/prepare_presentation.py`, then rebuild. For another course checkout, set that variable to its TP2 directory instead. Set the variable explicitly: the exporter's legacy default is a machine-specific path, not a portable repository lookup. The exporter reads the training-RMSE field and never copies test metrics or test-set plots into the deployment.

## Evaluation protocol and supported CSV contract
- Fixed 80/20 holdout (`random_state=42`); supervised model selection/tuning uses 5-fold CV on training rows only. Imputation/scaling are inside model pipelines. The holdout is evaluated once after training-CV choices.
- Classification primary score: macro F1 (higher is better). Regression primary score: RMSE (lower is better). Clustering: internal silhouette evidence on submitted data; it is not a holdout-generalization estimate.
- Candidate order comes from `src/mlselector/registry.py`; ranking is by mean training-CV primary metric for supervised tasks and by internal silhouette for clustering. Holdout results are separate and do not determine ranks. Near-ties are flagged using the engine tolerance.
- CSV parser requires UTF-8, unique named columns, finite numeric target/class labels (classification labels are integer codes). Numeric and categorical features are supported through fold-local preprocessing. Minimum 20 rows; classification requires at least 5 training examples in every class; polynomial candidates require at most 30 features; clustering is capped at 2,000 rows; uploads are capped at 10 MB by default.
- Profile → explicitly start benchmark → job status/results/plots/Markdown report. Raw CSV and artifacts remain in configurable local `runtime-data/` and are ignored by git. This prototype has no authentication or cloud persistence; do not expose it publicly as-is.

Environment options: `MLSELECTOR_DB_PATH`, `MLSELECTOR_UPLOAD_DIR`, `MLSELECTOR_MAX_UPLOAD_BYTES`, `MLSELECTOR_CORS_ORIGINS` (comma-separated), `MLSELECTOR_API_URL` for the local Vite proxy target, and dashboard production `VITE_API_URL`. Defaults use local ignored `runtime-data/`. See `DEPLOYMENT.md` for separate Vercel projects and API hosting.

## Notebook and evidence
The notebook calls the package functions and uses the TP2 diabetes file; it does not copy the runner implementation. The presentation uses only the seven training-RMSE values attributed to `../tp2/results/model_comparison.csv` (relative to `ML-Project-Selector/`), with a committed training-only snapshot under `presentation/src/training.json`. This single coursework case study is not CV evidence or selector validation. Historical test comparisons and test-set plots are excluded from the deck. Data from users is never included in the presentation.

## Verification
```bash
python -m pytest -q
cd src/dashboard && npm run build
cd ../../presentation && npm run build
```
Python tests cover loader validation, profile, job lifecycle, ranking, upload API, and generated evidence paths. Frontends are strict-TypeScript production builds. Run the upload/profile/job/result/report flow locally before relying on larger data.

## Scope honesty
Existing history records can support exploratory descriptions but do not establish generalization to unseen datasets. No selector is trained by `/api/selector/train`; it remains evidence-gated. A valid future Stage-B study requires multiple diverse dataset/task groups, comparable protocols, and dataset-grouped evaluation before fitting or claiming a meta-model.
