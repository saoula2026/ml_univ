"""Build a meta-dataset from real, openly licensed OpenML tables.

Protocol (kept deliberately small enough to run on one machine):
  * classification: OpenML-CC18 suite 99
  * regression:     OpenML-CTR23 suite 353
  * only permissive/public licences are accepted
  * at most 3,000 rows and 40 columns are used for a meta-example
  * algorithm labels come from 3-fold CV of the course pool on that capped
    table; the cap and fold count are recorded and reported as limitations.

No OpenML quality field (NumberOfClasses, etc.) is used as a feature.
"""
from __future__ import annotations

import json
import math
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import (
    KFold, StratifiedKFold, cross_validate,
)
from sklearn.pipeline import Pipeline

from .meta_features import extract_meta_features, make_preprocessor
from .registry import classification_specs, regression_specs

SEED = 42
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)
ALLOWED_LICENCES = {
    "public", "cc by 4.0", "cc by", "cc0: public domain", "cc 0: public domain",
}
EXCLUDED_LICENCES = {"non-commercial scholarly and teaching purposes.", "gpl (>= 2)"}


def load_manifest(path: str | Path) -> list[dict]:
    return json.loads(Path(path).read_text())


def is_license_allowed(licence: str | None) -> bool:
    return (licence or "").strip().lower() in ALLOWED_LICENCES


def select_manifest(manifest: list[dict], max_rows: int = 20000,
                    max_features: int = 100, max_classes: int = 20) -> list[dict]:
    """Choose a diverse, tractable subset; record every exclusion reason."""
    selected, excluded = [], []
    for m in manifest:
        reason = None
        if not is_license_allowed(m.get("licence")):
            reason = f"licence not accepted: {m.get('licence')!r}"
        elif m.get("n_rows") is None or m["n_rows"] < 100:
            reason = "too few rows"
        elif m["n_rows"] > max_rows:
            reason = f"more than {max_rows} rows"
        elif m.get("n_features") is None or m["n_features"] > max_features:
            reason = f"more than {max_features} features"
        elif m.get("task_kind") == "classification" and (m.get("n_classes") or 0) > max_classes:
            reason = f"more than {max_classes} classes"
        if reason:
            excluded.append({**m, "exclusion_reason": reason})
        else:
            selected.append(m)
    return selected, excluded


def _download(dataset_id: int, target: str) -> pd.DataFrame:
    import openml
    d = openml.datasets.get_dataset(dataset_id)
    X, y, _cats, _names = d.get_data(target=target, dataset_format="dataframe")
    X = X.reset_index(drop=True)
    if isinstance(y, pd.DataFrame):
        y = y.iloc[:, 0]
    y = pd.Series(y).reset_index(drop=True)
    y.name = target
    df = pd.concat([X, y], axis=1)
    if target not in df.columns:
        df[target] = y
    return df


def prepare_table(df: pd.DataFrame, target: str, task: str,
                  max_rows: int = 3000, max_features: int = 40,
                  seed: int = SEED) -> tuple[pd.DataFrame, dict]:
    """Clean, cap and de-identify a table for reproducible meta-examples."""
    original_rows, original_cols = df.shape
    df = df.copy()
    missing_target = int(df[target].isna().sum())
    df = df[df[target].notna()]
    if len(df) == 0:
        raise ValueError("no rows left after dropping missing targets")

    # Drop obviously uninformative / identifier-like feature columns.
    # This is the fixed selector feature protocol; the details are retained
    # so the same decisions can be audited and reproduced.
    drop = []
    drop_details = []
    for c in df.columns:
        if c == target:
            continue
        s = df[c]
        reason = None
        if pd.api.types.is_datetime64_any_dtype(s):
            reason = "datetime feature"
        elif s.isna().all():
            reason = "all values missing"
        elif s.nunique(dropna=True) <= 1:
            reason = "constant column"
        else:
            high_cardinality = (len(df) > 30 and
                                s.nunique(dropna=True) / len(df) > 0.98)
            if high_cardinality:
                if not pd.api.types.is_numeric_dtype(s):
                    reason = "high-cardinality text column"
                else:
                    vals = pd.to_numeric(s, errors="coerce").dropna()
                    integer_like = bool(len(vals) and (vals % 1 == 0).mean() > 0.95)
                    if integer_like:
                        reason = "high-cardinality integer-like column"
            if reason is None and not pd.api.types.is_numeric_dtype(s) and s.nunique(dropna=True) > 100:
                reason = "text column with more than 100 unique values"
        if reason:
            drop.append(c)
            drop_details.append({"column": str(c), "reason": reason})
    df = df.drop(columns=drop, errors="ignore")

    # Row cap: stratify classification so rare classes are not erased.
    if len(df) > max_rows:
        if task == "classification" and df[target].nunique() <= 50:
            frac = max_rows / len(df)
            parts = []
            for _, g in df.groupby(target, group_keys=False):
                n = max(2, int(round(len(g) * frac)))
                parts.append(g.sample(min(len(g), n), random_state=seed))
            df = pd.concat(parts, axis=0).sample(frac=1.0, random_state=seed)
        else:
            df = df.sample(max_rows, random_state=seed)

    if task == "classification":
        counts = df[target].value_counts()
        keep = counts[counts >= 2].index
        df = df[df[target].isin(keep)]
        if df[target].nunique() < 2:
            raise ValueError("fewer than two classes after cleaning")

    # Feature cap: keep the highest-variance numeric / highest-cardinality
    # categorical columns.  This is a documented limitation, not a claim that
    # discarded columns are irrelevant.
    feature_cols = [c for c in df.columns if c != target]
    feature_cap_details = []
    if len(feature_cols) > max_features:
        scored = []
        for c in feature_cols:
            s = df[c]
            if pd.api.types.is_numeric_dtype(s):
                score = float(np.nanvar(pd.to_numeric(s, errors="coerce")))
            else:
                score = float(s.nunique(dropna=True))
            scored.append((score, c))
        scored.sort(reverse=True)
        keep = [c for _, c in scored[:max_features]]
        feature_cap_details = [str(c) for _, c in scored[max_features:]]
        df = df[[*keep, target]]

    info = {
        "original_n_rows": int(original_rows),
        "original_n_cols": int(original_cols),
        "used_n_rows": int(len(df)),
        "used_n_cols": int(len(df.columns) - 1),
        "dropped_columns": len(drop),
        "dropped_column_details": drop_details,
        "feature_cap_dropped": feature_cap_details,
        "target_missing_rows": missing_target,
        "row_cap": max_rows,
        "feature_cap": max_features,
    }
    return df.reset_index(drop=True), info


def classification_pool() -> list[str]:
    return list(classification_specs())


def regression_pool() -> list[str]:
    # simple_bmi is diabetes-specific (it selects column index 2), so it is
    # not a general candidate for arbitrary uploaded tables.
    return [k for k in regression_specs() if k != "simple_bmi"]


def _make_pipeline(model_key: str, task: str, df: pd.DataFrame, target: str,
                   fast: bool = True) -> Pipeline:
    specs = classification_specs() if task == "classification" else regression_specs()
    est = specs[model_key]["build"]()
    if fast:
        try:
            if model_key == "mlp":
                est.set_params(model__max_iter=400)
        except Exception:
            pass
    return Pipeline([("encode", make_preprocessor(df, target)), ("model", est)])


def make_pipeline_for_model(model_key: str, task: str, df: pd.DataFrame,
                            target: str, fast: bool = True) -> Pipeline:
    return _make_pipeline(model_key, task, df, target, fast=fast)


def evaluate_candidate_pool(df: pd.DataFrame, target: str, task: str,
                            max_rows: int = 1500, max_features: int = 40,
                            folds: int = 3, seed: int = SEED) -> dict:
    """Run the course algorithm pool under CV and return a best label."""
    prepared, info = prepare_table(df, target, task, max_rows=max_rows,
                                   max_features=max_features, seed=seed)
    X = prepared.drop(columns=[target])
    y_raw = prepared[target]

    if task == "classification":
        y = pd.factorize(y_raw)[0]
        counts = np.bincount(y)
        n_splits = min(folds, int(counts.min()))
        if n_splits < 2:
            raise ValueError("not enough members per class for CV")
        cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=seed)
        scoring = {"f1_macro": "f1_macro", "accuracy": "accuracy",
                   "balanced_accuracy": "balanced_accuracy"}
        pool = classification_pool()
    else:
        y = pd.to_numeric(y_raw, errors="coerce")
        mask = y.notna().to_numpy()
        X, y = X[mask], y[mask].to_numpy()
        if len(y) < 20 or np.unique(y).size < 5:
            raise ValueError("not enough continuous target values for regression CV")
        n_splits = min(folds, len(y) // 10)
        if n_splits < 2:
            raise ValueError("not enough rows for regression CV")
        cv = KFold(n_splits=n_splits, shuffle=True, random_state=seed)
        scoring = {"rmse": "neg_root_mean_squared_error",
                   "mae": "neg_mean_absolute_error", "r2": "r2"}
        pool = regression_pool()

    results = []
    for key in pool:
        t0 = time.perf_counter()
        try:
            pipe = _make_pipeline(key, task, prepared, target)
            res = cross_validate(pipe, X, y, cv=cv, scoring=scoring,
                                 error_score=np.nan, n_jobs=1)
            row = {"model": key, "status": "ok", "seconds": round(time.perf_counter() - t0, 2)}
            if task == "classification":
                row.update({
                    "f1_macro": float(np.nanmean(res["test_f1_macro"])),
                    "accuracy": float(np.nanmean(res["test_accuracy"])),
                    "balanced_accuracy": float(np.nanmean(res["test_balanced_accuracy"])),
                    "f1_std": float(np.nanstd(res["test_f1_macro"])),
                })
            else:
                row.update({
                    "rmse": float(-np.nanmean(res["test_rmse"])),
                    "mae": float(-np.nanmean(res["test_mae"])),
                    "r2": float(np.nanmean(res["test_r2"])),
                    "rmse_std": float(np.nanstd(res["test_rmse"])),
                })
            numeric_scores = [v for k, v in row.items()
                              if isinstance(v, float) and k != "seconds"]
            if not np.isfinite(numeric_scores).all():
                row["status"] = "failed"
                row["error"] = "non-finite CV score"
            results.append(row)
        except Exception as exc:
            results.append({"model": key, "status": "failed",
                            "error": f"{type(exc).__name__}: {exc}",
                            "seconds": round(time.perf_counter() - t0, 2)})

    ok = [r for r in results if r["status"] == "ok"]
    if not ok:
        raise RuntimeError("all candidate algorithms failed")
    if task == "classification":
        ok.sort(key=lambda r: (-r["f1_macro"], -r["accuracy"], r["model"]))
        best = ok[0]
        tied = [r["model"] for r in ok[1:]
                if abs(r["f1_macro"] - best["f1_macro"]) <= 0.01]
    else:
        ok.sort(key=lambda r: (r["rmse"], r["mae"], r["model"]))
        best = ok[0]
        tied = [r["model"] for r in ok[1:]
                if abs(r["rmse"] - best["rmse"]) <= 0.01 * max(abs(best["rmse"]), 1e-9)]

    return {
        "task": task,
        "target": target,
        "best_model": best["model"],
        "best_score": (best["f1_macro"] if task == "classification" else best["rmse"]),
        "primary_metric": "f1_macro" if task == "classification" else "rmse",
        "tied_with_best": tied,
        "ranking": ok,
        "all_results": results,
        "cv_folds": n_splits,
        "prepared_info": info,
    }


def build_meta_example(manifest_row: dict, cache_dir: str | Path,
                       max_rows: int = 3000, max_features: int = 40,
                       label_rows: int = 1500, folds: int = 3,
                       seed: int = SEED) -> dict:
    """Download, cap, extract features and label one OpenML dataset."""
    did = int(manifest_row["dataset_id"])
    target = manifest_row["target"]
    task = manifest_row["task_kind"]
    df = _download(did, target)
    prepared, info = prepare_table(df, target, task, max_rows=max_rows,
                                   max_features=max_features, seed=seed)
    cache = Path(cache_dir)
    cache.mkdir(parents=True, exist_ok=True)
    prepared.to_csv(cache / f"{did}.csv", index=False)

    features = extract_meta_features(
        prepared, target, landmarkers=True,
        n_rows_override=info["original_n_rows"],
        n_cols_override=info["original_n_cols"],
    )
    labels = evaluate_candidate_pool(df, target, task, max_rows=label_rows,
                                     max_features=max_features, folds=folds,
                                     seed=seed)
    feature_prep = {
        "used_n_rows": int(len(prepared)),
        "used_n_cols": int(len(prepared.columns) - 1),
        "dropped_columns": info.get("dropped_columns", 0),
        "dropped_column_details": info.get("dropped_column_details", []),
        "feature_cap_dropped": info.get("feature_cap_dropped", []),
        "target_missing_rows": info.get("target_missing_rows", 0),
        "row_cap": max_rows,
        "feature_cap": max_features,
    }
    return {
        "dataset_id": did,
        "dataset_name": manifest_row["name"],
        "task": task,
        "target": target,
        "licence": manifest_row["licence"],
        "suite": manifest_row["suite"],
        "features": features,
        "label": {
            "best_model": labels["best_model"],
            "best_score": labels["best_score"],
            "primary_metric": labels["primary_metric"],
            "tied_with_best": labels["tied_with_best"],
            "ranking": labels["ranking"],
            "cv_folds": labels["cv_folds"],
        },
        # Keep the two protocols separate.  ``prepared_info`` is retained as
        # the label-table metadata for backwards compatibility; the feature
        # table is the one that produced ``features``.
        "prepared_info": {**info, **labels["prepared_info"]},
        "feature_prep": feature_prep,
        "label_prep": labels["prepared_info"],
    }


def collect(manifest_path: str | Path, out_dir: str | Path,
            max_rows: int = 3000, max_features: int = 40,
            label_rows: int = 1500, folds: int = 3,
            limit_per_task: int | None = None, seed: int = SEED) -> dict:
    """Collect a meta-dataset with per-dataset resume and failure records."""
    manifest = load_manifest(manifest_path)
    selected, excluded = select_manifest(manifest)
    if limit_per_task:
        limited = []
        for task in ("classification", "regression"):
            limited.extend([m for m in selected if m["task_kind"] == task][:limit_per_task])
        selected = limited

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    cache = out / "cache"
    rows_path = out / "meta_examples.json"
    rows = json.loads(rows_path.read_text()) if rows_path.exists() else []
    done = {int(r["dataset_id"]) for r in rows}
    failures = []
    for i, m in enumerate(selected, 1):
        did = int(m["dataset_id"])
        if did in done:
            print(f"[{i}/{len(selected)}] skip {did} {m['name']} (cached)", flush=True)
            continue
        print(f"[{i}/{len(selected)}] {m['task_kind']} {did} {m['name']} "
              f"({m['n_rows']}x{m['n_features']}, {m['licence']})", flush=True)
        try:
            row = build_meta_example(m, cache, max_rows=max_rows,
                                     max_features=max_features,
                                     label_rows=label_rows, folds=folds, seed=seed)
            rows.append(row)
            rows_path.write_text(json.dumps(rows, indent=2))
        except Exception as exc:
            msg = f"{type(exc).__name__}: {exc}"
            print("  FAILED", msg, flush=True)
            failures.append({"dataset_id": did, "name": m["name"], "error": msg})
            (out / "failures.json").write_text(json.dumps(failures, indent=2))

    # Flat CSV for inspection / simple models.
    if rows:
        flat = []
        for r in rows:
            flat.append({
                "dataset_id": r["dataset_id"], "dataset_name": r["dataset_name"],
                "task": r["task"], "target": r["target"],
                **r["features"],
                "best_model": r["label"]["best_model"],
                "best_score": r["label"]["best_score"],
                "primary_metric": r["label"]["primary_metric"],
            })
        pd.DataFrame(flat).to_csv(out / "meta_dataset.csv", index=False)
    (out / "selection.json").write_text(json.dumps({
        "selected": selected, "excluded": excluded, "failures": failures,
    }, indent=2))
    return {"n_rows": len(rows), "failures": failures,
            "selected": len(selected), "excluded": len(excluded)}
