"""Transparent preprocessing for uploaded tables.

The meta-selector keeps its own fixed, versioned feature protocol in
``meta_collection.prepare_table``.  This module is for the user-facing
analysis path: it records every decision and avoids silently deleting
plausible measurements.  In particular, a numeric column is not removed
merely because it has many unique values; identifier removal requires
several independent signals.
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SEED = 42

ID_HINTS = re.compile(
    r"(^|[ _\-])(id|index|idx|uuid|guid|row|unnamed|key|email|url|address|phone|"
    r"معرف|المعرف|رقم|كود|مفتاح)($|[ _\-])",
    re.IGNORECASE,
)
NAME_HINTS = re.compile(
    r"(^|[ _\-])(name|description|text|note|اسم|وصف|ملاحظة|نص)($|[ _\-])",
    re.IGNORECASE,
)
TIME_HINTS = re.compile(
    r"(^|[ _\-])(date|time|timestamp|datetime|تاريخ|وقت)($|[ _\-])",
    re.IGNORECASE,
)


def _kind(s: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(s):
        return "boolean"
    if pd.api.types.is_datetime64_any_dtype(s):
        return "datetime"
    if pd.api.types.is_numeric_dtype(s):
        return "numeric"
    return "categorical"


def detect_identifier_candidates(df: pd.DataFrame) -> list[dict]:
    """Return identifier *candidates* without deleting them.

    A name hint alone is not enough.  A near-unique numeric column is only
    considered a high-confidence identifier when it is also integer-like and
    monotonic, or when its name clearly says it is an identifier.  This keeps
    legitimate measurements such as ``Standard-of-living_index`` usable.
    """
    out: list[dict] = []
    n = len(df)
    if n == 0:
        return out
    for col in df.columns:
        s = df[col]
        nuniq = int(s.nunique(dropna=True))
        ratio = nuniq / max(n, 1)
        name_hint = bool(ID_HINTS.search(str(col)))
        time_hint = bool(TIME_HINTS.search(str(col)))
        name_hint = name_hint or time_hint
        integer_like = False
        monotonic = False
        numeric = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
        if numeric:
            vals = pd.to_numeric(s, errors="coerce").dropna()
            integer_like = bool(len(vals) and (vals % 1 == 0).mean() > 0.95)
            if len(vals) > 2:
                monotonic = bool(vals.is_monotonic_increasing or vals.is_monotonic_decreasing)
        high_card = ratio > 0.98 and n > 30
        confidence = 0.0
        reasons: list[str] = []
        if name_hint:
            confidence += 0.45
            reasons.append("column name suggests an identifier or time key")
        if high_card:
            confidence += 0.25
            reasons.append("almost every row has a unique value")
        if numeric and high_card and integer_like and monotonic:
            confidence += 0.30
            reasons.append("unique integer-like and monotonic")
        if not numeric and high_card and ratio > 0.995:
            confidence += 0.20
            reasons.append("unique text-like values")
        if confidence >= 0.65:
            out.append({
                "column": str(col),
                "confidence": round(min(1.0, confidence), 2),
                "reasons": reasons,
                "n_unique": nuniq,
                "unique_ratio": round(ratio, 4),
            })
    return out


def _feature_score(s: pd.Series) -> float:
    if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
        return float(np.nanvar(pd.to_numeric(s, errors="coerce")))
    return float(s.nunique(dropna=True))


def prepare_user_table(
    df: pd.DataFrame,
    target: str | None,
    task: str,
    *,
    max_rows: int = 4000,
    max_features: int = 60,
    seed: int = SEED,
    include_identifiers: bool = False,
) -> tuple[pd.DataFrame, dict, list[dict]]:
    """Prepare a user table for CV and return an audit trail.

    Rows with a missing target are dropped only for supervised analysis and
    the count is reported.  Columns are never removed without an operation
    record.  Identifier candidates are removed only when confidence is high;
    callers can show the list and let the user override it with
    ``include_identifiers=True``.
    """
    original_rows, original_cols = df.shape
    work = df.copy()
    operations: list[dict] = []

    if target is not None:
        missing_target = int(work[target].isna().sum())
        if missing_target:
            work = work[work[target].notna()].copy()
            operations.append({
                "action": "drop_rows", "column": target, "count": missing_target,
                "reason": "missing target values",
            })
    if work.empty:
        raise ValueError("No rows remain after handling missing target values")

    id_candidates = detect_identifier_candidates(work)
    id_names = ({c["column"] for c in id_candidates if c["confidence"] >= 0.65}
                if not include_identifiers else set())
    drop_details: list[dict] = []
    for c in work.columns:
        if c == target:
            continue
        s = work[c]
        reason = None
        if c in id_names:
            reason = "high-confidence identifier candidate"
        elif pd.api.types.is_datetime64_any_dtype(s):
            reason = "datetime feature; not encoded by the current tabular pipeline"
        elif s.isna().all():
            reason = "all values missing"
        elif s.nunique(dropna=True) <= 1:
            reason = "constant column"
        if reason:
            drop_details.append({"column": str(c), "reason": reason})
            work = work.drop(columns=[c])
    if drop_details:
        operations.append({
            "action": "drop_columns", "count": len(drop_details),
            "columns": drop_details, "reason": "unusable or identifier-like features",
        })

    rows_before_cap = len(work)
    if len(work) > max_rows:
        if task == "classification" and target is not None and work[target].nunique() <= 50:
            frac = max_rows / len(work)
            parts = []
            for _, g in work.groupby(target, group_keys=False):
                n = max(2, int(round(len(g) * frac)))
                parts.append(g.sample(min(len(g), n), random_state=seed))
            work = pd.concat(parts, axis=0).sample(frac=1.0, random_state=seed)
        else:
            work = work.sample(max_rows, random_state=seed)
        operations.append({
            "action": "cap_rows", "count": int(len(work)),
            "from": rows_before_cap, "to": int(len(work)),
            "reason": f"row cap {max_rows}",
        })

    if task == "classification" and target is not None:
        counts = work[target].value_counts()
        keep = counts[counts >= 2].index
        removed = int((~work[target].isin(keep)).sum())
        if removed:
            work = work[work[target].isin(keep)].copy()
            operations.append({
                "action": "drop_rows", "column": target, "count": removed,
                "reason": "classes with fewer than two rows cannot be cross-validated",
            })
        if work[target].nunique() < 2:
            raise ValueError("Fewer than two classes remain after cleaning")

    feature_cols = [c for c in work.columns if c != target]
    if len(feature_cols) > max_features:
        scored = [(_feature_score(work[c]), str(c)) for c in feature_cols]
        scored.sort(key=lambda x: (-x[0], x[1]))
        keep = [c for _, c in scored[:max_features]]
        removed = [c for c in feature_cols if c not in keep]
        work = work[[*keep, *([target] if target is not None else [])]]
        operations.append({
            "action": "cap_features", "count": len(keep),
            "from": len(feature_cols), "to": len(keep),
            "columns": removed,
            "reason": f"feature cap {max_features}; highest variance/cardinality kept",
        })

    duplicate_rows = int(work.duplicated().sum())
    if duplicate_rows:
        operations.append({
            "action": "flag_duplicates", "count": duplicate_rows,
            "reason": "exact duplicate rows detected; not removed automatically",
        })

    info = {
        "original_n_rows": int(original_rows),
        "original_n_cols": int(original_cols),
        "used_n_rows": int(len(work)),
        "used_n_cols": int(len(work.columns) - (1 if target is not None else 0)),
        "row_cap": int(max_rows),
        "feature_cap": int(max_features),
        "duplicate_rows": duplicate_rows,
        "identifier_candidates": id_candidates,
        "operations": operations,
    }
    return work.reset_index(drop=True), info, operations


def build_user_preprocessor(df: pd.DataFrame, target: str | None) -> ColumnTransformer:
    """Preprocessor for upload CV: median/scaling + one-hot for nominal data."""
    features = [c for c in df.columns if c != target]
    numeric = [c for c in features
               if pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])]
    categorical = [c for c in features if c not in numeric]
    steps = []
    if numeric:
        steps.append(("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]), numeric))
    if categorical:
        steps.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", min_frequency=0.01,
                                     max_categories=25, sparse_output=False)),
        ]), categorical))
    return ColumnTransformer(steps, remainder="drop", verbose_feature_names_out=False)


def prepare_clustering_table(
    df: pd.DataFrame,
    *,
    max_rows: int = 4000,
    max_features: int = 30,
    seed: int = SEED,
) -> tuple[np.ndarray, list[str], dict, list[dict]]:
    """Build a numeric matrix for clustering, with a complete audit trail."""
    original_rows, original_cols = df.shape
    work = df.copy()
    operations: list[dict] = []
    id_candidates = detect_identifier_candidates(work)
    id_names = {c["column"] for c in id_candidates if c["confidence"] >= 0.65}
    drop_details = []
    for c in work.columns:
        s = work[c]
        reason = None
        if c in id_names:
            reason = "high-confidence identifier candidate"
        elif pd.api.types.is_datetime64_any_dtype(s):
            reason = "datetime feature; not encoded by the current clustering pipeline"
        elif s.isna().all():
            reason = "all values missing"
        elif s.nunique(dropna=True) <= 1:
            reason = "constant column"
        if reason:
            drop_details.append({"column": str(c), "reason": reason})
            work = work.drop(columns=[c])
    if drop_details:
        operations.append({"action": "drop_columns", "count": len(drop_details),
                           "columns": drop_details, "reason": "unusable or identifier-like features"})
    if work.shape[1] == 0:
        raise ValueError("No usable feature columns for clustering")
    if len(work) > max_rows:
        work = work.sample(max_rows, random_state=seed)
        operations.append({"action": "cap_rows", "count": int(len(work)),
                           "from": original_rows, "to": int(len(work)),
                           "reason": f"row cap {max_rows}"})
    features = list(work.columns)
    # Keep a bounded number of source columns before one-hot expansion.
    if len(features) > max_features:
        scored = [(_feature_score(work[c]), str(c)) for c in features]
        scored.sort(key=lambda x: (-x[0], x[1]))
        keep = [c for _, c in scored[:max_features]]
        removed = [c for c in features if c not in keep]
        work = work[keep]
        operations.append({"action": "cap_features", "count": len(keep),
                           "from": len(features), "to": len(keep),
                           "columns": removed,
                           "reason": f"feature cap {max_features}; highest variance/cardinality kept"})
    prep = build_user_preprocessor(work, None)
    X = prep.fit_transform(work)
    try:
        names = [str(x) for x in prep.get_feature_names_out()]
    except Exception:
        names = [f"feature_{i}" for i in range(X.shape[1])]
    info = {
        "original_n_rows": int(original_rows),
        "original_n_cols": int(original_cols),
        "used_n_rows": int(len(work)),
        "used_n_cols": int(len(work.columns)),
        "row_cap": int(max_rows),
        "feature_cap": int(max_features),
        "identifier_candidates": id_candidates,
        "operations": operations,
    }
    return np.asarray(X, dtype=float), names, info, operations


class FoldSafeBinnedTarget(ClassifierMixin, BaseEstimator):
    """Wrap a classifier and fit quantile bins on the training target only.

    ``y`` stays continuous until ``fit`` is called.  Each CV fold therefore
    learns its own bin edges, so validation-fold target values never influence
    the discretization used to train that fold.
    """

    def __init__(self, estimator=None, n_bins: int = 4):
        self.estimator = estimator
        self.n_bins = n_bins

    def fit(self, X, y):
        from sklearn.base import clone

        y = np.asarray(y, dtype=float)
        y = y[np.isfinite(y)]
        if y.size < self.n_bins:
            raise ValueError("Not enough target values for discretization")
        edges = np.unique(np.quantile(y, np.linspace(0.0, 1.0, self.n_bins + 1)))
        if len(edges) < 2:
            raise ValueError("Target is constant; cannot discretize")
        self.bin_edges_ = edges
        yb = np.digitize(np.asarray(y, dtype=float), edges[1:-1], right=False)
        # Keep labels contiguous even if duplicate edges collapsed bins.
        uniq = np.unique(yb)
        remap = {int(v): int(i) for i, v in enumerate(uniq)}
        yb = np.asarray([remap[int(v)] for v in yb], dtype=int)
        self.classes_ = np.arange(len(uniq), dtype=int)
        self._remap = remap
        self.estimator_ = clone(self.estimator).fit(X, yb)
        return self

    def transform(self, y):
        y = np.asarray(y, dtype=float)
        codes = np.digitize(y, self.bin_edges_[1:-1], right=False)
        return np.asarray([self._remap.get(int(v), int(v)) for v in codes], dtype=int)

    def predict(self, X):
        return self.estimator_.predict(X)

    def predict_proba(self, X):
        return self.estimator_.predict_proba(X)

    def bin_labels(self) -> list[str]:
        edges = getattr(self, "bin_edges_", None)
        if edges is None:
            return []
        return [f"{edges[i]:.3g}–{edges[i + 1]:.3g}" for i in range(len(edges) - 1)]

