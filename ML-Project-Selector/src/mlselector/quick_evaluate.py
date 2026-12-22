"""Quick, real cross-validation used by the upload flow.

This is deliberately a *confirmation* step, not a second full benchmark:
a small shortlist proposed by the selector is evaluated with a few folds on
a capped table.  Every returned number is computed here from the uploaded
data.  The protocol and caps are returned with the result so the dashboard
can state them honestly.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, DBSCAN, KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    accuracy_score, balanced_accuracy_score, calinski_harabasz_score,
    classification_report, confusion_matrix, davies_bouldin_score,
    f1_score, mean_absolute_error, mean_squared_error, r2_score,
    roc_auc_score, silhouette_samples, silhouette_score,
)
from sklearn.model_selection import (
    KFold, StratifiedKFold, cross_val_predict, cross_validate,
)

from .meta_collection import (
    classification_pool, make_pipeline_for_model, prepare_table,
    regression_pool,
)
from .meta_features import extract_meta_features
from .meta_model import recommend_algorithms
from .registry import classification_specs, regression_specs
from .target_inference import infer_target_and_task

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
        out[k] = {"mean": float(np.nanmean(vals)),
                  "std": float(np.nanstd(vals)),
                  "per_fold": [float(v) for v in vals]}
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
                             alpha: float = 0.05) -> dict:
    """Percentile bootstrap CI over out-of-fold predictions.

    This quantifies sampling variability of the measured confirmation metric;
    it does not remove the need for a locked holdout benchmark.
    """
    rng = np.random.default_rng(seed)
    n = len(y_true)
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
            if (y_proba is not None and len(np.unique(yt)) == 2):
                try:
                    samples["roc_auc"].append(float(roc_auc_score(yt, y_proba[idx])))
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
        "method": "percentile bootstrap over out-of-fold predictions",
        "metrics": {k: ci for k, v in samples.items()
                    if (ci := _percentile_ci(v, alpha)) is not None},
    }


def _bootstrap_silhouette_ci(X: np.ndarray, labels: np.ndarray,
                             seed: int = SEED, n_resamples: int = 1000,
                             alpha: float = 0.05) -> dict:
    vals = silhouette_samples(X, labels)
    rng = np.random.default_rng(seed)
    boot = [float(np.mean(rng.choice(vals, size=len(vals), replace=True)))
            for _ in range(n_resamples)]
    ci = _percentile_ci(boot, alpha)
    return {
        "n_resamples": int(n_resamples),
        "confidence": float(1 - alpha),
        "seed": int(seed),
        "method": "percentile bootstrap over per-sample silhouette values",
        "metrics": {"silhouette": ci} if ci is not None else {},
    }


def quick_supervised(df: pd.DataFrame, target: str, task: str,
                     candidates: list[str], seed: int = SEED,
                     max_rows: int = 4000, max_features: int = 60,
                     folds: int = 3) -> dict:
    prepared, info = prepare_table(df, target, task, max_rows=max_rows,
                                   max_features=max_features, seed=seed)
    X = prepared.drop(columns=[target])
    y_raw = prepared[target]

    if task == "classification":
        codes, uniques = pd.factorize(y_raw)
        counts = np.bincount(codes)
        n_splits = min(folds, int(counts.min()))
        if n_splits < 2:
            raise ValueError("Each class needs at least 2 rows for quick CV")
        cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=seed)
        scoring = {"f1_macro": "f1_macro", "accuracy": "accuracy",
                   "balanced_accuracy": "balanced_accuracy"}
        y = codes
    else:
        y = pd.to_numeric(y_raw, errors="coerce")
        mask = y.notna().to_numpy()
        X, y = X[mask], y[mask].to_numpy()
        if len(y) < 20 or np.unique(y).size < 5:
            raise ValueError("Not enough continuous target values for regression")
        n_splits = min(folds, len(y) // 20)
        if n_splits < 2:
            raise ValueError("Not enough rows for regression quick CV")
        cv = KFold(n_splits=n_splits, shuffle=True, random_state=seed)
        scoring = {"rmse": "neg_root_mean_squared_error",
                   "mae": "neg_mean_absolute_error", "r2": "r2"}
        y = np.asarray(y, dtype=float)

    pool = classification_pool() if task == "classification" else regression_pool()
    candidates = [c for c in dict.fromkeys(candidates) if c in pool]
    if not candidates:
        candidates = pool[:3]

    ranking, fitted = [], {}
    for key in candidates:
        try:
            pipe = make_pipeline_for_model(key, task, prepared, target)
            res = cross_validate(pipe, X, y, cv=cv, scoring=scoring,
                                 error_score=np.nan, n_jobs=1)
            stats = _metric_stats(res, list(scoring))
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

    plots: dict = {}
    metrics: dict = {}
    y_proba_for_ci = None
    if task == "classification":
        pred = cross_val_predict(pipe, X, y, cv=cv, n_jobs=1)
        labels = list(range(len(uniques)))
        cm = confusion_matrix(y, pred, labels=labels)
        report = classification_report(y, pred, labels=labels,
                                       target_names=[str(u) for u in uniques],
                                       output_dict=True, zero_division=0)
        if len(labels) == 2:
            try:
                y_proba_for_ci = cross_val_predict(
                    pipe, X, y, cv=cv, method="predict_proba", n_jobs=1)[:, 1]
            except Exception:
                y_proba_for_ci = None
        metrics = {
            "accuracy": float(accuracy_score(y, pred)),
            "f1_macro": float(f1_score(y, pred, average="macro", zero_division=0)),
            "balanced_accuracy": float(balanced_accuracy_score(y, pred)),
            "classes": [str(u) for u in uniques],
            "confusion_matrix": cm.tolist(),
            "per_class": {k: v for k, v in report.items()
                          if k not in ("accuracy", "macro avg", "weighted avg")},
        }
        plots = {
            "kind": "confusion_matrix",
            "classes": [str(u) for u in uniques],
            "matrix": cm.tolist(),
        }
    else:
        pred = cross_val_predict(pipe, X, y, cv=cv, n_jobs=1)
        rmse = float(np.sqrt(mean_squared_error(y, pred)))
        mae = float(mean_absolute_error(y, pred))
        r2 = float(r2_score(y, pred))
        metrics = {"rmse": rmse, "mae": mae, "r2": r2}
        idx = np.arange(len(y))
        if len(idx) > 250:
            idx = np.random.default_rng(seed).choice(idx, 250, replace=False)
        plots = {
            "kind": "predicted_vs_actual",
            "points": [{"actual": float(y[i]), "predicted": float(pred[i])}
                       for i in sorted(idx)],
        }

    confidence_intervals = _bootstrap_supervised_ci(
        y, pred, y_proba_for_ci, task, seed=seed)

    return {
        "task": task,
        "target": target,
        "ranking": ranking,
        "winner": winner,
        "metrics": metrics,
        "plots": plots,
        "confidence_intervals": confidence_intervals,
        "protocol": {
            "strategy": "stratified k-fold" if task == "classification" else "k-fold",
            "folds": int(n_splits),
            "rows_used": int(len(prepared)),
            "features_used": int(len(X.columns)),
            "row_cap": max_rows,
            "feature_cap": max_features,
            "prepared_info": info,
            "note": "Quick confirmation on a capped table, not the locked full benchmark.",
        },
    }


def _cluster_metrics(X: np.ndarray, labels: np.ndarray) -> dict | None:
    n = len(set(labels.tolist()))
    if n < 2 or n == len(labels):
        return None
    return {
        "silhouette": float(silhouette_score(X, labels)),
        "davies_bouldin": float(davies_bouldin_score(X, labels)),
        "calinski_harabasz": float(calinski_harabasz_score(X, labels)),
        "n_clusters": int(n),
        "noise_ratio": float(np.mean(labels == -1)) if -1 in labels else 0.0,
        "cluster_sizes": {str(int(k)): int(v) for k, v in
                          zip(*np.unique(labels, return_counts=True))},
    }


def quick_clustering(df: pd.DataFrame, seed: int = SEED, max_rows: int = 4000,
                     max_features: int = 30) -> dict:
    from sklearn.impute import SimpleImputer
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    num = df.select_dtypes(include=[np.number]).copy()
    num = num.dropna(axis=1, how="all")
    num = num.loc[:, num.nunique(dropna=True) > 1]
    if num.shape[1] == 0:
        raise ValueError("No usable numeric columns for clustering")
    if num.shape[1] > max_features:
        keep = num.var(numeric_only=True).sort_values(ascending=False).head(max_features).index
        num = num[keep]
    if len(num) > max_rows:
        num = num.sample(max_rows, random_state=seed)
    X = Pipeline([("imputer", SimpleImputer(strategy="median")),
                  ("scaler", StandardScaler())]).fit_transform(num)
    n = len(X)
    if n < 10:
        raise ValueError("At least 10 rows are needed for clustering")

    ranking = []
    for k in range(2, min(8, n - 1) + 1):
        try:
            lab = KMeans(k, init="k-means++", n_init=10, random_state=seed).fit_predict(X)
            m = _cluster_metrics(X, lab)
            if m:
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
    # Refit the winner for the PCA plot.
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

    pca = PCA(n_components=2, random_state=seed).fit_transform(X)
    idx = np.arange(len(X))
    if len(idx) > 500:
        idx = np.random.default_rng(seed).choice(idx, 500, replace=False)
    points = [{"x": float(pca[i, 0]), "y": float(pca[i, 1]),
               "cluster": int(labels[i])} for i in sorted(idx)]
    try:
        confidence_intervals = _bootstrap_silhouette_ci(X, labels, seed=seed)
    except Exception:
        confidence_intervals = {
            "n_resamples": 0, "confidence": 0.95, "seed": int(seed),
            "method": "unavailable", "metrics": {},
        }
    return {
        "task": "clustering",
        "target": None,
        "ranking": ranking,
        "winner": winner,
        "metrics": {k: winner[k] for k in
                    ("silhouette", "davies_bouldin", "calinski_harabasz",
                     "n_clusters", "noise_ratio", "cluster_sizes")},
        "plots": {"kind": "pca_clusters", "points": points},
        "confidence_intervals": confidence_intervals,
        "protocol": {
            "strategy": "internal validity on scaled data; no labels used",
            "rows_used": int(len(X)),
            "features_used": int(num.shape[1]),
            "row_cap": max_rows,
            "feature_cap": max_features,
            "note": "Unsupervised mode selected explicitly; no target column is used.",
        },
    }


def _explain(result: dict, guess: dict, language: str = "en") -> str:
    task = result["task"]
    winner = result["winner"]
    m = result["metrics"]
    user_selected = guess.get("rule") in ("user_selected", "user_override")
    if language == "ar":
        task_ar = {"classification": "تصنيف", "regression": "انحدار",
                   "clustering": "تجميع"}.get(task, task)
        if task == "clustering":
            if user_selected:
                return (f"تم اختيار وضع التجميع غير الموجّه من قبلك. أفضل نتيجة كانت {winner['label']} "
                        f"بقيمة Silhouette = {m['silhouette']:.3f} وعدد المجموعات = {m['n_clusters']}. "
                        "هذه نتيجة استكشافية وليست حقيقة مؤكدة.")
            return (f"تم التعامل مع البيانات كمسألة {task_ar} لأنه لم يتم العثور على عمود هدف واضح. "
                    f"أفضل نتيجة كانت {winner['label']} بقيمة Silhouette = {m['silhouette']:.3f} "
                    f"وعدد المجموعات = {m['n_clusters']}. هذه نتيجة استكشافية وليست حقيقة مؤكدة.")
        target = result["target"]
        lead = (f"تم اختيار مهمة {task_ar} مع العمود الهدف «{target}» من قبلك. "
                if user_selected else
                f"تم اكتشاف مسألة {task_ar} مع العمود الهدف «{target}» بثقة {guess.get('confidence', 0):.2f}. ")
        if task == "classification":
            return (lead + f"أفضل خوارزمية بعد التحقق المتقاطع هي {winner['label']} "
                    f"بـ F1 = {m['f1_macro']:.3f} ودقة = {m['accuracy']:.3f}. "
                    "هذه أرقام مقاسة على بياناتك بعد تقسيم متقاطع، وليست ضماناً للأداء المستقبلي.")
        return (lead + f"أفضل خوارزمية بعد التحقق المتقاطع هي {winner['label']} "
                f"بـ RMSE = {m['rmse']:.3f} و MAE = {m['mae']:.3f} و R² = {m['r2']:.3f}. "
                "هذه أرقام مقاسة على بياناتك بعد تقسيم متقاطع، وليست ضماناً للأداء المستقبلي.")
    if task == "clustering":
        if user_selected:
            return (f"Unsupervised clustering was selected explicitly by the user. "
                    f"{winner['label']} gave the best silhouette ({m['silhouette']:.3f}) "
                    f"with {m['n_clusters']} clusters. This is an exploratory structure, not a verified truth.")
        return (f"Treated as clustering because no plausible target column was found. "
                f"{winner['label']} gave the best silhouette ({m['silhouette']:.3f}) "
                f"with {m['n_clusters']} clusters. This is an exploratory structure, not a verified truth.")
    target = result["target"]
    lead = (f"Supervised {task} was selected by the user with target '{target}'. "
            if user_selected else
            f"Detected a {task} task with target '{target}' "
            f"(confidence {guess.get('confidence', 0):.2f}). ")
    if task == "classification":
        return (lead + f"{winner['label']} won the quick cross-validation with "
                f"F1-macro {m['f1_macro']:.3f} and accuracy {m['accuracy']:.3f}. "
                "These are measured on your data with cross-validation, not a guarantee of future performance.")
    return (lead + f"{winner['label']} won the quick cross-validation with "
            f"RMSE {m['rmse']:.3f}, MAE {m['mae']:.3f} and R² {m['r2']:.3f}. "
            "These are measured on your data with cross-validation, not a guarantee of future performance.")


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
        feats = extract_meta_features(df, target, landmarkers=True)
        return recommend_algorithms(bundle, feats, task, top_k=3)
    return {
        "source": "rule", "task": task,
        "shortlist": ["logistic_regression"] if task == "classification" else ["ridge"],
        "probabilities": {},
    }


def analyze_supervised(df: pd.DataFrame, target: str, task: str,
                       bundle: dict | None = None, language: str = "en",
                       seed: int = SEED, max_rows: int = 4000,
                       max_features: int = 60) -> dict:
    """Supervised upload flow: task and target are explicitly user-selected."""
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("The uploaded table is empty")
    if task not in ("classification", "regression"):
        raise ValueError("In supervised mode task must be 'classification' or 'regression'")
    if not target or target not in df.columns:
        raise ValueError(f"target column '{target}' was not found")
    recommendation = _recommend_for_supervised(df, target, task, bundle)
    result = quick_supervised(df, target, task, recommendation["shortlist"],
                              seed=seed, max_rows=max_rows,
                              max_features=max_features)
    guess = {
        "task": task, "target": target, "confidence": 1.0,
        "target_confidence": 1.0, "rule": "user_selected",
        "reason": "task and target selected by the user", "candidates": [],
    }
    result["mode"] = "supervised"
    result["guess"] = guess
    result["recommendation"] = recommendation
    result["explanation"] = _explain(result, guess, language)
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
    result["recommendation"] = recommendation
    result["explanation"] = _explain(result, guess, language)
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
    if target is None:
        # Target inference is allowed only inside the already-chosen supervised mode.
        guess = infer_target_and_task(df, bundle=bundle)
        target = guess.get("target")
        if not target:
            raise ValueError("A supervised task needs a target column")
    return analyze_supervised(df, target=target, task=task, bundle=bundle,
                              language=language, seed=seed,
                              max_rows=max_rows, max_features=max_features)
