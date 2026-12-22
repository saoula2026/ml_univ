"""Train and evaluate the meta-selector with dataset-grouped validation.

The learned models are intentionally small: the evidence is a few dozen
datasets, so a compact Random Forest with fixed hyperparameters is more
honest than an extensively tuned model.  The evaluation is leave-one-dataset-
out: every meta-example from a held-out dataset is predicted by a model that
never saw that dataset.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline

from .meta_features import META_FEATURE_NAMES
from .registry import model_meta

MODEL_VERSION = "meta-selector-1.0.0"
SEED = 42
SIMPLE_RULE = {"classification": "logistic_regression", "regression": "ridge"}


def load_examples(path: str | Path) -> tuple[pd.DataFrame, list[dict]]:
    rows = json.loads(Path(path).read_text())
    flat = []
    for r in rows:
        rec = {
            "dataset_id": int(r["dataset_id"]),
            "dataset_name": r["dataset_name"],
            "task": r["task"],
            "target": r["target"],
            "best_model": r["label"]["best_model"],
            "best_score": float(r["label"]["best_score"]),
            "primary_metric": r["label"]["primary_metric"],
            "scores": {x["model"]: float(
                x.get("f1_macro") if r["task"] == "classification" else x.get("rmse"))
                for x in r["label"]["ranking"] if x.get("status") == "ok"},
        }
        for k in META_FEATURE_NAMES:
            rec[k] = float(r["features"].get(k, np.nan))
        flat.append(rec)
    return pd.DataFrame(flat), rows


def _model(seed: int = SEED) -> Pipeline:
    return Pipeline([
        ("impute", SimpleImputer(strategy="median")),
        ("rf", RandomForestClassifier(
            n_estimators=400, max_depth=6, min_samples_leaf=1,
            class_weight="balanced", random_state=seed, n_jobs=1)),
    ])


def _score(row: dict, algo: str) -> float:
    """Return a score where higher is better for the comparison."""
    s = row["scores"].get(algo)
    if s is None or not np.isfinite(s):
        # Missing algorithm: worst possible for this task.
        vals = [v for v in row["scores"].values() if np.isfinite(v)]
        if not vals:
            return float("-inf")
        return float("-inf") if row["task"] == "classification" else float("inf")
    return float(s)


def _regret(row: dict, algo: str) -> tuple[float, float]:
    """Raw and normalized regret; lower is better for both tasks."""
    best = float(row["best_score"])
    chosen = _score(row, algo)
    if row["task"] == "classification":
        raw = best - chosen
        denom = max(abs(best), 1e-9)
    else:
        raw = chosen - best
        denom = max(abs(best), 1e-9)
    return float(raw), float(raw / denom)


def _topk(row: dict, model, X: pd.DataFrame, k: int = 3) -> list[str]:
    if not hasattr(model, "predict_proba"):
        return [str(model.predict(X)[0])]
    p = model.predict_proba(X)[0]
    order = np.argsort(p)[::-1][:k]
    return [str(model.classes_[i]) for i in order]


def _bootstrap_ci(values, seed: int = SEED, n_resamples: int = 2000,
                  alpha: float = 0.05) -> dict:
    """Percentile bootstrap CI for the mean over held-out datasets."""
    vals = np.asarray(list(values), dtype=float)
    vals = vals[np.isfinite(vals)]
    if vals.size == 0:
        return {"estimate": None, "low": None, "high": None}
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, vals.size, size=(n_resamples, vals.size))
    means = vals[idx].mean(axis=1)
    lo, hi = np.percentile(means, [100 * alpha / 2, 100 * (1 - alpha / 2)])
    return {"estimate": float(vals.mean()), "low": float(lo), "high": float(hi)}


def _bootstrap_block(df: pd.DataFrame, seed: int = SEED,
                     n_resamples: int = 2000, alpha: float = 0.05) -> dict:
    spec = {
        "top1_accuracy": df["top1_correct"].astype(float),
        "top3_accuracy": df["top3_correct"].astype(float),
        "mean_normalized_regret": df["normalized_regret"].astype(float),
        "top3_mean_normalized_regret": df["top3_normalized_regret"].astype(float),
        "global_best_top1_accuracy": (df["true_best"] == df["global_best"]).astype(float),
        "global_best_mean_normalized_regret": df["global_best_normalized_regret"].astype(float),
        "simple_rule_top1_accuracy": (df["true_best"] == df["simple_rule"]).astype(float),
        "simple_rule_mean_normalized_regret": df["simple_rule_normalized_regret"].astype(float),
        "random_mean_normalized_regret": df["random_normalized_regret"].astype(float),
    }
    return {
        "n_resamples": int(n_resamples),
        "confidence": float(1 - alpha),
        "seed": int(seed),
        "method": "percentile bootstrap over held-out datasets (mean statistic)",
        "metrics": {k: _bootstrap_ci(v, seed=seed, n_resamples=n_resamples, alpha=alpha)
                    for k, v in spec.items()},
    }


def _global_best(train: pd.DataFrame, task: str) -> str:
    algos = sorted({a for s in train["scores"] for a in s})
    if not algos:
        return SIMPLE_RULE[task]
    if task == "classification":
        means = {a: np.mean([_score(r, a) for _, r in train.iterrows()]) for a in algos}
        return max(means, key=means.get)
    means = {a: np.mean([_score(r, a) for _, r in train.iterrows()]) for a in algos}
    return min(means, key=means.get)


def _evaluate_task(rows: pd.DataFrame, task: str, seed: int = SEED) -> dict:
    subset = rows[rows["task"] == task].reset_index(drop=True)
    if len(subset) < 3:
        return {"task": task, "status": "insufficient", "n_datasets": int(len(subset))}
    per_dataset = []
    for i in range(len(subset)):
        test = subset.iloc[[i]]
        train = subset.drop(index=i)
        Xtr = train[META_FEATURE_NAMES]
        ytr = train["best_model"]
        Xte = test[META_FEATURE_NAMES]
        model = _model(seed)
        model.fit(Xtr, ytr)
        pred = str(model.predict(Xte)[0])
        top3 = _topk(test, model, Xte, 3)
        true_best = str(test.iloc[0]["best_model"])
        row_dict = test.iloc[0].to_dict()
        raw, norm = _regret(row_dict, pred)
        top3_regrets = [_regret(row_dict, a) for a in top3]
        raw3 = min(r[0] for r in top3_regrets)
        norm3 = min(r[1] for r in top3_regrets)
        gb = _global_best(train, task)
        raw_gb, norm_gb = _regret(test.iloc[0].to_dict(), gb)
        sr = SIMPLE_RULE[task]
        raw_sr, norm_sr = _regret(test.iloc[0].to_dict(), sr)
        rng = np.random.default_rng(seed + i)
        rand_algos = list(rng.choice(sorted(test.iloc[0]["scores"]), size=20, replace=True))
        rand_regrets = [_regret(test.iloc[0].to_dict(), a)[1] for a in rand_algos]
        per_dataset.append({
            "dataset_id": int(test.iloc[0]["dataset_id"]),
            "dataset_name": test.iloc[0]["dataset_name"],
            "true_best": true_best,
            "predicted": pred,
            "top3": top3,
            "top1_correct": bool(pred == true_best),
            "top3_correct": bool(true_best in top3),
            "regret": raw,
            "normalized_regret": norm,
            "top3_normalized_regret": norm3,
            "global_best": gb,
            "global_best_regret": raw_gb,
            "global_best_normalized_regret": norm_gb,
            "simple_rule": sr,
            "simple_rule_regret": raw_sr,
            "simple_rule_normalized_regret": norm_sr,
            "random_normalized_regret": float(np.mean(rand_regrets)),
        })
    df = pd.DataFrame(per_dataset)
    return {
        "task": task,
        "status": "ok",
        "n_datasets": int(len(df)),
        "top1_accuracy": float(df["top1_correct"].mean()),
        "top3_accuracy": float(df["top3_correct"].mean()),
        "mean_normalized_regret": float(df["normalized_regret"].mean()),
        "median_normalized_regret": float(df["normalized_regret"].median()),
        "top3_mean_normalized_regret": float(df["top3_normalized_regret"].mean()),
        "baselines": {
            "global_best_top1_accuracy": float((df["true_best"] == df["global_best"]).mean()),
            "global_best_mean_normalized_regret": float(df["global_best_normalized_regret"].mean()),
            "simple_rule_top1_accuracy": float((df["true_best"] == df["simple_rule"]).mean()),
            "simple_rule_mean_normalized_regret": float(df["simple_rule_normalized_regret"].mean()),
            "random_mean_normalized_regret": float(df["random_normalized_regret"].mean()),
            "oracle_mean_normalized_regret": 0.0,
        },
        "bootstrap": _bootstrap_block(df, seed),
        "per_dataset": per_dataset,
    }


def evaluate_selector(rows: pd.DataFrame, seed: int = SEED) -> dict:
    """Leave-one-dataset-out evaluation for task detection and algorithm choice."""
    # Task detection: only true-target rows (classification vs regression).
    task_rows = rows[rows["task"].isin(["classification", "regression"])].reset_index(drop=True)
    task_correct, task_per = 0, []
    for i in range(len(task_rows)):
        test = task_rows.iloc[[i]]
        train = task_rows.drop(index=i)
        model = _model(seed)
        model.fit(train[META_FEATURE_NAMES], train["task"])
        pred = str(model.predict(test[META_FEATURE_NAMES])[0])
        ok = pred == str(test.iloc[0]["task"])
        task_correct += int(ok)
        task_per.append({
            "dataset_id": int(test.iloc[0]["dataset_id"]),
            "dataset_name": test.iloc[0]["dataset_name"],
            "true_task": str(test.iloc[0]["task"]),
            "predicted_task": pred,
            "correct": bool(ok),
        })
    task_eval = {
        "n_datasets": int(len(task_rows)),
        "accuracy": float(task_correct / len(task_rows)) if len(task_rows) else None,
        "bootstrap": {
            "n_resamples": 2000,
            "confidence": 0.95,
            "seed": int(seed),
            "method": "percentile bootstrap over held-out datasets (mean statistic)",
            "metrics": {
                "accuracy": _bootstrap_ci(
                    [1.0 if r["correct"] else 0.0 for r in task_per], seed=seed)
            },
        },
        "per_dataset": task_per,
    }
    algo = {task: _evaluate_task(rows, task, seed)
            for task in ("classification", "regression")}
    for task, ev in algo.items():
        if ev.get("status") == "ok":
            learned = ev["mean_normalized_regret"]
            gb = ev["baselines"]["global_best_mean_normalized_regret"]
            sr = ev["baselines"]["simple_rule_mean_normalized_regret"]
            ev["model_beats_global_best"] = bool(learned < gb - 1e-12)
            ev["model_beats_simple_rule"] = bool(learned < sr - 1e-12)
            ev["selected_method"] = (
                "learned" if ev["model_beats_global_best"] and ev["model_beats_simple_rule"]
                else "baseline")
    return {"task_detection": task_eval, "algorithm_choice": algo,
            "n_datasets": int(len(rows)), "seed": seed}


def fit_bundle(rows: pd.DataFrame, evaluation: dict | None = None,
               seed: int = SEED) -> dict:
    task_model = _model(seed).fit(rows[META_FEATURE_NAMES], rows["task"])
    models = {}
    baselines = {}
    importances = {}
    for task in ("classification", "regression"):
        subset = rows[rows["task"] == task]
        if len(subset) == 0:
            continue
        m = _model(seed).fit(subset[META_FEATURE_NAMES], subset["best_model"])
        models[task] = m
        baselines[task] = {
            "global_best": _global_best(subset, task),
            "simple_rule": SIMPLE_RULE[task],
        }
        try:
            imp = m.named_steps["rf"].feature_importances_
            importances[task] = {k: float(v) for k, v in
                                 sorted(zip(META_FEATURE_NAMES, imp), key=lambda x: -x[1])}
        except Exception:
            importances[task] = {}
    return {
        "model_version": MODEL_VERSION,
        "feature_names": META_FEATURE_NAMES,
        "task_model": task_model,
        "models": models,
        "baselines": baselines,
        "feature_importances": importances,
        "evaluation": evaluation or {},
        "metadata": {
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "n_datasets": int(len(rows)),
            "n_classification": int((rows["task"] == "classification").sum()),
            "n_regression": int((rows["task"] == "regression").sum()),
            "seed": seed,
            "protocol": "leave-one-dataset-out; 3-fold algorithm labels on capped tables",
        },
    }


def recommend_algorithms(bundle: dict, features: dict, task: str,
                         top_k: int = 3) -> dict:
    """Return a ranked shortlist and whether the learned model is trusted."""
    if task not in ("classification", "regression"):
        return {"source": "rule", "task": task, "shortlist": [], "probabilities": {}}
    model = bundle.get("models", {}).get(task)
    baselines = bundle.get("baselines", {}).get(task, {})
    gb = baselines.get("global_best")
    sr = baselines.get("simple_rule")
    probs = {}
    if model is not None:
        X = pd.DataFrame([[features.get(k, np.nan) for k in bundle["feature_names"]]],
                         columns=bundle["feature_names"])
        p = model.predict_proba(X)[0]
        probs = {str(k): float(v) for k, v in zip(model.classes_, p)}
    ev = (bundle.get("evaluation") or {}).get("algorithm_choice", {}).get(task, {})
    source = ev.get("selected_method", "baseline")
    if source == "learned" and probs:
        shortlist = [k for k, _ in sorted(probs.items(), key=lambda kv: -kv[1])[:top_k]]
    else:
        # Keep the simpler method when the learned selector did not beat it.
        candidates = [gb, sr] + [k for k, _ in sorted(probs.items(), key=lambda kv: -kv[1])]
        shortlist = []
        for k in candidates:
            if k and k not in shortlist:
                shortlist.append(k)
            if len(shortlist) >= top_k:
                break
    return {
        "source": source,
        "task": task,
        "shortlist": shortlist,
        "probabilities": probs,
        "global_best": gb,
        "simple_rule": sr,
        "evidence": {
            "top1_accuracy": ev.get("top1_accuracy"),
            "top3_accuracy": ev.get("top3_accuracy"),
            "mean_normalized_regret": ev.get("mean_normalized_regret"),
            "global_best_mean_normalized_regret": ev.get("baselines", {}).get("global_best_mean_normalized_regret"),
            "n_datasets": ev.get("n_datasets"),
            "top1_accuracy_ci": (ev.get("bootstrap") or {}).get("metrics", {}).get("top1_accuracy"),
            "mean_normalized_regret_ci": (ev.get("bootstrap") or {}).get("metrics", {}).get("mean_normalized_regret"),
        },
    }


def save_bundle(bundle: dict, path: str | Path) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, path)


def load_bundle(path: str | Path) -> dict:
    return joblib.load(path)
