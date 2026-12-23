"""Quick, real evaluation used by the upload flow.

This is deliberately a *confirmation* step, not a second full benchmark:
a small shortlist proposed by the selector is ranked on a training portion,
then the selected model is evaluated on a locked holdout when the table is
large enough.  Every returned number is computed here from the uploaded data.
The protocol, caps, preprocessing operations and limitations are returned with
the result so the dashboard can state them honestly.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from sklearn.base import clone
from .evaluation import supervised_partition
from sklearn.cluster import AgglomerativeClustering, DBSCAN, KMeans
from sklearn.decomposition import PCA
from sklearn.inspection import permutation_importance
from sklearn.metrics import (
    accuracy_score, adjusted_rand_score, balanced_accuracy_score,
    calinski_harabasz_score, classification_report, confusion_matrix,
    davies_bouldin_score, f1_score, mean_absolute_error, mean_squared_error,
    r2_score, roc_auc_score, roc_curve, silhouette_samples, silhouette_score,
)
from sklearn.model_selection import (
    KFold, StratifiedKFold, cross_val_predict, cross_validate, train_test_split,
)
from sklearn.pipeline import Pipeline

from .meta_collection import (
    classification_pool, make_pipeline_for_model, prepare_table,
    regression_pool,
)
from .meta_features import extract_meta_features
from .meta_model import recommend_algorithms
from .preprocessing import (
    FoldSafeBinnedTarget, build_user_preprocessor, prepare_clustering_table,
    prepare_user_table,
)
from .registry import classification_specs, regression_specs
from .validation import validate_configuration

SEED = 42
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)


def _label(key: str) -> str:
    specs = classification_specs() if key in classification_specs() else regression_specs()
    return specs.get(key, {}).get("label", key)


def _metric_stats(res: dict, keys: list[str]) -> dict:
    out = {}
    for k in keys:
        vals = np.asarray(res[f"test_{k}"], dtype=float)
        finite = vals[np.isfinite(vals)]
        out[k] = {
            "mean": float(finite.mean()) if finite.size else float("nan"),
            "std": float(finite.std()) if finite.size else float("nan"),
            "per_fold": [float(v) for v in vals],
        }
    return out


def _percentile_ci(values, alpha: float = 0.05) -> dict | None:
    vals = np.asarray(values, dtype=float)
    vals = vals[np.isfinite(vals)]
    if vals.size == 0:
        return None
    lo, hi = np.percentile(vals, [100 * alpha / 2, 100 * (1 - alpha / 2)])
    return {"low": float(lo), "high": float(hi), "n": int(vals.size)}


def _bootstrap_supervised_ci(y_true, y_pred, y_proba, task: str,
                             seed: int = SEED, n_resamples: int = 1000,
                             alpha: float = 0.05, method: str | None = None) -> dict:
    """Percentile bootstrap over predictions from one fixed evaluation set.

    This quantifies sampling variability of the measured confirmation metric;
    it does not remove the need for a locked external benchmark.
    """
    rng = np.random.default_rng(seed)
    n = len(y_true)
    if n == 0:
        return {"n_resamples": 0, "confidence": 0.95, "seed": int(seed),
                "method": method or "unavailable", "metrics": {}}
    samples: dict[str, list[float]] = {}
    if task == "classification":
        names = ["accuracy", "f1_macro", "balanced_accuracy"]
        if y_proba is not None:
            names.append("roc_auc")
        samples = {k: [] for k in names}
        for _ in range(n_resamples):
            idx = rng.integers(0, n, n)
            yt, yp = y_true[idx], y_pred[idx]
            samples["accuracy"].append(float(accuracy_score(yt, yp)))
            samples["f1_macro"].append(float(f1_score(yt, yp, average="macro", zero_division=0)))
            samples["balanced_accuracy"].append(float(balanced_accuracy_score(yt, yp)))
            if y_proba is not None:
                proba = np.asarray(y_proba)
                if proba.ndim == 1 and len(np.unique(yt)) == 2:
                    try:
                        samples["roc_auc"].append(float(roc_auc_score(yt, proba[idx])))
                    except Exception:
                        pass
                elif proba.ndim == 2:
                    try:
                        samples["roc_auc"].append(float(roc_auc_score(
                            yt, proba[idx], multi_class="ovr", average="macro")))
                    except Exception:
                        pass
    else:
        samples = {"rmse": [], "mae": [], "r2": []}
        for _ in range(n_resamples):
            idx = rng.integers(0, n, n)
            yt, yp = y_true[idx], y_pred[idx]
            samples["rmse"].append(float(np.sqrt(mean_squared_error(yt, yp))))
            samples["mae"].append(float(mean_absolute_error(yt, yp)))
            if len(yt) > 1 and np.var(yt) > 0:
                samples["r2"].append(float(r2_score(yt, yp)))
    return {
        "n_resamples": int(n_resamples),
        "confidence": float(1 - alpha),
        "seed": int(seed),
        "method": method or "percentile bootstrap over evaluation predictions",
        "metrics": {k: ci for k, v in samples.items()
                    if (ci := _percentile_ci(v, alpha)) is not None},
    }


def _bootstrap_silhouette_ci(X: np.ndarray, labels: np.ndarray,
                             seed: int = SEED, n_resamples: int = 1000,
                             alpha: float = 0.05) -> dict:
    mask = labels != -1
    values = labels[mask] if mask.sum() >= 2 else labels
    data = X[mask] if mask.sum() >= 2 else X
    try:
        vals = silhouette_samples(data, values)
    except Exception:
        return {"n_resamples": 0, "confidence": 0.95, "seed": int(seed),
                "method": "unavailable", "metrics": {}}
    rng = np.random.default_rng(seed)
    boot = [float(np.mean(rng.choice(vals, size=len(vals), replace=True)))
            for _ in range(n_resamples)]
    ci = _percentile_ci(boot, alpha)
    return {
        "n_resamples": int(n_resamples),
        "confidence": float(1 - alpha),
        "seed": int(seed),
        "method": "percentile bootstrap over per-sample silhouette values (selection-biased)",
        "metrics": {"silhouette": ci} if ci is not None else {},
    }


def _user_pipeline(model_key: str, task: str, df: pd.DataFrame, target: str) -> Pipeline:
    specs = classification_specs() if task == "classification" else regression_specs()
    est = specs[model_key]["build"]()
    if model_key == "mlp":
        try:
            est.set_params(model__max_iter=400)
        except Exception:
            pass
    return Pipeline([("encode", build_user_preprocessor(df, target)), ("model", est)])


def _feature_importance(pipe, X, y, task: str, seed: int) -> list[dict]:
    try:
        scoring = "f1_macro" if task == "classification" else "neg_root_mean_squared_error"
        r = permutation_importance(pipe, X, y, scoring=scoring, n_repeats=5,
                                   random_state=seed, n_jobs=1)
        rows = [{"feature": str(c), "importance": float(m), "std": float(s)}
                for c, m, s in zip(X.columns, r.importances_mean, r.importances_std)]
        rows.sort(key=lambda d: -d["importance"])
        return rows[:15]
    except Exception:
        return []


def _roc_payload(y_true, proba, classes: list[str]) -> dict | None:
    """ROC curve only for binary problems; multiclass returns AUC only."""
    try:
        arr = np.asarray(proba)
        uniq = np.unique(y_true)
        if len(uniq) != 2:
            return None
        if arr.ndim == 2:
            arr = arr[:, 1]
        fpr, tpr, _ = roc_curve(y_true, arr)
        if len(fpr) > 120:
            idx = np.linspace(0, len(fpr) - 1, 120).astype(int)
            fpr, tpr = fpr[idx], tpr[idx]
        return {
            "kind": "roc",
            "auc": float(roc_auc_score(y_true, arr)),
            "fpr": [float(v) for v in fpr],
            "tpr": [float(v) for v in tpr],
            "classes": classes,
        }
    except Exception:
        return None


def _class_imbalance_warning(y: np.ndarray) -> dict | None:
    counts = pd.Series(y).value_counts()
    if len(counts) < 2:
        return None
    ratio = float(counts.min() / counts.max())
    if ratio < 0.25:
        return {"code": "class_imbalance",
                "message": f"Class imbalance detected (smallest/largest class ratio {ratio:.2f}); "
                           "accuracy can look high while minority classes are poorly predicted."}
    return None


def _discretized_scorers() -> dict:
    """Scorers that compare predictions with fold-specific binned targets."""
    def wrap(metric):
        def scorer(estimator, X, y_true):
            try:
                yb = estimator.transform(y_true)
                yp = estimator.predict(X)
                return float(metric(yb, yp))
            except Exception:
                return float("nan")
        return scorer

    return {
        "f1_macro": wrap(lambda a, b: f1_score(a, b, average="macro", zero_division=0)),
        "accuracy": wrap(lambda a, b: accuracy_score(a, b)),
        "balanced_accuracy": wrap(lambda a, b: balanced_accuracy_score(a, b)),
    }


def quick_supervised(df: pd.DataFrame, target: str, task: str,
                     candidates: list[str], seed: int = SEED,
                     max_rows: int = 4000, max_features: int = 60,
                     folds: int = 3, discretize: bool = False,
                     n_bins: int = 4, recommendation_factory=None) -> dict:
    prep_task = "regression" if (task == "classification" and discretize) else task
    training_raw, holdout_raw, n_splits, row_operations = supervised_partition(
        df, target, task, discretize=discretize, n_bins=n_bins,
        max_rows=max_rows, folds=folds, seed=seed)
    training, info, operations = prepare_user_table(
        training_raw, target, prep_task, max_rows=max_rows,
        max_features=max_features, seed=seed)
    operations = row_operations + operations
    # Feature screening uses training only. The untouched holdout is aligned
    # to that schema; imputation/scaling/encoding are still fitted within CV.
    holdout = holdout_raw.loc[:, training.columns]
    prepared = pd.concat([training, holdout], ignore_index=True)
    recommendation = recommendation_factory(training) if recommendation_factory else None
    if recommendation is not None:
        candidates = recommendation["shortlist"]
    X = prepared.drop(columns=[target])
    y_raw = prepared[target]
    warnings_out: list[dict] = []
    discretized_labels: list[str] | None = None

    if task == "classification":
        if discretize:
            y = pd.to_numeric(y_raw, errors="coerce")
            mask = y.notna().to_numpy()
            X, y = X[mask], y[mask].to_numpy(dtype=float)
            if len(y) < 20 or np.unique(y).size < n_bins:
                raise ValueError("Not enough continuous target values for discretized classification")
            if n_splits < 2:
                raise ValueError("Not enough rows for discretized classification CV")
            cv = KFold(n_splits=n_splits, shuffle=True, random_state=seed)
            scoring = _discretized_scorers()
            warnings_out.append({
                "code": "target_discretized",
                "message": f"The continuous target was converted into {n_bins} quantile bins. "
                           "Reported classes are bins; this is not the original numeric prediction problem.",
            })
        else:
            codes, uniques = pd.factorize(y_raw)
            counts = np.bincount(codes)
            if n_splits < 2:
                raise ValueError("Each class needs at least 2 rows for quick CV")
            cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=seed)
            scoring = {"f1_macro": "f1_macro", "accuracy": "accuracy",
                       "balanced_accuracy": "balanced_accuracy"}
            y = codes
            if len(uniques) > 20:
                warnings_out.append({
                    "code": "many_classes",
                    "message": f"{len(uniques)} classes detected; per-class metrics may be unstable.",
                })
            imb = _class_imbalance_warning(np.asarray(y))
            if imb:
                warnings_out.append(imb)
    else:
        y = pd.to_numeric(y_raw, errors="coerce")
        mask = y.notna().to_numpy()
        X, y = X[mask], y[mask].to_numpy(dtype=float)
        if len(y) < 20 or np.unique(y).size < 2:
            raise ValueError("Not enough numeric target values for regression")
        if n_splits < 2:
            raise ValueError("Not enough rows for regression quick CV")
        cv = KFold(n_splits=n_splits, shuffle=True, random_state=seed)
        scoring = {"rmse": "neg_root_mean_squared_error",
                   "mae": "neg_mean_absolute_error", "r2": "r2"}
        if np.unique(y).size == 2 and set(np.unique(y)).issubset({0.0, 1.0}):
            warnings_out.append({
                "code": "binary_target_regression",
                "message": "The target is binary (0/1). Regression metrics describe a 0–1 scale and "
                           "are easy to misread; classification is usually more appropriate.",
            })

    # Locked holdout when there are enough rows; otherwise CV-only is clearly marked.
    use_holdout = len(holdout) > 0
    X_train, y_train = X.iloc[:len(training)], y[:len(training)]
    X_eval, y_eval = (X.iloc[len(training):], y[len(training):]) if use_holdout else (X, y)

    pool = classification_pool() if task == "classification" else regression_pool()
    candidates = [c for c in dict.fromkeys(candidates) if c in pool]
    if not candidates:
        candidates = pool[:3]

    ranking, fitted = [], {}
    for key in candidates:
        try:
            base = _user_pipeline(key, task, prepared, target)
            pipe = (FoldSafeBinnedTarget(estimator=base, n_bins=n_bins)
                    if (task == "classification" and discretize) else base)
            res = cross_validate(pipe, X_train, y_train, cv=cv, scoring=scoring,
                                 error_score=np.nan, n_jobs=1)
            stats = _metric_stats(res, list(scoring))
            primary_key = "f1_macro" if task == "classification" else "rmse"
            if not np.isfinite(stats[primary_key]["mean"]):
                raise ValueError("cross-validation produced no finite scores for this candidate")
            rec = {"model": key, "label": _label(key), "status": "ok", **stats}
            if task == "classification":
                rec["primary"] = stats["f1_macro"]["mean"]
                rec["primary_metric"] = "f1_macro"
            else:
                rec["rmse"]["mean"] = float(-stats["rmse"]["mean"])
                rec["mae"]["mean"] = float(-stats["mae"]["mean"])
                rec["rmse"]["per_fold"] = [float(-v) for v in stats["rmse"]["per_fold"]]
                rec["mae"]["per_fold"] = [float(-v) for v in stats["mae"]["per_fold"]]
                rec["primary"] = rec["rmse"]["mean"]
                rec["primary_metric"] = "rmse"
            ranking.append(rec)
            fitted[key] = pipe
        except Exception as exc:
            ranking.append({"model": key, "label": _label(key), "status": "failed",
                            "error": f"{type(exc).__name__}: {exc}"})

    ok = [r for r in ranking if r["status"] == "ok"]
    if not ok:
        raise RuntimeError("All quick-CV candidates failed")
    if task == "classification":
        ok.sort(key=lambda r: (-r["primary"], -r["accuracy"]["mean"], r["model"]))
    else:
        ok.sort(key=lambda r: (r["primary"], r["mae"]["mean"], r["model"]))
    winner = ok[0]
    winner_key = winner["model"]
    pipe = fitted[winner_key]
    runner_up = ok[1] if len(ok) > 1 else None
    gap = None
    if runner_up is not None:
        gap = float(abs(winner["primary"] - runner_up["primary"]))

    oof_proba = None
    oof_truth = None
    if use_holdout:
        pipe.fit(X_train, y_train)
        pred = pipe.predict(X_eval)
        eval_method = "locked_holdout"
        eval_note = ("Candidates were ranked by cross-validation on the training portion; "
                     "the winner was refit on that portion and scored once on a held-out 20%.")
    else:
        if task == "classification" and discretize:
            pred = np.empty(len(y), dtype=int)
            oof_truth = np.empty(len(y), dtype=int)
            for train_idx, test_idx in cv.split(X, y):
                fold_pipe = clone(pipe).fit(X.iloc[train_idx], y[train_idx])
                pred[test_idx] = fold_pipe.predict(X.iloc[test_idx])
                oof_truth[test_idx] = fold_pipe.transform(y[test_idx])
        else:
            pred = cross_val_predict(pipe, X, y, cv=cv, n_jobs=1)
            if task == "classification" and hasattr(pipe, "predict_proba"):
                try:
                    oof_proba = cross_val_predict(pipe, X, y, cv=cv, method="predict_proba", n_jobs=1)
                except (ValueError, AttributeError):
                    pass
        eval_method = "cross_validation_only"
        eval_note = ("The table is small, so the winner was scored by cross-validation on the same "
                     "rows used for ranking. Treat the score as exploratory and selection-biased.")
        warnings_out.append({
            "code": "selection_bias_cv_only",
            "message": "Too few rows for a locked holdout; the reported score is selection-biased "
                       "because the same folds ranked and evaluated the winner.",
        })

    plots: dict = {}
    metrics: dict = {}
    y_proba = None
    if task == "classification":
        if discretize:
            if use_holdout:
                y_true_metric = pipe.transform(y_eval)
            else:
                y_true_metric = oof_truth
            classes = [str(i) for i in range(n_bins)]
            if hasattr(pipe, "bin_labels") and getattr(pipe, "bin_labels")() and use_holdout:
                discretized_labels = pipe.bin_labels()
                classes = discretized_labels
        else:
            y_true_metric = np.asarray(y_eval)
            classes = [str(u) for u in uniques]
        labels = sorted(set(int(v) for v in np.concatenate([y_true_metric, np.asarray(pred)])))
        cm = confusion_matrix(y_true_metric, pred, labels=labels)
        report = classification_report(
            y_true_metric, pred, labels=labels,
            target_names=[classes[i] if i < len(classes) else str(i) for i in labels],
            output_dict=True, zero_division=0)
        metrics = {
            "accuracy": float(accuracy_score(y_true_metric, pred)),
            "f1_macro": float(f1_score(y_true_metric, pred, average="macro", zero_division=0)),
            "balanced_accuracy": float(balanced_accuracy_score(y_true_metric, pred)),
            "classes": [classes[i] if i < len(classes) else str(i) for i in labels],
            "confusion_matrix": cm.tolist(),
            "per_class": {k: v for k, v in report.items()
                          if k not in ("accuracy", "macro avg", "weighted avg")},
            "n_evaluated": int(len(y_eval)),
        }
        plots = {
            "kind": "confusion_matrix",
            "classes": [classes[i] if i < len(classes) else str(i) for i in labels],
            "matrix": cm.tolist(),
        }
        try:
            proba = pipe.predict_proba(X_eval) if use_holdout else oof_proba
            if proba is None:
                raise ValueError("Aligned out-of-fold probabilities unavailable")
            if len(labels) == 2 and proba.shape[1] >= 2:
                y_proba = proba[:, 1]
                roc = _roc_payload(y_true_metric, y_proba, metrics["classes"])
                if roc:
                    metrics["roc_auc"] = roc["auc"]
                    plots = {**plots, "roc": roc}
            elif proba.shape[1] > 2:
                y_proba = proba
                try:
                    metrics["roc_auc"] = float(roc_auc_score(
                        y_true_metric, proba, multi_class="ovr", average="macro"))
                    plots = {**plots, "roc_note": {
                        "kind": "roc_unavailable",
                        "message": "Multiclass ROC-AUC is reported as a macro one-vs-rest number; "
                                   "a single two-class ROC curve is not drawn.",
                    }}
                except Exception:
                    pass
        except Exception:
            warnings_out.append({
                "code": "no_probabilities",
                "message": "Valid evaluation-aligned probabilities are unavailable for this model/protocol, so ROC/AUC is unavailable.",
            })
        if discretized_labels:
            metrics["discretization_bins"] = discretized_labels
    else:
        y_true_metric = np.asarray(y_eval)
        rmse = float(np.sqrt(mean_squared_error(y_eval, pred)))
        mae = float(mean_absolute_error(y_eval, pred))
        r2 = float(r2_score(y_eval, pred)) if len(y_eval) > 1 else float("nan")
        metrics = {"rmse": rmse, "mae": mae, "r2": r2, "n_evaluated": int(len(y_eval))}
        idx = np.arange(len(y_eval))
        if len(idx) > 250:
            idx = np.random.default_rng(seed).choice(idx, 250, replace=False)
        residuals = np.asarray(y_eval, dtype=float) - np.asarray(pred, dtype=float)
        plots = {
            "predicted_vs_actual": {
                "kind": "predicted_vs_actual",
                "points": [{"actual": float(y_eval[i]), "predicted": float(pred[i])}
                           for i in sorted(idx)],
            },
            "residuals": {
                "kind": "residuals",
                "points": [{"predicted": float(pred[i]), "residual": float(residuals[i])}
                           for i in sorted(idx)],
                "summary": {
                    "mean": float(np.mean(residuals)),
                    "std": float(np.std(residuals)),
                    "min": float(np.min(residuals)),
                    "max": float(np.max(residuals)),
                    "skew": float(pd.Series(residuals).skew()) if len(residuals) > 2 else 0.0,
                },
            },
        }

    importance = _feature_importance(pipe, X_eval, y_true_metric, task, seed) if use_holdout else []
    if not importance:
        warnings_out.append({
            "code": "importance_unavailable",
            "message": "Permutation importance requires a fitted winner and a separate evaluation set; it is unavailable for this model/protocol.",
        })

    ci = _bootstrap_supervised_ci(
        np.asarray(y_true_metric), np.asarray(pred), y_proba, task, seed=seed,
        method=("percentile bootstrap over locked-holdout predictions" if use_holdout
                else "percentile bootstrap over cross-validated predictions (selection-biased)"))

    rationale = {
        "winner": winner_key,
        "winner_label": _label(winner_key),
        "primary_metric": winner.get("primary_metric"),
        "primary_value": float(winner["primary"]),
        "runner_up": runner_up["model"] if runner_up else None,
        "runner_up_value": float(runner_up["primary"]) if runner_up else None,
        "gap": gap,
        "evaluation": eval_method,
        "why": (
            f"{_label(winner_key)} had the best training-fold "
            f"{'F1-macro' if task == 'classification' else 'RMSE'} "
            f"({winner['primary']:.4f}) among the candidate shortlist. "
            + (f"The margin over the runner-up was {gap:.4f}. " if gap is not None else "")
            + eval_note
        ),
    }
    rationale["why_by_language"] = {
        "en": rationale["why"],
        "ar": (
            f"كانت خوارزمية {_label(winner_key)} الأفضل بين المرشحين بقيمة "
            f"{'F1-macro' if task == 'classification' else 'RMSE'} ({winner['primary']:.4f}) "
            f"وفق طيّات التدريب. "
            + (f"الفارق عن الوصيف {gap:.4f}. " if gap is not None else "")
            + ("أعيد تدريبها على جزء التدريب وقُيّمت مرة واحدة على 20% محجوزة." if use_holdout
               else "قُيّمت بالتحقق المتقاطع على الصفوف نفسها المستخدمة للترتيب، لذا النتيجة متحيزة للاختيار.")
        ),
    }

    return {
        "task": task,
        "target": target,
        "ranking": ranking,
        "winner": winner,
        "metrics": metrics,
        "plots": plots,
        "feature_importance": importance,
        "selection_rationale": rationale,
        "warnings": warnings_out,
        "operations": operations,
        "confidence_intervals": ci,
        "shortlist_recommendation": recommendation,
        "protocol": {
            "strategy": ("stratified k-fold" if task == "classification" and not discretize
                         else "k-fold"),
            "folds": int(n_splits),
            "rows_used": int(len(prepared)),
            "features_used": int(len(X.columns)),
            "feature_selection_scope": "training_only" if use_holdout else "all_cv_rows_selection_biased",
            "row_cap": max_rows,
            "feature_cap": max_features,
            "evaluation": eval_method,
            "holdout_rows": int(len(y_eval)) if use_holdout else 0,
            "train_rows": int(len(X_train)),
            "shortlist_scope": "training_only" if use_holdout else "all_cv_rows_selection_biased",
            "discretization_truth": "fold_local" if discretize and not use_holdout else None,
            "selection_bias": not use_holdout,
            "discretized": bool(task == "classification" and discretize),
            "prepared_info": info,
            "operations": operations,
            "note": eval_note,
        },
    }


def _cluster_metrics(X: np.ndarray, labels: np.ndarray) -> dict | None:
    unique = set(int(v) for v in labels)
    n_clusters = len(unique - {-1})
    if n_clusters < 2 or n_clusters == len(labels):
        return None
    mask = labels != -1
    data, used = (X[mask], labels[mask]) if mask.sum() >= 2 else (X, labels)
    if len(set(int(v) for v in used)) < 2 or len(used) <= len(set(int(v) for v in used)):
        return None
    sil = float(silhouette_score(data, used))
    sil_all = None
    if mask.sum() < len(labels):
        try:
            sil_all = float(silhouette_score(X, labels))
        except Exception:
            sil_all = None
    return {
        "silhouette": sil,
        "silhouette_all": sil_all,
        "davies_bouldin": float(davies_bouldin_score(data, used)),
        "calinski_harabasz": float(calinski_harabasz_score(data, used)),
        "n_clusters": int(n_clusters),
        "noise_ratio": float(np.mean(labels == -1)) if -1 in labels else 0.0,
        "cluster_sizes": {str(int(k)): int(v) for k, v in
                          zip(*np.unique(labels, return_counts=True))},
    }


def quick_clustering(df: pd.DataFrame, seed: int = SEED, max_rows: int = 4000,
                     max_features: int = 30) -> dict:
    X, feature_names, info, operations = prepare_clustering_table(
        df, max_rows=max_rows, max_features=max_features, seed=seed)
    n = len(X)
    if n < 10:
        raise ValueError("At least 10 rows are needed for clustering")

    warnings_out: list[dict] = []
    dropped = [op for op in operations if op.get("action") == "drop_columns"]
    if dropped:
        warnings_out.append({
            "code": "clustering_dropped_columns",
            "message": "Some columns were excluded from clustering; see the preprocessing operations.",
        })
    if info.get("used_n_cols", 0) < info.get("original_n_cols", 0):
        warnings_out.append({
            "code": "clustering_categorical_encoding",
            "message": "Categorical features are one-hot encoded for distance-based clustering; "
                       "the feature space is therefore not the raw column space.",
        })

    ranking = []
    sweep = []
    for k in range(2, min(10, n - 1) + 1):
        try:
            km = KMeans(k, init="k-means++", n_init=10, random_state=seed)
            lab = km.fit_predict(X)
            m = _cluster_metrics(X, lab)
            if m:
                sweep.append({"k": int(k), "inertia": float(km.inertia_),
                              "silhouette": float(m["silhouette"])})
                ranking.append({"model": "kmeans", "label": "K-Means",
                                "params": {"n_clusters": k}, **m,
                                "primary": m["silhouette"], "status": "ok"})
        except Exception:
            pass
    for linkage in ("ward", "average", "complete"):
        for k in range(2, min(6, n - 1) + 1):
            try:
                lab = AgglomerativeClustering(n_clusters=k, linkage=linkage).fit_predict(X)
                m = _cluster_metrics(X, lab)
                if m:
                    ranking.append({"model": "agglomerative",
                                    "label": "Hierarchical (Agglomerative)",
                                    "params": {"n_clusters": k, "linkage": linkage},
                                    **m, "primary": m["silhouette"], "status": "ok"})
            except Exception:
                pass
    for eps in np.round(np.arange(0.2, 2.05, 0.2), 2):
        for ms in (3, 5, 10):
            try:
                lab = DBSCAN(eps=float(eps), min_samples=ms).fit_predict(X)
                m = _cluster_metrics(X, lab)
                if m and m["noise_ratio"] < 0.5:
                    ranking.append({"model": "dbscan", "label": "DBSCAN",
                                    "params": {"eps": float(eps), "min_samples": ms},
                                    **m, "primary": m["silhouette"], "status": "ok"})
            except Exception:
                pass

    if not ranking:
        raise RuntimeError("No valid clustering configuration was found")
    ranking.sort(key=lambda r: (-r["primary"], r["model"]))
    winner = ranking[0]
    if winner["model"] == "kmeans":
        labels = KMeans(winner["params"]["n_clusters"], init="k-means++",
                        n_init=10, random_state=seed).fit_predict(X)
    elif winner["model"] == "agglomerative":
        labels = AgglomerativeClustering(
            n_clusters=winner["params"]["n_clusters"],
            linkage=winner["params"]["linkage"]).fit_predict(X)
    else:
        labels = DBSCAN(eps=winner["params"]["eps"],
                        min_samples=winner["params"]["min_samples"]).fit_predict(X)

    n_components = min(2, X.shape[0], X.shape[1])
    pca = PCA(n_components=n_components, random_state=seed).fit(X)
    points_2d = pca.transform(X)
    idx = np.arange(len(X))
    if len(idx) > 500:
        idx = np.random.default_rng(seed).choice(idx, 500, replace=False)
    points = [{"x": float(points_2d[i, 0]), **({"y": float(points_2d[i, 1])} if n_components == 2 else {}),
               "cluster": int(labels[i])} for i in sorted(idx)]

    stability = None
    if winner["model"] == "kmeans":
        aris = []
        for s in range(5):
            try:
                other = KMeans(winner["params"]["n_clusters"], init="k-means++",
                               n_init=10, random_state=seed + s + 1).fit_predict(X)
                aris.append(float(adjusted_rand_score(labels, other)))
            except Exception:
                pass
        if aris:
            stability = {"metric": "adjusted_rand_index", "method": "repeated_seeds_same_data", "mean": float(np.mean(aris)),
                         "min": float(np.min(aris)), "runs": len(aris)}
    if stability is None:
        stability = {"metric": "not_estimated", "method": "not_estimated", "mean": None, "min": None, "runs": 0}

    # Cluster profiles on the strongest encoded features.
    try:
        variances = np.var(X, axis=0)
        top = np.argsort(-variances)[:8]
        profiles = {}
        for cl in sorted(set(int(v) for v in labels)):
            mask = labels == cl
            profiles[str(cl)] = {
                str(feature_names[j]): float(np.mean(X[mask, j])) for j in top
            }
    except Exception:
        profiles = {}

    try:
        ci = _bootstrap_silhouette_ci(X, labels, seed=seed)
    except Exception:
        ci = {"n_resamples": 0, "confidence": 0.95, "seed": int(seed),
              "method": "unavailable", "metrics": {}}

    warnings_out.append({
        "code": "clustering_selection_bias",
        "message": "The clustering configuration was selected by maximum silhouette and then "
                   "reported on the same data. Internal indices are exploratory, not unbiased "
                   "estimates of cluster quality.",
    })
    if winner.get("noise_ratio", 0) > 0:
        warnings_out.append({
            "code": "clustering_noise",
            "message": f"{winner['noise_ratio']:.1%} of rows are labelled noise; silhouette is "
                       "computed on non-noise rows and reported separately where available.",
        })

    return {
        "task": "clustering",
        "target": None,
        "ranking": ranking,
        "winner": winner,
        "metrics": {k: winner[k] for k in
                    ("silhouette", "silhouette_all", "davies_bouldin",
                     "calinski_harabasz", "n_clusters", "noise_ratio",
                     "cluster_sizes")},
        "plots": {
            "pca_clusters": {"kind": "pca_clusters", "points": points,
                              "n_components": n_components,
                             "explained_variance": [float(v) for v in pca.explained_variance_ratio_]},
            "sweep": {"kind": "cluster_sweep", "kmeans": sweep},
        },
        "cluster_profiles": profiles,
        "stability": stability,
        "warnings": warnings_out,
        "operations": operations,
        "confidence_intervals": ci,
        "protocol": {
            "strategy": "internal validity on scaled/encoded data; no labels used",
            "rows_used": int(len(X)),
            "features_used": int(len(feature_names)),
            "row_cap": max_rows,
            "feature_cap": max_features,
            "evaluation": "same_data_internal_indices",
            "selection_bias": True,
            "prepared_info": info,
            "operations": operations,
            "note": "Unsupervised mode selected explicitly; no target column is used. "
                    "Silhouette was also used to choose the configuration.",
        },
    }


def _explain(result: dict, guess: dict, language: str = "en") -> str:
    task = result["task"]
    winner = result["winner"]
    m = result["metrics"]
    user_selected = guess.get("rule") in ("user_selected", "user_override")
    rationale = result.get("selection_rationale") or {}
    evaluation = (result.get("protocol") or {}).get("evaluation")
    if language == "ar":
        task_ar = {"classification": "تصنيف", "regression": "انحدار",
                   "clustering": "تجميع"}.get(task, task)
        if task == "clustering":
            return (f"اخترت وضع التجميع غير الموجّه. أفضل نتيجة كانت {winner['label']} "
                    f"بقيمة Silhouette = {m['silhouette']:.3f} وعدد المجموعات = {m['n_clusters']}. "
                    "اختير هذا الإعداد بأعلى Silhouette ثم قيس على البيانات نفسها، لذا النتيجة استكشافية وليست حقيقة مؤكدة.")
        target = result["target"]
        lead = f"اخترت مهمة {task_ar} مع العمود الهدف «{target}». "
        if task == "classification":
            roc = f" و AUC = {m['roc_auc']:.3f}" if m.get("roc_auc") is not None else ""
            return (lead + f"أفضل خوارزمية هي {winner['label']} بـ F1 = {m['f1_macro']:.3f} "
                    f"ودقة = {m['accuracy']:.3f}{roc}. " +
                    ("قُيّمت مرة واحدة على مجموعة Holdout مقفلة. " if evaluation == "locked_holdout"
                     else "قُيّمت بالتحقق المتقاطع على الصفوف نفسها المستخدمة في الترتيب، لذا الرقم متحيز للاختيار. ") +
                    "هذه أرقام مقاسة على بياناتك وليست ضماناً للأداء المستقبلي.")
        return (lead + f"أفضل خوارزمية هي {winner['label']} بـ RMSE = {m['rmse']:.3f} "
                f"و MAE = {m['mae']:.3f} و R² = {m['r2']:.3f}. " +
                ("قُيّمت مرة واحدة على مجموعة Holdout مقفلة. " if evaluation == "locked_holdout"
                 else "قُيّمت بالتحقق المتقاطع على الصفوف نفسها المستخدمة في الترتيب، لذا الرقم متحيز للاختيار. ") +
                "هذه أرقام مقاسة على بياناتك وليست ضماناً للأداء المستقبلي.")
    if task == "clustering":
        return (f"Unsupervised clustering was selected explicitly by the user. "
                f"{winner['label']} gave the best silhouette ({m['silhouette']:.3f}) "
                f"with {m['n_clusters']} clusters. The configuration was selected by silhouette "
                "and then measured on the same data, so this is exploratory structure, not a verified truth.")
    target = result["target"]
    lead = f"Supervised {task} was selected by the user with target '{target}'. "
    if task == "classification":
        roc = f" and AUC {m['roc_auc']:.3f}" if m.get("roc_auc") is not None else ""
        return (lead + f"{winner['label']} won the candidate comparison with "
                f"F1-macro {m['f1_macro']:.3f} and accuracy {m['accuracy']:.3f}{roc}. " +
                ("The winner was evaluated once on a locked 20% holdout. " if evaluation == "locked_holdout"
                 else "The winner was evaluated by cross-validation on the same rows used for ranking, so the score is selection-biased. ") +
                "These are measured on your data, not a guarantee of future performance.")
    return (lead + f"{winner['label']} won the candidate comparison with "
            f"RMSE {m['rmse']:.3f}, MAE {m['mae']:.3f} and R² {m['r2']:.3f}. " +
            ("The winner was evaluated once on a locked 20% holdout. " if evaluation == "locked_holdout"
             else "The winner was evaluated by cross-validation on the same rows used for ranking, so the score is selection-biased. ") +
            "These are measured on your data, not a guarantee of future performance.")


def _profile(df: pd.DataFrame) -> dict:
    return {
        "n_rows": int(len(df)),
        "n_cols": int(df.shape[1]),
        "columns": [str(c) for c in df.columns],
        "missing_rate": float(df.isna().mean().mean()),
        "numeric_columns": int(df.select_dtypes(include=[np.number]).shape[1]),
        "categorical_columns": int(df.select_dtypes(exclude=[np.number]).shape[1]),
    }


def _model_provenance(bundle: dict | None, recommendation: dict) -> dict:
    return {
        "version": (bundle or {}).get("model_version"),
        "source": recommendation.get("source"),
        "evidence": recommendation.get("evidence"),
        "global_best": recommendation.get("global_best"),
        "simple_rule": recommendation.get("simple_rule"),
    }


def _recommend_for_supervised(df: pd.DataFrame, target: str, task: str,
                              bundle: dict | None) -> dict:
    if bundle is not None:
        # Match the meta-training contract: features are extracted from the
        # prepared/capped selector table, with original sizes as overrides.
        try:
            selector_table, _ = prepare_table(df, target, task, max_rows=3000,
                                              max_features=40)
            feats = extract_meta_features(
                selector_table, target, landmarkers=True,
                n_rows_override=len(df), n_cols_override=df.shape[1])
            return recommend_algorithms(bundle, feats, task, top_k=3)
        except Exception:
            pass
    return {
        "source": "rule", "task": task,
        "shortlist": ["logistic_regression"] if task == "classification" else ["ridge"],
        "probabilities": {},
    }


def analyze_supervised(df: pd.DataFrame, target: str, task: str,
                       bundle: dict | None = None, language: str = "en",
                       seed: int = SEED, max_rows: int = 4000,
                       max_features: int = 60, discretize: bool = False,
                       n_bins: int = 4) -> dict:
    """Supervised upload flow: task and target are explicitly user-selected."""
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("The uploaded table is empty")
    if task not in ("classification", "regression"):
        raise ValueError("In supervised mode task must be 'classification' or 'regression'")
    if not target or target not in df.columns:
        raise ValueError(f"target column '{target}' was not found")
    validation = validate_configuration(
        df, "supervised", task, target, discretize=discretize, n_bins=n_bins)
    if not validation["ok"]:
        raise ValueError(" ".join(e["message"] for e in validation["errors"]))
    result = quick_supervised(df, target, task, [],
                              seed=seed, max_rows=max_rows,
                              max_features=max_features,
                               discretize=discretize, n_bins=n_bins,
                               recommendation_factory=lambda training: _recommend_for_supervised(training, target, task, bundle))
    recommendation = result.pop("shortlist_recommendation")
    guess = {
        "task": task, "target": target, "confidence": 1.0,
        "target_confidence": 1.0, "rule": "user_selected",
        "reason": "task and target selected by the user", "candidates": [],
    }
    result["mode"] = "supervised"
    result["guess"] = guess
    result["validation"] = validation
    result["recommendation"] = recommendation
    result["explanation"] = _explain(result, guess, language)
    result["explanation_by_language"] = {
        "en": _explain(result, guess, "en"),
        "ar": _explain(result, guess, "ar"),
    }
    result["profile"] = _profile(df)
    result["model"] = _model_provenance(bundle, recommendation)
    return result


def analyze_unsupervised(df: pd.DataFrame, language: str = "en",
                         seed: int = SEED, max_rows: int = 4000,
                         max_features: int = 30) -> dict:
    """Unsupervised upload flow: no target inference and no learned selector."""
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("The uploaded table is empty")
    result = quick_clustering(df, seed=seed, max_rows=max_rows,
                              max_features=min(max_features, 30))
    recommendation = {
        "source": "rule", "task": "clustering",
        "shortlist": [result["winner"]["model"]], "probabilities": {},
        "note": "Unsupervised mode selected by the user; no target inference or learned selector.",
    }
    guess = {
        "task": "clustering", "target": None, "confidence": 1.0,
        "target_confidence": 0.0, "rule": "user_selected",
        "reason": "unsupervised mode selected by the user", "candidates": [],
    }
    result["mode"] = "unsupervised"
    result["guess"] = guess
    result["validation"] = validate_configuration(df, "unsupervised")
    result["recommendation"] = recommendation
    result["explanation"] = _explain(result, guess, language)
    result["explanation_by_language"] = {
        "en": _explain(result, guess, "en"),
        "ar": _explain(result, guess, "ar"),
    }
    result["profile"] = _profile(df)
    result["model"] = _model_provenance(None, recommendation)
    return result


def analyze_table(df: pd.DataFrame, target: str | None = None,
                  task: str | None = None, bundle: dict | None = None,
                  language: str = "en", seed: int = SEED,
                  max_rows: int = 4000, max_features: int = 60) -> dict:
    """Explicit-task wrapper kept for callers that pass task/target directly.

    The supervised/unsupervised choice is never inferred: `task` is required.
    """
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("The uploaded table is empty")
    if task not in ("classification", "regression", "clustering"):
        raise ValueError(
            "Choose the mode explicitly: task must be classification, regression or clustering")
    if task == "clustering":
        return analyze_unsupervised(df, language=language, seed=seed,
                                    max_rows=max_rows, max_features=max_features)
    if not target:
        # Recommendations are advisory: the caller must supply the target explicitly.
        raise ValueError("A supervised task needs an explicit target column")
    return analyze_supervised(df, target=target, task=task, bundle=bundle,
                              language=language, seed=seed,
                              max_rows=max_rows, max_features=max_features)
