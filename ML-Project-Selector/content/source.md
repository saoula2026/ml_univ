# Presentation source ledger

This file is the factual source for the rebuilt presentation. Every factual statement is followed by the repository file that supports it. No claim below is inferred from the old slide copy alone.

## Project identity and scope

- The project is a Stage-A, course-aligned workflow for profiling tabular CSV data, evaluating eligible classical algorithms, and reporting ranked evidence. **[Source: `README.md`, lines 6–12]**
- The project is explicitly **not** a trained meta-learning selector. Learning which algorithm works on a new dataset from dataset-level evidence is identified as future Stage-B research. **[Source: `README.md`, lines 6–7; `src/mlselector/meta_selector.py`]**
- Anomaly detection is out of scope. **[Source: `README.md`, line 6; `src/mlselector/registry.py`]**
- The repository contains a FastAPI backend, a React dashboard, notebooks, and an independent static React presentation. **[Source: `README.md`, lines 8–13]**

## Problem and audience context supported by the repository

- The dashboard workflow accepts a CSV, inspects its schema, lets the user review inferred task/target/exclusion settings, runs a benchmark, and presents plots and a report. **[Source: `README.md`, lines 9–12, 35, 51; `src/mlselector/api.py`, lines 100–203; `src/dashboard/src/App.tsx`]**
- The CSV task and target decisions are heuristic, expose confidence and reasons, and can ask one clarification question when confidence is low. **[Source: `src/mlselector/data.py`, lines 161–214; `docs/DECISIONS.md`, lines 15–17]**
- The repository warns that heuristic inference can misclassify a high-cardinality numeric target and that the user can edit the inferred settings. **[Source: `docs/DECISIONS.md`, lines 15–17; `docs/AUDIT.md`, lines 106–109]**
- The local prototype has no authentication or cloud persistence and should not be exposed publicly as-is. **[Source: `README.md`, line 51]**

## The system idea

- The implemented workflow separates four stages: profile/inspect, review assumptions, run benchmark, and inspect evidence. **[Source: `src/dashboard/src/App.tsx` upload/review/progress/results sections; `src/mlselector/jobs.py`]**
- The recommendation helper is rules-based and returns up to three recommendations with rule IDs and reasons; it is not a learned selector. **[Source: `src/mlselector/meta_selector.py`; `docs/AUDIT.md`, lines 105–108]**
- Candidate ranking for supervised tasks uses training cross-validation; the selected winner is evaluated once on the holdout. **[Source: `src/mlselector/jobs.py`, lines 129–169; `README.md`, lines 46–49]**

## How the system works

- The default supervised protocol uses an 80/20 holdout with `random_state=42`; model selection and tuning use 5-fold CV on the training rows. **[Source: `README.md`, lines 46–49; `src/mlselector/runner.py`, lines 119–155]**
- Imputation, encoding, and scaling are fitted inside model pipelines/folds rather than on the complete dataset before the split. **[Source: `README.md`, lines 46–50; `src/mlselector/registry.py`; `tests/test_categorical_pipeline.py`]**
- Losing supervised candidates do not receive holdout metrics in the current job orchestration; the selected winner is the only candidate re-run with holdout evaluation. **[Source: `src/mlselector/jobs.py`, lines 145–160; `tests/test_jobs.py`]**
- Supported task families are classification, regression, and clustering. **[Source: `src/mlselector/api.py`, lines 30–45; `src/mlselector/data.py`, lines 68–70]**
- Classification uses macro F1 as the primary metric; regression uses RMSE; clustering uses internal silhouette evidence and has no supervised holdout. **[Source: `README.md`, lines 47–49; `src/mlselector/runner.py`; `src/dashboard/src/App.tsx`]**
- DBSCAN noise is excluded from cluster count/internal metrics and quality gates are applied. **[Source: `docs/AUDIT.md`, lines 103–105; `tests/test_clustering.py`]**

## Measured output available for the presentation

- The deck imports seven TP2 training-RMSE values from `presentation/src/training.json`, exported by `scripts/prepare_presentation.py` from `../tp2/results/model_comparison.csv` relative to `ML-Project-Selector/`. The course directory is tracked at the repository root, alongside the application folder. The committed JSON supports independent frontend builds without the course directory. Refresh from the application folder with `MLSELECTOR_TP2_DIR=../tp2 python scripts/prepare_presentation.py`; the exporter's legacy default is machine-specific. The exporter reads only the model label and `Train RMSE`; the complete course CSV and test-set plot are not published with the deck.
- The training values are BMI-only linear `62.08`; multiple linear `53.56`; polynomial OLS `48.92`; Ridge `53.81`; Lasso `54.15`; polynomial Ridge `51.66`; polynomial Lasso `53.95`. **[Source: committed `presentation/src/training.json`; repository-root `tp2/results/model_comparison.csv`, `Train RMSE` column]**
- The CSV is a single coursework case study, not validation of selector generalization. **[Source: `README.md`, line 56; `docs/AUDIT.md`, lines 106–110]**

## Limitations and unconfirmed questions

- The repository does not establish generalization to unseen datasets or a validated dataset-level hit rate for a selector. **[Source: `README.md`, lines 66–67; `docs/AUDIT.md`, lines 106–113]**
- A complete leakage detector and causal interpretation are not established. **[Source: `README.md`, lines 49–50; `docs/AUDIT.md`, lines 20–24]**
- Full clustering diagnostic artifacts and resampling stability remain incomplete. **[Source: `docs/AUDIT.md`, lines 105, 110]**
- The original verbatim master prompt is unavailable in the repository. **[Source: `AGENTS.md`, progress memory; `docs/DECISIONS.md`, lines 7–9]**

### Questions that cannot be confirmed from the project

1. What exact audience persona and department will attend the talk? The repository only identifies a university project and author metadata.
2. Which single dataset should be presented as the live demonstration? The repository contains several bundled datasets and a TP2 regression comparison, but no user-designated talk dataset.
3. Should the historical TP2 comparison be described as a course experiment, a benchmark, or omitted from the spoken conclusion? The files establish that it is a coursework case study, not selector validation, but do not specify the preferred oral framing.
4. What deployment host and public API URL will be used? The code can target a configurable FastAPI URL, but no production host is confirmed.
