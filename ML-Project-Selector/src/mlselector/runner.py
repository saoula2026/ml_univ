"""Experiment runner: leakage-safe CV + locked holdout, real timings,
one validated JSON record per (dataset, model). No fabricated numbers:
every metric is computed here from actual predictions on this machine.
"""
from __future__ import annotations

import platform
import subprocess
import time
import warnings
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import sklearn
from sklearn.cluster import KMeans, AgglomerativeClustering, DBSCAN
from sklearn.metrics import (
    accuracy_score, f1_score, precision_score, recall_score, balanced_accuracy_score,
    confusion_matrix, roc_auc_score, mean_absolute_error, mean_squared_error,
    r2_score, silhouette_score, davies_bouldin_score, calinski_harabasz_score,
)
from sklearn.model_selection import (
    train_test_split, StratifiedKFold, KFold, GridSearchCV, cross_validate,
)
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler

from . import SEED, SCHEMA_VERSION
from .data import load_dataset
from .profiling import profile_dataset, compact_meta
from .registry import classification_specs, regression_specs, model_meta

warnings.filterwarnings("ignore", category=FutureWarning)


def _git_info() -> dict:
    def run(*args):
        try:
            return subprocess.run(["git", *args], capture_output=True, text=True,
                                  timeout=5).stdout.strip() or None
        except Exception:
            return None
    return {"commit": run("rev-parse", "--short", "HEAD"),
            "branch": run("branch", "--show-current")}


def _env() -> dict:
    return {"python": platform.python_version(), "scikit_learn": sklearn.__version__,
            "numpy": np.__version__, "platform": platform.platform()}


def _base_record(ds: dict, model_name: str, label: str, task: str) -> dict:
    profile = profile_dataset(ds)
    return {
        # Brief §14: flat meta-dataset-ready fields embedded in every record.
        "dataset_meta": compact_meta(profile),
        "model_meta": model_meta(model_name),
        "search_space": {},
        "scoring": None,
        "cv_primary": None,
        "schema_version": SCHEMA_VERSION,
        "experiment_id": f"{ds['key']}__{model_name}__seed{SEED}",
        "dataset_key": ds["key"],
        "dataset_label": ds["label"],
        "task": task,
        "dataset": {"fingerprint_sha256_16": ds["fingerprint"],
                    "n_samples": ds["n_samples"], "n_features": ds["n_features"],
                    "feature_names": ds["feature_names"]},
        "model": {"key": model_name, "label": label, "hyperparameters": {}},
        "status": "ok",
        "error": None,
        "random_seed": SEED,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "environment": _env(),
        "git": _git_info(),
    }


CLF_SCORING = {
    "f1_macro": "f1_macro", "accuracy": "accuracy",
    "balanced_accuracy": "balanced_accuracy",
    "precision_macro": "precision_macro", "recall_macro": "recall_macro",
}
REG_SCORING = {"rmse": "neg_root_mean_squared_error", "mae": "neg_mean_absolute_error",
               "r2": "r2"}


def _clf_metrics(y_true, y_pred, proba, classes) -> dict:
    out = {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "f1_macro": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
        "f1_weighted": float(f1_score(y_true, y_pred, average="weighted", zero_division=0)),
        "precision_macro": float(precision_score(y_true, y_pred, average="macro", zero_division=0)),
        "recall_macro": float(recall_score(y_true, y_pred, average="macro", zero_division=0)),
        "balanced_accuracy": float(balanced_accuracy_score(y_true, y_pred)),
        "roc_auc_ovr_weighted": None,
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=classes).tolist(),
        "classes": [int(c) for c in classes],
    }
    if proba is not None:
        try:
            out["roc_auc_ovr_weighted"] = float(
                roc_auc_score(y_true, proba, average="weighted", multi_class="ovr"))
        except Exception:
            out["roc_auc_ovr_weighted"] = None
    return out


def _resolve_dataset(dataset) -> dict:
    return load_dataset(dataset) if isinstance(dataset, str) else dataset


def _feature_frame(ds: dict):
    """Keep column names through sklearn so ColumnTransformer can infer types."""
    return pd.DataFrame(ds["X"], columns=ds["feature_names"])


def run_classification(ds_key: str | dict, model_key: str, *, evaluate_holdout: bool = True) -> dict:
    ds = _resolve_dataset(ds_key)
    spec = classification_specs()[model_key]
    rec = _base_record(ds, model_key, spec["label"], "classification")
    rec["preprocessing"] = {"scale": bool(spec["scale"]),
                            "steps": ["median_imputer",
                                      "standard_scaler" if spec["scale"] else "no_scaling"]
                                     + (["polynomial_features_deg2"]
                                        if model_key == "poly_logistic_regression" else [])}
    X, y = _feature_frame(ds), ds["y"]
    Xtr, Xte, ytr, yte = train_test_split(
        X, y, test_size=0.20, random_state=SEED, stratify=y)
    rec["validation"] = {"strategy": "StratifiedKFold(5, shuffled) on train only; "
                                     "locked stratified 20% holdout evaluated once",
                         "folds": 5, "holdout_fraction": 0.2,
                         "primary_metric": "f1_macro"}
    rec["scoring"] = dict(CLF_SCORING)
    rec["search_space"] = {k.replace("model__", ""): v
                           for k, v in spec.get("param_grid", {}).items()}
    cv = StratifiedKFold(5, shuffle=True, random_state=SEED)
    est = spec["build"]()
    t0 = time.perf_counter()
    try:
        if "param_grid" in spec:
            search = GridSearchCV(est, spec["param_grid"], cv=cv,
                                  scoring=CLF_SCORING, refit="f1_macro")
            search.fit(Xtr, ytr)
            final = search.best_estimator_
            rec["model"]["hyperparameters"] = {
                k.replace("model__", ""): v for k, v in search.best_params_.items()}
            cv_res = search.cv_results_
            rec["cv"] = {}
            for m in CLF_SCORING:
                col = f"mean_test_{m}"
                rec["cv"][m] = {"mean": float(cv_res[col][search.best_index_]),
                                "std": float(cv_res[f"std_test_{m}"][search.best_index_])}
            best_idx = int(np.argmax(cv_res["mean_test_f1_macro"]))
            rec["cv"]["f1_macro"]["per_fold"] = [
                float(cv_res[f"split{i}_test_f1_macro"][best_idx]) for i in range(5)]
        else:
            res = cross_validate(est, Xtr, ytr, cv=cv, scoring=CLF_SCORING)
            rec["cv"] = {m: {"mean": float(np.mean(res[f"test_{m}"])),
                             "std": float(np.std(res[f"test_{m}"])),
                             "per_fold": [float(v) for v in res[f"test_{m}"]]}
                         for m in CLF_SCORING}
            final = est.fit(Xtr, ytr)
            rec["model"]["hyperparameters"] = {
                k: v for k, v in final[-1].get_params().items()
                if not k.startswith(("n_jobs",)) and isinstance(
                    v, (int, float, str, bool, type(None)))}
    except Exception as exc:  # honest failure record, never a fake score
        rec["status"] = "failed"
        rec["error"] = f"{type(exc).__name__}: {exc}"
        rec["execution"] = {"search_and_fit_seconds": round(time.perf_counter() - t0, 3)}
        return rec
    search_s = time.perf_counter() - t0
    t1 = time.perf_counter()
    predict_s = 0.0
    if evaluate_holdout:
        y_pred = final.predict(Xte)
        proba = final.predict_proba(Xte) if hasattr(final, "predict_proba") else None
        predict_s = time.perf_counter() - t1
        rec["metrics_holdout"] = _clf_metrics(yte, y_pred, proba, classes=np.unique(y))
        rec["holdout_role"] = "final_selected_model"
    rec["cv_primary"] = {"metric": "f1_macro", "mean": rec["cv"]["f1_macro"]["mean"],
                         "std": rec["cv"]["f1_macro"]["std"]}
    rec["primary_score"] = rec["cv_primary"]["mean"]
    rec["execution"] = {"search_and_fit_seconds": round(search_s, 3),
                        "predict_seconds": round(predict_s, 4)}
    return rec


def run_regression(ds_key: str | dict, model_key: str, *, evaluate_holdout: bool = True) -> dict:
    ds = _resolve_dataset(ds_key)
    spec = regression_specs()[model_key]
    rec = _base_record(ds, model_key, spec["label"], "regression")
    rec["preprocessing"] = {"scale": bool(spec["scale"]),
                            "steps": ["median_imputer"] +
                                     (["standard_scaler"] if spec["scale"] else []) +
                                     (["polynomial_features_deg2"]
                                      if model_key.startswith("poly") else []) +
                                     (["select_bmi_only"]
                                      if model_key == "simple_bmi" else [])}
    X, y = _feature_frame(ds), ds["y"].astype(float)
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.20, random_state=SEED)
    rec["validation"] = {"strategy": "KFold(5, shuffled, seed fixed) on train only; "
                                     "locked 20% holdout evaluated once",
                         "folds": 5, "holdout_fraction": 0.2, "primary_metric": "rmse"}
    rec["scoring"] = dict(REG_SCORING)
    rec["search_space"] = {k.split("__")[-1]: v
                           for k, v in spec.get("param_grid", {}).items()}
    cv = KFold(5, shuffle=True, random_state=SEED)
    est = spec["build"]()
    t0 = time.perf_counter()
    try:
        if "param_grid" in spec:
            search = GridSearchCV(est, spec["param_grid"], cv=cv,
                                  scoring=REG_SCORING, refit="rmse")
            search.fit(Xtr, ytr)
            final = search.best_estimator_
            rec["model"]["hyperparameters"] = {
                k.split("__")[-1]: v for k, v in search.best_params_.items()}
            cv_res = search.cv_results_
            rec["cv"] = {}
            for m, col in [("rmse", "mean_test_rmse"), ("mae", "mean_test_mae"),
                           ("r2", "mean_test_r2")]:
                sign = -1 if m in ("rmse", "mae") else 1
                rec["cv"][m] = {"mean": float(sign * cv_res[col][search.best_index_]),
                                "std": float(cv_res[f"std_test_{m}"][search.best_index_])}
            best_idx = int(np.argmax(cv_res["mean_test_rmse"]))
            rec["cv"]["rmse"]["per_fold"] = [
                float(-cv_res[f"split{i}_test_rmse"][best_idx]) for i in range(5)]
        else:
            res = cross_validate(est, Xtr, ytr, cv=cv, scoring=REG_SCORING)
            rec["cv"] = {
                "rmse": {"mean": float(-np.mean(res["test_rmse"])),
                         "std": float(np.std(res["test_rmse"])),
                         "per_fold": [float(-v) for v in res["test_rmse"]]},
                "mae": {"mean": float(-np.mean(res["test_mae"])),
                        "std": float(np.std(res["test_mae"]))},
                "r2": {"mean": float(np.mean(res["test_r2"])),
                       "std": float(np.std(res["test_r2"]))},
            }
            final = est.fit(Xtr, ytr)
            rec["model"]["hyperparameters"] = {
                k: v for k, v in final[-1].get_params().items()
                if isinstance(v, (int, float, str, bool, type(None)))}
    except Exception as exc:
        rec["status"] = "failed"
        rec["error"] = f"{type(exc).__name__}: {exc}"
        rec["execution"] = {"search_and_fit_seconds": round(time.perf_counter() - t0, 3)}
        return rec
    search_s = time.perf_counter() - t0
    t1 = time.perf_counter()
    predict_s = 0.0
    if evaluate_holdout:
        y_pred = final.predict(Xte)
        predict_s = time.perf_counter() - t1
        rec["metrics_holdout"] = {
            "mae": float(mean_absolute_error(yte, y_pred)),
            "rmse": float(np.sqrt(mean_squared_error(yte, y_pred))),
            "r2": float(r2_score(yte, y_pred)),
        }
        rec["holdout_role"] = "final_selected_model"
    rec["cv_primary"] = {"metric": "rmse", "mean": rec["cv"]["rmse"]["mean"],
                         "std": rec["cv"]["rmse"]["std"]}
    rec["primary_score"] = rec["cv_primary"]["mean"]  # lower is better
    rec["execution"] = {"search_and_fit_seconds": round(search_s, 3),
                        "predict_seconds": round(predict_s, 4)}
    return rec


def _cluster_metrics(Xs, labels) -> dict | None:
    labels = np.asarray(labels)
    mask = labels != -1
    clustered = labels[mask]
    n = len(set(clustered))
    if n < 2 or len(clustered) < 3 or n == len(clustered):
        return None
    m = {"silhouette": float(silhouette_score(Xs[mask], clustered)),
         "davies_bouldin": float(davies_bouldin_score(Xs[mask], clustered)),
         "calinski_harabasz": float(calinski_harabasz_score(Xs[mask], clustered)),
         "n_clusters": int(n),
         "noise_ratio": float(np.mean(labels == -1)) if -1 in labels else 0.0,
         "noise_count": int(np.sum(labels == -1)),
         "cluster_sizes": {str(int(k)): int(v) for k, v in
                           zip(*np.unique(labels, return_counts=True))}}
    return m


def run_clustering(ds_key: str | dict, model_key: str) -> dict:
    ds = _resolve_dataset(ds_key)
    _labels = {"kmeans": "KMeans", "agglomerative": "Agglomerative",
               "dbscan": "DBSCAN"}
    rec = _base_record(ds, model_key, _labels.get(model_key, model_key),
                       "clustering")
    rec["preprocessing"] = {"scale": True,
                            "steps": ["median_imputer", "standard_scaler"]}
    rec["validation"] = {"strategy": "Unsupervised internal indices on full data; "
                                     "no holdout, no labels used for selection",
                         "primary_metric": "silhouette"}
    rec["scoring"] = {"primary": "silhouette",
                      "secondary": ["davies_bouldin (lower better)",
                                    "calinski_harabasz (higher better)",
                                    "noise_ratio (lower better)"]}
    Xs = Pipeline([("imputer", SimpleImputer(strategy="median")),
                   ("scaler", StandardScaler())]).fit_transform(ds["X"])
    t0 = time.perf_counter()
    try:
        sweep, labels, params = [], None, {}
        if model_key == "kmeans":
            for k in range(2, 9):
                km = KMeans(k, init="k-means++", n_init=10,
                            random_state=SEED).fit(Xs)
                m = _cluster_metrics(Xs, km.labels_)
                # inertia = elbow diagnostic (brief §8): recorded alongside
                # silhouette so the k choice is auditable, not narrative.
                sweep.append({"k": k, "inertia": float(km.inertia_),
                              "silhouette": m["silhouette"] if m else None})
            best_sil = max(s["silhouette"] for s in sweep if s["silhouette"] is not None)
            best_k = min(s["k"] for s in sweep if s["silhouette"] == best_sil)
            labels = KMeans(best_k, init="k-means++", n_init=10,
                            random_state=SEED).fit_predict(Xs)
            elbow_k = min(sweep, key=lambda s: s["inertia"] / s["k"])["k"]
            params = {"n_clusters": int(best_k), "structural_k": int(elbow_k),
                      "selection": "silhouette plus inertia structural diagnostic; disagreement reported"}
        elif model_key == "agglomerative":
            for linkage in ("ward", "average", "complete"):
                for k in range(2, 7):
                    lab = AgglomerativeClustering(
                        n_clusters=k, linkage=linkage).fit_predict(Xs)
                    m = _cluster_metrics(Xs, lab)
                    sweep.append({"linkage": linkage, "k": k,
                                  "silhouette": m["silhouette"] if m else None})
            best = max(sweep, key=lambda s: -1 if s["silhouette"] is None else s["silhouette"])
            labels = AgglomerativeClustering(
                n_clusters=best["k"], linkage=best["linkage"]).fit_predict(Xs)
            params = {"n_clusters": int(best["k"]), "linkage": best["linkage"],
                      "selection": "argmax silhouette over linkage x k=2..6"}
        elif model_key == "dbscan":
            min_samples_values = sorted({max(3, 2 * Xs.shape[1], int(np.sqrt(len(Xs)))),
                                         max(3, 2 * Xs.shape[1] + 2)})
            pairwise = np.linalg.norm(Xs[:, None, :] - Xs[None, :, :], axis=2)
            np.fill_diagonal(pairwise, np.inf)
            distances = np.sort(np.min(pairwise, axis=1))
            eps_candidates = np.unique(np.round(np.quantile(distances,
                                                   np.linspace(0.55, 0.95, 9)), 3))
            for eps in eps_candidates:
                for ms in min_samples_values:
                    lab = DBSCAN(eps=float(eps), min_samples=ms).fit_predict(Xs)
                    m = _cluster_metrics(Xs, lab)
                    ok = m is not None and m["noise_ratio"] < 0.45 and m["silhouette"] >= 0.1
                    sweep.append({"eps": float(eps), "min_samples": ms,
                                  "silhouette": m["silhouette"] if ok else None,
                                  "noise_ratio": m["noise_ratio"] if m else None})
            valid = [s for s in sweep if s["silhouette"] is not None]
            if not valid:
                raise RuntimeError("DBSCAN sweep produced no valid clustering "
                                   "(all degenerate or noise >= 50%)")
            best = max(valid, key=lambda s: s["silhouette"])
            labels = DBSCAN(eps=best["eps"], min_samples=best["min_samples"]).fit_predict(Xs)
            params = {"eps": best["eps"], "min_samples": best["min_samples"],
                      "selection": "k-distance-derived eps candidates; noise and weak-quality gates",
                      "eps_candidates": eps_candidates.tolist(),
                      "min_samples_candidates": min_samples_values}
        else:
            raise KeyError(model_key)
        metrics = _cluster_metrics(Xs, labels)
        if metrics is None:
            raise RuntimeError("Degenerate clustering (single cluster or one point each)")
        rec["metrics_holdout"] = metrics
        rec["model"]["hyperparameters"] = params
        rec["parameter_sweep"] = sweep
        rec["primary_score"] = metrics["silhouette"]
        rec["execution"] = {"fit_seconds": round(time.perf_counter() - t0, 3)}
    except Exception as exc:
        rec["status"] = "failed"
        rec["error"] = f"{type(exc).__name__}: {exc}"
        rec["execution"] = {"fit_seconds": round(time.perf_counter() - t0, 3)}
    return rec


def run_all(datasets: list[str] | None = None) -> list[dict]:
    datasets = datasets or ["breast_cancer", "iris_clf", "diabetes",
                            "iris_clust", "wine_clust"]
    records = []
    for key in datasets:
        ds = load_dataset(key)
        if ds["task"] == "classification":
            for mk in classification_specs():
                print(f"[clf] {key} :: {mk}", flush=True)
                records.append(run_classification(key, mk))
        elif ds["task"] == "regression":
            for mk in regression_specs():
                print(f"[reg] {key} :: {mk}", flush=True)
                records.append(run_regression(key, mk))
        else:
            for mk in ("kmeans", "agglomerative", "dbscan"):
                print(f"[clu] {key} :: {mk}", flush=True)
                records.append(run_clustering(key, mk))
    return records
