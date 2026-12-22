"""Advisory target/task recommendation and target profiling.

The connected dashboard never runs a mode automatically.  This module only
produces an *advisory* recommendation with reasons and an uncalibrated
confidence label; the user accepts or overrides it.  Unsupervised execution
still performs no target inference.
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd

from .meta_features import feature_row
from .preprocessing import detect_identifier_candidates

ID_HINTS = re.compile(
    r"(^|[_ \-])(id|index|idx|uuid|guid|row|unnamed|key|email|url|address|phone|"
    r"معرف|المعرف|رقم|كود|مفتاح)($|[_ \-])",
    re.IGNORECASE,
)
NAME_HINTS = re.compile(
    r"(^|[_ \-])(name|description|text|note|اسم|وصف|ملاحظة|نص)($|[_ \-])",
    re.IGNORECASE,
)
TIME_HINTS = re.compile(
    r"(^|[_ \-])(date|time|timestamp|datetime|تاريخ|وقت)($|[_ \-])",
    re.IGNORECASE,
)
TARGET_HINTS = re.compile(
    r"(target|label|class|outcome|response|^y$|price|score|quality|rating|"
    r"sales|amount|cost|profit|risk|survived|churn|diagnosis|species|rings|"
    r"medv|default|fraud|result|value|"
    r"الهدف|النتيجة|الفئة|الصنف|السعر|الجودة|التقييم|النجاح|المرض|النوع|القيمة)",
    re.IGNORECASE,
)
FEATURE_HINTS = re.compile(
    r"(width|length|height|depth|diameter|radius|thickness|عرض|طول|ارتفاع|عمق|قطر|سماكة)",
    re.IGNORECASE,
)


def _is_numeric(s: pd.Series) -> bool:
    return pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)


def _is_datetime(s: pd.Series) -> bool:
    return pd.api.types.is_datetime64_any_dtype(s)


def target_profile(s: pd.Series) -> dict:
    """Describe a candidate target without assuming its role."""
    n = len(s)
    nuniq = int(s.nunique(dropna=True))
    missing = int(s.isna().sum())
    numeric = _is_numeric(s)
    integer_like = False
    numeric_parse_rate = None
    values = pd.to_numeric(s, errors="coerce")
    if numeric:
        vals = values.dropna()
        integer_like = bool(len(vals) and (vals % 1 == 0).mean() > 0.95)
    else:
        numeric_parse_rate = float(values.notna().mean()) if n else 0.0
    kind = "numeric" if numeric else ("datetime" if _is_datetime(s) else "categorical")
    profile = {
        "column": str(s.name),
        "dtype": str(s.dtype),
        "kind": kind,
        "n": int(n),
        "missing": missing,
        "missing_rate": float(missing / max(n, 1)),
        "n_unique": nuniq,
        "unique_ratio": float(nuniq / max(n, 1)),
        "integer_like": integer_like,
        "numeric_parse_rate": numeric_parse_rate,
        "is_binary_01": bool(nuniq <= 2 and set(values.dropna().unique()).issubset({0.0, 1.0})),
    }
    if numeric and values.notna().any():
        v = values.dropna()
        profile.update({
            "min": float(v.min()), "max": float(v.max()),
            "mean": float(v.mean()), "median": float(v.median()),
            "std": float(v.std()) if len(v) > 1 else 0.0,
            "skew": float(v.skew()) if len(v) > 2 else 0.0,
        })
    else:
        top = s.value_counts(dropna=True).head(5)
        profile["top_values"] = [{"value": str(k), "count": int(v)} for k, v in top.items()]
        if len(top):
            profile["top_frequency"] = float(top.iloc[0] / max(int(s.notna().sum()), 1))
    return profile


def _column_summary(df: pd.DataFrame, col: str) -> dict:
    s = df[col]
    n = len(s)
    nuniq = int(s.nunique(dropna=True))
    miss = float(s.isna().mean())
    unique_ratio = nuniq / max(n, 1)
    numeric = _is_numeric(s)
    integer_like = False
    max_abs_corr = float("nan")
    if numeric:
        vals = pd.to_numeric(s, errors="coerce").dropna()
        integer_like = bool(len(vals) and (vals % 1 == 0).mean() > 0.95)
        others = [c for c in df.columns if c != col and _is_numeric(df[c])]
        corrs = []
        for c in others:
            r = pd.to_numeric(df[c], errors="coerce").corr(pd.to_numeric(s, errors="coerce"))
            if np.isfinite(r):
                corrs.append(abs(float(r)))
        if corrs:
            max_abs_corr = float(max(corrs))
    return {
        "column": col,
        "kind": "numeric" if numeric else ("datetime" if _is_datetime(s) else "categorical"),
        "n_unique": nuniq,
        "unique_ratio": unique_ratio,
        "missing_rate": miss,
        "integer_like": integer_like,
        "max_abs_corr": max_abs_corr,
        "is_last": bool(len(df.columns) and df.columns[-1] == col),
        "name": col,
        "profile": target_profile(s),
    }


def _heuristic(summary: dict, n_rows: int) -> tuple[float, list[str]]:
    reasons: list[str] = []
    col = summary["column"]
    kind = summary["kind"]
    nuniq = summary["n_unique"]
    ratio = summary["unique_ratio"]
    score = 0.0

    if kind == "datetime":
        return 0.0, ["datetime columns are not treated as prediction targets"]
    if nuniq <= 1:
        return 0.0, ["constant column"]
    if ratio > 0.98 and n_rows > 30 and (
            kind != "numeric" or summary["integer_like"]):
        return 0.0, ["almost every row is unique (identifier-like)"]
    if ID_HINTS.search(col):
        score -= 0.45
        reasons.append("name looks identifier-like")
    if NAME_HINTS.search(col):
        score -= 0.15
        reasons.append("name looks descriptive/text-like")
    if TIME_HINTS.search(col):
        score -= 0.20
        reasons.append("name looks temporal")
    if TARGET_HINTS.search(col):
        score += 0.20
        reasons.append("name suggests a target")
    elif FEATURE_HINTS.search(col):
        score -= 0.20
        reasons.append("name looks like a measured feature")
    if summary.get("is_last"):
        score += 0.25
        reasons.append("last column (common target position)")

    if kind == "categorical":
        if 2 <= nuniq <= 20:
            score += 0.75
            reasons.append(f"{nuniq} categories: plausible classification target")
        elif 21 <= nuniq <= 100:
            score += 0.50
            reasons.append(f"{nuniq} categories: possible classification target")
        else:
            score += 0.15
            reasons.append(f"{nuniq} categories: high cardinality")
    elif kind == "numeric":
        if 2 <= nuniq <= 10:
            score += 0.65
            reasons.append(f"{nuniq} distinct values: plausible classification target")
        elif 11 <= nuniq <= 30:
            score += 0.55
            reasons.append(f"{nuniq} distinct values: could be classification or regression")
        elif nuniq > 30:
            if summary["integer_like"] and nuniq > 50:
                score += 0.40
                reasons.append(f"{nuniq} integer values: possible regression target")
            else:
                score += 0.35
                reasons.append("continuous numeric column: possible regression target")
            corr = summary.get("max_abs_corr", float("nan"))
            if np.isfinite(corr):
                if corr >= 0.35:
                    score += 0.25
                    reasons.append("strongly associated with other columns")
                elif corr >= 0.25:
                    score += 0.10
                    reasons.append("moderately associated with other columns")
                elif corr < 0.05:
                    score -= 0.05
                    reasons.append("no linear association with other columns")

    score -= 0.30 * summary["missing_rate"]
    if summary["missing_rate"] > 0.4:
        reasons.append("high missingness")
    return max(0.0, min(1.0, score)), reasons


def _task_from_rule(summary: dict) -> tuple[str, float]:
    if summary["kind"] == "categorical":
        if 2 <= summary["n_unique"] <= 20:
            return "classification", 0.85
        if 21 <= summary["n_unique"] <= 50:
            return "classification", 0.65
        return "classification", 0.45
    if summary["kind"] == "numeric":
        if summary.get("is_binary_01"):
            return "classification", 0.90
        if summary["n_unique"] <= 10:
            return "classification", 0.80
        if summary["n_unique"] <= 20:
            return "classification", 0.60
        return "regression", 0.75
    return "classification", 0.40


def _confidence_label(confidence: float) -> str:
    if confidence >= 0.8:
        return "high"
    if confidence >= 0.55:
        return "medium"
    return "low"


def rank_target_candidates(df: pd.DataFrame, bundle: dict | None = None,
                           max_landmarker_candidates: int = 5) -> list[dict]:
    """Rank plausible target columns without requiring a settings form."""
    n_rows = len(df)
    candidates = []
    for col in df.columns:
        s = _column_summary(df, col)
        h, reasons = _heuristic(s, n_rows)
        if h <= 0:
            continue
        candidates.append({**s, "heuristic_score": h, "reasons": reasons})

    candidates.sort(key=lambda c: c["heuristic_score"], reverse=True)
    feature_names = (bundle or {}).get("feature_names")
    model = (bundle or {}).get("task_model")
    top_names = {c["column"] for c in candidates[:max_landmarker_candidates]}

    out = []
    for c in candidates:
        full = c["column"] in top_names
        try:
            f = feature_row(df, c["column"], landmarkers=full)
        except Exception:
            f = None
        task, confidence = _task_from_rule(c)
        probs = {}
        if model is not None and feature_names is not None and f is not None:
            try:
                X = pd.DataFrame([f], columns=feature_names)
                p = model.predict_proba(X)[0]
                classes = list(model.classes_)
                probs = {str(k): float(v) for k, v in zip(classes, p)}
                model_idx = int(np.argmax(p))
                model_task = str(classes[model_idx])
                model_conf = float(p[model_idx])
                ambiguous = (c["kind"] == "numeric" and
                             21 <= c["n_unique"] <= 30)
                if ambiguous:
                    task = model_task
                    confidence = float(0.4 * confidence + 0.6 * model_conf)
                elif model_task == task:
                    confidence = min(0.97, float(confidence + 0.08 * model_conf))
                else:
                    # The learned task model is uncalibrated and can disagree
                    # on clear shapes; the column profile remains primary.
                    confidence = float(confidence * 0.92)
            except Exception:
                probs = {}
        out.append({
            **c,
            "task": task,
            "confidence": round(float(confidence), 3),
            "confidence_label": _confidence_label(confidence),
            "task_probabilities": probs,
            "combined_score": float(c["heuristic_score"]),
            "features_used_landmarkers": bool(full),
        })
    out.sort(key=lambda c: c["combined_score"], reverse=True)
    return out


def recommend_task_and_target(df: pd.DataFrame, bundle: dict | None = None) -> dict:
    """Return an advisory recommendation; never executes an analysis."""
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("Cannot recommend a task for an empty table")
    candidates = rank_target_candidates(df, bundle=bundle)
    identifiers = detect_identifier_candidates(df)
    characteristics = {
        "n_rows": int(len(df)),
        "n_cols": int(df.shape[1]),
        "numeric_columns": int(df.select_dtypes(include=[np.number]).shape[1]),
        "categorical_columns": int(df.select_dtypes(exclude=[np.number]).shape[1]),
        "missing_rate": float(df.isna().mean().mean()),
        "potential_identifiers": identifiers,
    }
    if not candidates:
        return {
            "task": "clustering",
            "target": None,
            "confidence": 0.55,
            "confidence_label": "low",
            "target_confidence": 0.55,
            "rule": "clustering_rule",
            "reason": ("I could not identify a sufficiently plausible prediction target. "
                       "Therefore, I recommend clustering as a possible unsupervised learning task."),
            "candidates": [],
            "characteristics": characteristics,
            "advisory": True,
        }
    best = candidates[0]
    if best["combined_score"] < 0.65:
        return {
            "task": "clustering",
            "target": None,
            "confidence": 0.5,
            "confidence_label": "low",
            "target_confidence": round(1.0 - best["combined_score"], 3),
            "rule": "clustering_rule",
            "reason": ("I could not identify a sufficiently plausible prediction target. "
                       "Therefore, I recommend clustering as a possible unsupervised learning task. "
                       "The closest candidate was weak."),
            "candidates": candidates[:5],
            "characteristics": characteristics,
            "advisory": True,
        }
    return {
        "task": best["task"],
        "target": best["column"],
        "confidence": float(best["confidence"]),
        "confidence_label": best["confidence_label"],
        "target_confidence": float(best["combined_score"]),
        "rule": "learned+heuristic" if best.get("task_probabilities") else "heuristic",
        "reason": "; ".join(best["reasons"]),
        "candidates": candidates[:8],
        "characteristics": characteristics,
        "advisory": True,
        "suggested_target_profile": best.get("profile"),
    }


def infer_target_and_task(df: pd.DataFrame, bundle: dict | None = None) -> dict:
    """Backwards-compatible wrapper around the advisory recommender."""
    return recommend_task_and_target(df, bundle=bundle)
