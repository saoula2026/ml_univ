"""Guess a target column and task type from an uploaded table.

The product rule is explicit: if no plausible target column exists, the
problem is treated as clustering.  A learned model is used only to decide
between classification and regression for a plausible target.  It is not
asked to invent a target, and it is not trained to call an arbitrary numeric
column "invalid" (any numeric column can legitimately be a regression
target).
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd

from .meta_features import feature_row

ID_HINTS = re.compile(
    r"(^|_)(id|index|idx|uuid|guid|row|unnamed|key|email|url|address|phone)($|_)",
    re.IGNORECASE,
)
NAME_HINTS = re.compile(r"(^|_)(name|description|text|note)($|_)", re.IGNORECASE)
TIME_HINTS = re.compile(r"(^|_)(date|time|timestamp|datetime)($|_)", re.IGNORECASE)
TARGET_HINTS = re.compile(
    r"(target|label|class|outcome|response|^y$|price|score|quality|rating|"
    r"sales|amount|cost|profit|risk|survived|churn|diagnosis|species|rings|"
    r"medv|default|fraud|result|value)",
    re.IGNORECASE,
)
FEATURE_HINTS = re.compile(
    r"(width|length|height|depth|diameter|radius|thickness)",
    re.IGNORECASE,
)


def _is_numeric(s: pd.Series) -> bool:
    return pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)


def _is_datetime(s: pd.Series) -> bool:
    return pd.api.types.is_datetime64_any_dtype(s)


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
            # A continuous numeric column is only a *plausible* target when
            # there is some extra evidence (name, position or association).
            # Otherwise any arbitrary numeric feature would make an
            # unsupervised table look like regression.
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
        return "classification", 0.55
    if summary["kind"] == "numeric":
        if summary["n_unique"] <= 20:
            return "classification", 0.55
        return "regression", 0.60
    return "classification", 0.40


def rank_target_candidates(df: pd.DataFrame, bundle: dict | None = None,
                           max_landmarker_candidates: int = 5) -> list[dict]:
    """Rank plausible target columns without ever requiring a settings form."""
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
                # The learned model resolves genuinely ambiguous numeric
                # cardinalities (21-30).  Clear shapes (e.g. a binary target
                # or a continuous target with many unique values) keep the
                # transparent rule, so a numeric-coded class column is not
                # mislabelled as regression.
                ambiguous = (c["kind"] == "numeric" and
                             21 <= c["n_unique"] <= 30)
                if ambiguous:
                    task = model_task
                    confidence = float(0.5 * confidence + 0.5 * model_conf)
                elif model_task == task:
                    confidence = float(0.5 * confidence + 0.5 * model_conf)
                else:
                    confidence = float(confidence * 0.9)
            except Exception:
                probs = {}
        out.append({
            **c,
            "task": task,
            "confidence": confidence,
            "task_probabilities": probs,
            "combined_score": float(c["heuristic_score"]),
            "features_used_landmarkers": bool(full),
        })
    out.sort(key=lambda c: c["combined_score"], reverse=True)
    return out


def infer_target_and_task(df: pd.DataFrame, bundle: dict | None = None) -> dict:
    """Return the best target/task guess plus alternatives and a reason."""
    candidates = rank_target_candidates(df, bundle=bundle)
    if not candidates:
        return {
            "task": "clustering",
            "target": None,
            "confidence": 0.90,
            "target_confidence": 0.90,
            "rule": "clustering_rule",
            "reason": "No plausible prediction-target column was found, so this is treated as clustering.",
            "candidates": [],
        }
    best = candidates[0]
    # A very weak best candidate is treated as no target: the user gets
    # clustering, not a fabricated supervised problem.
    if best["combined_score"] < 0.65:
        return {
            "task": "clustering",
            "target": None,
            "confidence": 0.60,
            "target_confidence": 1.0 - best["combined_score"],
            "rule": "clustering_rule",
            "reason": "No column was convincing enough as a target; treated as clustering.",
            "candidates": candidates[:5],
        }
    return {
        "task": best["task"],
        "target": best["column"],
        "confidence": float(best["confidence"]),
        "target_confidence": float(best["combined_score"]),
        "rule": "learned+heuristic" if best.get("task_probabilities") else "heuristic",
        "reason": "; ".join(best["reasons"]),
        "candidates": candidates[:8],
    }
