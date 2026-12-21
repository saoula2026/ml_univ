# Intelligent ML Algorithm Selector

A governed, reproducible workflow that profiles a tabular dataset, trains the
classical algorithms from the university ML course under a leakage-safe
validation protocol, ranks them by task-appropriate metrics, and presents the
real results in an interactive React dashboard.

This repository directory is self-contained. The original TP1–TP4 coursework
in the parent repository is unchanged and served as the specification source
for the algorithm list.

## What this is — and is not

- **Is:** a transparent benchmark/selection workflow (Stage A): dataset
  profiling → model-specific pipelines → cross-validated selection on the
  training part only → one locked-holdout evaluation → honest ranking with
  ties flagged, top-3 shortlist, generated reports.
- **Is not:** a meta-learning system. Learning to *predict* the best algorithm
  from dataset characteristics is a later research stage; the experiment
  records produced here are designed to feed it later. Anomaly detection is
  explicitly out of scope for this version.

## Scope (course-aligned only)

| Task | Algorithms | Primary metric |
|---|---|---|
| Classification (11) | Logistic Regression, Polynomial LR, Perceptron, MLP, Decision Tree (entropy/gini), Random Forest, KNN, Gaussian Naive Bayes, Linear SVM, RBF SVM | F1-macro |
| Regression (7) | Simple Linear (BMI), Multiple OLS, Polynomial OLS, Ridge, Lasso, Polynomial+Ridge, Polynomial+Lasso | RMSE |
| Clustering (3) | K-Means, Hierarchical/Agglomerative, DBSCAN | Silhouette (+ Davies–Bouldin, Calinski–Harabasz, noise ratio) |

Datasets: Breast Cancer Wisconsin and Iris (classification), Diabetes
(regression), Iris and Wine (clustering) — the bundled datasets from the TPs.

## Method rules

1. All preprocessing (imputation, scaling, polynomial expansion) lives inside
   a `Pipeline`, fitted on training folds only — never on the full dataset.
2. Scaling is per family: on for LR/SVM/KNN/MLP/Perceptron/regularized
   regression/distance clustering; off for trees, Random Forest, Naive Bayes.
3. Hyperparameters are selected by **mean** cross-validation score (never the
   best single fold); variability (std, per-fold) is recorded.
4. The 20% holdout is locked and evaluated once, after all choices are fixed.
5. No composite score is invented. Close results are flagged as tied.
6. Every dashboard number comes from a generated experiment record
   (`presentation/src/data/generated/experiments.json`). Null/failed results
   are shown as such — nothing is fabricated or illustrative.

## Quick start

```bash
# 1) Python engine — regenerate all experiment records + reports
cd ML-Project-Selector
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scripts/run_experiments.py        # writes experiments.json + experiments/reports/*.md

# 2) Dashboard
cd presentation
npm install
npm run dev                              # http://localhost:5173
npm run build                            # production build in dist/
```

Requires Python ≥ 3.11 and Node ≥ 18. Verified on Python 3.14 /
scikit-learn 1.9 / Node 24.

## Tests

```bash
cd ML-Project-Selector
python -m pytest tests -q
```

Tests cover dataset shapes, profiling evidence, pipeline leakage structure
(scaler inside the pipeline), record validity, backend ranking/ties, and
reproduction of the TP2 diabetes results.

## Layout

```text
src/mlselector/
  data.py        real dataset loaders + fingerprints
  profiling.py   validation/profiling evidence before training (brief §6)
  registry.py    course model registry: pipelines, grids, limitations
  runner.py      leakage-safe CV + locked holdout, one record per run
  export.py      validated export + backend ranking/ties
  reporting.py   generated per-dataset reports
presentation/    Vite + React + TypeScript dashboard (Recharts lazy-loaded)
experiments/     generated records/reports (regenerable outputs)
tests/           pytest suite
```

## Reproducing the TP2 cross-check

Fresh diabetes runs reproduce the committed TP2 results, e.g. Polynomial+Lasso
test RMSE 51.23 and Simple/BMI RMSE 63.73 (`tp2/results/model_comparison.csv`
in the parent repository). Run the engine and inspect
`experiments/reports/diabetes.md`.
